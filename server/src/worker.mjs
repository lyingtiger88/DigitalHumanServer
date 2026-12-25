import {setTimeout as delay} from 'node:timers/promises';
import {resolve} from 'node:path';
import {JobStore} from './store.mjs';

const store = new JobStore(resolve(process.env.DHS_DATA_DIR || './data'));
await store.init();
const intervalMs = Number(process.env.DHS_WORKER_INTERVAL_MS || 2000);

console.log('DigitalHumanServer worker started. Engine adapter is intentionally fail-closed.');

while (true) {
  const queued = (await store.list(100)).filter(job => job.status === 'queued');
  for (const job of queued) {
    job.status = 'blocked';
    job.stage = 'engine-not-ready';
    job.error = {
      code: 'HUMANOIT_ADAPTER_NOT_READY',
      message: 'No unattended Humanoit generation adapter has been validated on this host.'
    };
    job.updatedAt = new Date().toISOString();
    await store.write(job);
    console.warn(`Job ${job.id} blocked: Humanoit adapter is not ready.`);
  }
  await delay(intervalMs);
}
