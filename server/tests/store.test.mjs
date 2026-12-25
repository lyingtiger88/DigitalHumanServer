import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {JobStore} from '../src/store.mjs';

test('persists and retrieves jobs atomically', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dhs-test-'));
  try {
    const store = new JobStore(root);
    await store.init();
    const created = await store.create({heightCm: 180});
    const loaded = await store.get(created.id);
    assert.equal(loaded.id, created.id);
    assert.equal(loaded.status, 'queued');
    assert.deepEqual(loaded.spec, {heightCm: 180});
    assert.equal((await store.list()).length, 1);
  } finally {
    await rm(root, {recursive: true, force: true});
  }
});
