import {createServer} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {resolve} from 'node:path';
import {JobStore} from './store.mjs';
import {validateCharacterRequest} from './schema.mjs';

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '127.0.0.1';
const dataDir = resolve(process.env.DHS_DATA_DIR || './data');
const apiToken = process.env.DHS_API_TOKEN || '';
const store = new JobStore(dataDir);
const startedAt = Date.now();

function authorized(req) {
  if (!apiToken) return process.env.NODE_ENV !== 'production';
  const supplied = req.headers.authorization?.replace(/^Bearer\s+/i, '') || '';
  const a = Buffer.from(supplied);
  const b = Buffer.from(apiToken);
  return a.length === b.length && timingSafeEqual(a, b);
}

function send(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  res.end(body);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 64 * 1024) throw Object.assign(new Error('Request too large.'), {status: 413});
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('Malformed JSON.'), {status: 400}); }
}

await store.init();

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && url.pathname === '/health') {
      return send(res, 200, {
        ok: true,
        service: 'DigitalHumanServer',
        version: '0.1.0',
        uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
        engine: {name: 'humanoit', integration: 'not-configured'}
      });
    }

    if (!url.pathname.startsWith('/api/v1/')) return send(res, 404, {error: 'Not found.'});
    if (!authorized(req)) return send(res, 401, {error: 'Unauthorized.'});

    if (req.method === 'POST' && url.pathname === '/api/v1/jobs') {
      const parsed = validateCharacterRequest(await readJson(req));
      if (!parsed.ok) return send(res, 422, {error: parsed.error});
      const job = await store.create(parsed.value);
      return send(res, 202, {
        id: job.id,
        status: job.status,
        statusUrl: `/api/v1/jobs/${job.id}`,
        message: 'Job accepted. Generation remains disabled until the Humanoit server adapter passes its readiness checks.'
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/v1/jobs') {
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 50)));
      return send(res, 200, {jobs: await store.list(limit)});
    }

    const match = url.pathname.match(/^\/api\/v1\/jobs\/([0-9a-f-]{36})$/i);
    if (req.method === 'GET' && match) {
      const job = await store.get(match[1]);
      return job ? send(res, 200, job) : send(res, 404, {error: 'Job not found.'});
    }

    return send(res, 404, {error: 'Not found.'});
  } catch (error) {
    return send(res, error.status || 500, {error: error.status ? error.message : 'Internal server error.'});
  }
});

server.listen(port, host, () => {
  console.log(`DigitalHumanServer API listening on http://${host}:${port}`);
});
