import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createDhcFixture} from './create-dhc-fixture.mjs';

const entry = fileURLToPath(new URL('../src/index.mjs', import.meta.url));

async function freePort() {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  return port;
}

test('API enforces bearer auth and persists generation jobs without claiming generation', {timeout: 15000}, async t => {
  const port = await freePort();
  const dataDir = await mkdtemp(join(tmpdir(), 'dhs-api-'));
  const charactersDir = await mkdtemp(join(tmpdir(), 'dhs-characters-'));
  await createDhcFixture(charactersDir, 'studio-base');
  const token = 'test-token-with-enough-entropy';
  const child = spawn(process.execPath, [entry], {
    env: {...process.env, HOST: '127.0.0.1', PORT: String(port), DHS_DATA_DIR: dataDir,
      DHS_API_TOKEN: token, DHS_CHARACTERS_DIR: charactersDir, NODE_ENV: 'production'},
    stdio: ['ignore', 'ignore', 'pipe']
  });
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', chunk => { stderr += chunk; });
  t.after(async () => {
    child.kill('SIGTERM');
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), new Promise(resolve => setTimeout(resolve, 1000))]);
    await rm(dataDir, {recursive: true, force: true});
    await rm(charactersDir, {recursive: true, force: true});
  });

  const base = `http://127.0.0.1:${port}`;
  let healthy = false;
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw new Error(`API exited early: ${stderr}`);
    try {
      const response = await fetch(base + '/health');
      if (response.ok) { healthy = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(healthy, true, `API did not start: ${stderr}`);

  const unauthorized = await fetch(base + '/api/v1/jobs', {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({baseCharacterId: 'studio-base'})
  });
  assert.equal(unauthorized.status, 401);

  const invalid = await fetch(base + '/api/v1/jobs', {
    method: 'POST', headers: {'content-type': 'application/json', authorization: `Bearer ${token}`},
    body: JSON.stringify({baseCharacterId: 'studio-base', heightCm: 999})
  });
  assert.equal(invalid.status, 422);

  const missingBase = await fetch(base + '/api/v1/jobs', {
    method: 'POST', headers: {'content-type': 'application/json', authorization: `Bearer ${token}`},
    body: JSON.stringify({baseCharacterId: 'missing-base'})
  });
  assert.equal(missingBase.status, 404);

  const accepted = await fetch(base + '/api/v1/jobs', {
    method: 'POST', headers: {'content-type': 'application/json', authorization: `Bearer ${token}`},
    body: JSON.stringify({baseCharacterId: 'studio-base', heightCm: 178, face: {jawWidth: 0.2}})
  });
  assert.equal(accepted.status, 202);
  const receipt = await accepted.json();
  assert.equal(receipt.status, 'queued');
  assert.match(receipt.id, /^[0-9a-f-]{36}$/);

  const stored = await fetch(base + receipt.statusUrl, {headers: {authorization: `Bearer ${token}`}});
  assert.equal(stored.status, 200);
  const job = await stored.json();
  assert.equal(job.status, 'queued');
  assert.equal(job.spec.heightCm, 178);
  assert.equal(job.baseCharacter.id, 'studio-base');
  assert.equal(job.baseCharacter.format, 'DHC');
});
