import {execFileSync} from 'node:child_process';
import {statfs} from 'node:fs/promises';
import {availableParallelism, totalmem, freemem, platform, arch, release} from 'node:os';
import {createServer} from 'node:net';

const results = [];
function add(name, status, detail) { results.push({name, status, detail}); }
function command(name, args = ['--version']) {
  try {
    return execFileSync(name, args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore', 'pipe']}).trim().split('\n')[0];
  } catch { return null; }
}
async function portAvailable(port) {
  return new Promise(resolve => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
  });
}

const [major, minor] = process.versions.node.split('.').map(Number);
add('Node.js >= 22.12', major > 22 || major === 22 && minor >= 12 ? 'ok' : 'fail', process.versions.node);
add('OS', 'info', `${platform()} ${release()} (${arch()})`);
add('CPU', 'info', `${availableParallelism()} logical CPUs`);
add('RAM', totalmem() >= 16 * 1024 ** 3 ? 'ok' : 'warn',
  `${(totalmem()/1024**3).toFixed(1)} GiB total, ${(freemem()/1024**3).toFixed(1)} GiB free`);

for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'microsoft-edge']) {
  const version = command(name);
  if (version) { add('Browser', 'ok', `${name}: ${version}`); break; }
}
if (!results.some(x => x.name === 'Browser')) add('Browser', 'warn', 'No supported Chromium/Chrome/Edge binary found on PATH.');

const nvidia = command('nvidia-smi', ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader']);
add('NVIDIA CUDA', nvidia ? 'info' : 'warn', nvidia || 'nvidia-smi unavailable; GPU-native CUDA features will not be assumed.');
const vulkan = command('vulkaninfo', ['--summary']);
add('Vulkan', vulkan ? 'info' : 'warn', vulkan ? vulkan.split('\n').slice(0, 3).join(' ') : 'vulkaninfo unavailable.');

for (const port of [5848, 5868, 5867]) {
  const free = await portAvailable(port);
  add(`Loopback port ${port}`, free ? 'ok' : 'warn', free ? 'available' : 'already in use');
}

try {
  const fs = await statfs(process.env.DHS_DATA_DIR || './data');
  const free = Number(fs.bavail * fs.bsize);
  add('Data volume', free >= 20 * 1024 ** 3 ? 'ok' : 'warn', `${(free/1024**3).toFixed(1)} GiB free`);
} catch {
  add('Data volume', 'info', 'Target data directory does not exist yet; create it during deployment.');
}

console.log(JSON.stringify({
  service: 'DigitalHumanServer preflight',
  generatedAt: new Date().toISOString(),
  readyForApi: results.every(x => x.status !== 'fail'),
  results
}, null, 2));

if (results.some(x => x.status === 'fail')) process.exitCode = 1;
