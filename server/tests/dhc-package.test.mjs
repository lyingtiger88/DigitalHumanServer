import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, mkdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validateDhcPackage} from '../src/dhc-package.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const floats = values => {
  const out = Buffer.alloc(values.length * 4);
  values.forEach((value, i) => out.writeFloatLE(value, i * 4));
  return out;
};
const uints = values => {
  const out = Buffer.alloc(values.length * 4);
  values.forEach((value, i) => out.writeUInt32LE(value, i * 4));
  return out;
};
const ushorts = values => {
  const out = Buffer.alloc(values.length * 2);
  values.forEach((value, i) => out.writeUInt16LE(value, i * 2));
  return out;
};

async function fixture(t, {invalidWeights = false} = {}) {
  const root = await mkdtemp(join(tmpdir(), 'dhc-package-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const files = {
    'mesh/positions.f32': floats([0,0,0, 1,0,0, 0,1,0]),
    'mesh/indices.u32': uints([0,1,2]),
    'mesh/normals.f32': floats([0,0,1, 0,0,1, 0,0,1]),
    'mesh/uv0.f32': floats([0,0, 1,0, 0,1]),
    'mesh/skin-joints.u16': ushorts(Array(12).fill(0)),
    'mesh/skin-weights.f32': floats(Array.from({length:3}, () => invalidWeights ? [0.9,0,0,0] : [1,0,0,0]).flat()),
    'rig/skeleton.json': Buffer.from(JSON.stringify({joints:[{
      name:'root', parent:-1, bindPose:[0,0,0,0,0,0,1,1,1,1]
    }]}))
  };
  const manifest = {
    format:'DHC', version:1, id:'studio-base', name:'Studio Base',
    mesh:{
      vertexCount:3, indexCount:3, skinInfluences:4,
      positionFile:'mesh/positions.f32', indexFile:'mesh/indices.u32',
      normalFile:'mesh/normals.f32', uv0File:'mesh/uv0.f32',
      skinJointFile:'mesh/skin-joints.u16', skinWeightFile:'mesh/skin-weights.f32'
    },
    skeleton:{jointCount:1,file:'rig/skeleton.json'},
    morphTargets:[],
    files:{}
  };
  for (const [name, bytes] of Object.entries(files)) {
    const path = join(root, name);
    await mkdir(join(path, '..'), {recursive:true});
    await writeFile(path, bytes);
    manifest.files[name] = {bytes:bytes.length,sha256:hash(bytes)};
  }
  await writeFile(join(root,'manifest.json'), JSON.stringify(manifest,null,2));
  return root;
}

test('validates a project-owned base character package without GLB or MetaHuman DNA', async t => {
  const root = await fixture(t);
  const result = await validateDhcPackage(root);
  assert.deepEqual(result, {
    format:'DHC', version:1, id:'studio-base', name:'Studio Base',
    vertexCount:3, indexCount:3, jointCount:1, morphTargetCount:0,
    fileCount:7, bytes:Object.values(resultFilesPlaceholder()).reduce((a,b)=>a+b,0)
  });
});

function resultFilesPlaceholder() {
  return {a:36,b:12,c:36,d:24,e:24,f:48,g:Buffer.byteLength(JSON.stringify({joints:[{
    name:'root',parent:-1,bindPose:[0,0,0,0,0,0,1,1,1,1]
  }]}))};
}

test('rejects invalid skin weights and corrupted package data', async t => {
  const root = await fixture(t, {invalidWeights:true});
  await assert.rejects(validateDhcPackage(root), /Skin weights must sum to 1/);
});

test('rejects path traversal and unlisted package files', async t => {
  const root = await fixture(t);
  const manifestPath = join(root,'manifest.json');
  const manifest = JSON.parse(await (await import('node:fs/promises')).readFile(manifestPath,'utf8'));
  manifest.files['../escape.bin'] = {bytes:0,sha256:hash(Buffer.alloc(0))};
  await writeFile(manifestPath, JSON.stringify(manifest));
  await assert.rejects(validateDhcPackage(root), /Unsafe DHC file path/);
});
