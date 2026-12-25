import {createHash} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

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

export async function createDhcFixture(root, id = 'studio-base', {invalidWeights = false} = {}) {
  const directory = join(root, id + '.dhc');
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
    format:'DHC', version:1, id, name:'Studio Base',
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
    const path = join(directory, name);
    await mkdir(join(path, '..'), {recursive:true});
    await writeFile(path, bytes);
    manifest.files[name] = {bytes:bytes.length,sha256:hash(bytes)};
  }
  await writeFile(join(directory,'manifest.json'), JSON.stringify(manifest,null,2));
  return directory;
}
