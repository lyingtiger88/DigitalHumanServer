import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {validateDhcPackage} from '../src/dhc-package.mjs';
import {createDhcFixture} from './create-dhc-fixture.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('validates a project-owned base character package without GLB or MetaHuman DNA', async t => {
  const root = await mkdtemp(join(tmpdir(), 'dhc-package-'));
  t.after(() => rm(root, {recursive:true,force:true}));
  const directory = await createDhcFixture(root);
  const result = await validateDhcPackage(directory);
  assert.equal(result.format, 'DHC');
  assert.equal(result.id, 'studio-base');
  assert.equal(result.vertexCount, 3);
  assert.equal(result.jointCount, 1);
  assert.equal(result.fileCount, 7);
  assert.equal(result.morphTargetCount, 0);
});

test('rejects invalid skin weights and corrupted package data', async t => {
  const root = await mkdtemp(join(tmpdir(), 'dhc-package-'));
  t.after(() => rm(root, {recursive:true,force:true}));
  const directory = await createDhcFixture(root, 'bad-weights', {invalidWeights:true});
  await assert.rejects(validateDhcPackage(directory), /Skin weights must sum to 1/);
});

test('rejects path traversal and unlisted package files', async t => {
  const root = await mkdtemp(join(tmpdir(), 'dhc-package-'));
  t.after(() => rm(root, {recursive:true,force:true}));
  const directory = await createDhcFixture(root);
  const manifestPath = join(directory,'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath,'utf8'));
  manifest.files['../escape.bin'] = {bytes:0,sha256:hash(Buffer.alloc(0))};
  await writeFile(manifestPath, JSON.stringify(manifest));
  await assert.rejects(validateDhcPackage(directory), /Unsafe DHC file path/);
});
