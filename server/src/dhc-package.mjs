import {createHash} from 'node:crypto';
import {lstat, readFile, readdir, realpath} from 'node:fs/promises';
import {join, relative, resolve, sep} from 'node:path';

const MAX_FILE_BYTES = 512 * 1024 * 1024;
const MAX_PACKAGE_BYTES = 512 * 1024 * 1024;
const ID = /^[a-z0-9][a-z0-9._-]{1,63}$/;

function fail(message) { throw Object.assign(new Error(message), {code: 'DHC_INVALID_PACKAGE'}); }
function safeRelative(value) {
  if (typeof value !== 'string' || !value || value.includes('\\') || value.startsWith('/')) return false;
  const parts = value.split('/');
  return parts.every(part => part && part !== '.' && part !== '..' && /^[A-Za-z0-9_.-]+$/.test(part));
}
function hash(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
function finiteFloatBuffer(bytes, label) {
  if (bytes.length % 4) fail(label + ' is not a float32 array.');
  for (let offset = 0; offset < bytes.length; offset += 4) {
    if (!Number.isFinite(bytes.readFloatLE(offset))) fail(label + ' contains a non-finite value.');
  }
}
function requireRecord(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(label + ' must be an object.');
}

export async function validateDhcPackage(directory) {
  const root = await realpath(directory);
  const manifestPath = join(root, 'manifest.json');
  const manifestStat = await lstat(manifestPath);
  if (!manifestStat.isFile() || await realpath(manifestPath) !== manifestPath || manifestStat.size > 2 * 1024 * 1024) {
    fail('Invalid DHC manifest file.');
  }
  let manifest;
  try { manifest = JSON.parse(await readFile(manifestPath, 'utf8')); }
  catch { fail('DHC manifest is not valid JSON.'); }

  requireRecord(manifest, 'manifest');
  if (manifest.format !== 'DHC' || manifest.version !== 1 || !ID.test(manifest.id || '') ||
      typeof manifest.name !== 'string' || !manifest.name.trim() || manifest.name.length > 120) {
    fail('Unsupported DHC manifest identity or version.');
  }
  requireRecord(manifest.mesh, 'mesh');
  requireRecord(manifest.skeleton, 'skeleton');
  requireRecord(manifest.files, 'files');

  const {vertexCount, indexCount} = manifest.mesh;
  const {jointCount} = manifest.skeleton;
  if (!Number.isSafeInteger(vertexCount) || vertexCount < 3 || vertexCount > 2_000_000 ||
      !Number.isSafeInteger(indexCount) || indexCount < 3 || indexCount % 3 || indexCount > 12_000_000 ||
      !Number.isSafeInteger(jointCount) || jointCount < 1 || jointCount > 4096) {
    fail('Invalid mesh or skeleton counts.');
  }

  const references = [
    manifest.mesh.positionFile, manifest.mesh.indexFile, manifest.mesh.normalFile,
    manifest.mesh.uv0File, manifest.mesh.skinJointFile, manifest.mesh.skinWeightFile,
    manifest.skeleton.file
  ];
  if (manifest.mesh.skinInfluences !== 4 && manifest.mesh.skinInfluences !== 8) fail('skinInfluences must be 4 or 8.');
  if (Array.isArray(manifest.morphTargets)) {
    const ids = new Set();
    for (const target of manifest.morphTargets) {
      requireRecord(target, 'morph target');
      if (!ID.test(target.id || '') || ids.has(target.id) ||
          !['body', 'face'].includes(target.region) ||
          !Number.isFinite(target.min) || !Number.isFinite(target.max) || !Number.isFinite(target.default) ||
          target.min >= target.max || target.default < target.min || target.default > target.max ||
          !safeRelative(target.file)) fail('Invalid morph target definition.');
      ids.add(target.id);
      references.push(target.file);
    }
  } else fail('morphTargets must be an array.');
  if (manifest.morphTargets.length > 256) fail('DHC package contains too many morph targets.');

  const records = Object.entries(manifest.files);
  if (!records.length || records.length > 10000) fail('Invalid DHC file manifest.');
  const known = new Map();
  let totalBytes = 0;
  for (const [name, record] of records) {
    if (!safeRelative(name) || !/^(mesh|morphs|rig|regions|materials)\//.test(name)) fail('Unsafe DHC file path.');
    requireRecord(record, 'file record');
    if (!Number.isSafeInteger(record.bytes) || record.bytes < 0 || record.bytes > MAX_FILE_BYTES ||
        !/^[a-f0-9]{64}$/.test(record.sha256 || '')) fail('Invalid DHC file checksum record.');
    totalBytes += record.bytes;
    if (totalBytes > MAX_PACKAGE_BYTES) fail('DHC package exceeds the 1 GiB limit.');

    const path = resolve(root, name);
    if (!path.startsWith(root + sep)) fail('DHC file escapes its package directory.');
    const stat = await lstat(path);
    if (!stat.isFile() || await realpath(path) !== path || stat.size !== record.bytes) fail('DHC file type or size mismatch: ' + name);
    const bytes = await readFile(path);
    if (hash(bytes) !== record.sha256) fail('DHC file checksum mismatch: ' + name);
    known.set(name, bytes);
  }

  for (const reference of references) {
    if (!safeRelative(reference) || !known.has(reference)) fail('Referenced DHC file is missing from the manifest.');
  }
  for (const target of manifest.morphTargets) {
    const bytes = known.get(target.file);
    if (bytes.length !== vertexCount * 12) fail('Morph target dimensions do not match the base mesh.');
    finiteFloatBuffer(bytes, 'morph target ' + target.id);
  }

  const {positionFile, indexFile, normalFile, uv0File, skinJointFile, skinWeightFile, skinInfluences} = manifest.mesh;
  const positions = known.get(positionFile);
  const indices = known.get(indexFile);
  const normals = known.get(normalFile);
  const uv0 = known.get(uv0File);
  const skinJoints = known.get(skinJointFile);
  const skinWeights = known.get(skinWeightFile);

  if (positions.length !== vertexCount * 12 || normals.length !== vertexCount * 12 ||
      uv0.length !== vertexCount * 8 || indices.length !== indexCount * 4 ||
      skinJoints.length !== vertexCount * skinInfluences * 2 ||
      skinWeights.length !== vertexCount * skinInfluences * 4) {
    fail('DHC mesh buffer dimensions do not match the manifest.');
  }
  finiteFloatBuffer(positions, 'positions');
  finiteFloatBuffer(normals, 'normals');
  finiteFloatBuffer(uv0, 'uv0');
  finiteFloatBuffer(skinWeights, 'skin weights');

  for (let offset = 0; offset < indices.length; offset += 4) {
    if (indices.readUInt32LE(offset) >= vertexCount) fail('Mesh index is outside the vertex range.');
  }
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    let sum = 0;
    for (let influence = 0; influence < skinInfluences; influence++) {
      const slot = vertex * skinInfluences + influence;
      const joint = skinJoints.readUInt16LE(slot * 2);
      const weight = skinWeights.readFloatLE(slot * 4);
      if (joint >= jointCount || weight < 0) fail('Invalid skin joint or weight.');
      sum += weight;
    }
    if (Math.abs(sum - 1) > 0.001) fail('Skin weights must sum to 1 for every vertex.');
  }

  let skeleton;
  try { skeleton = JSON.parse(known.get(manifest.skeleton.file).toString('utf8')); }
  catch { fail('Invalid skeleton JSON.'); }
  if (!Array.isArray(skeleton.joints) || skeleton.joints.length !== jointCount) fail('Skeleton joint count mismatch.');
  const jointNames = new Set();
  skeleton.joints.forEach((joint, index) => {
    requireRecord(joint, 'skeleton joint');
    if (typeof joint.name !== 'string' || !joint.name || jointNames.has(joint.name) ||
        !Number.isInteger(joint.parent) || joint.parent < -1 || joint.parent >= index ||
        !Array.isArray(joint.bindPose) || joint.bindPose.length !== 10 ||
        !joint.bindPose.every(Number.isFinite)) fail('Invalid skeleton joint definition.');
    jointNames.add(joint.name);
  });

  const diskFiles = [];
  async function walk(folder) {
    for (const entry of await readdir(folder, {withFileTypes: true})) {
      const path = join(folder, entry.name);
      if (entry.isSymbolicLink()) fail('DHC package cannot contain symbolic links.');
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) diskFiles.push(relative(root, path).split(sep).join('/'));
      else fail('Unsupported filesystem entry in DHC package.');
    }
  }
  await walk(root);
  const expected = new Set(['manifest.json', ...known.keys()]);
  if (diskFiles.length !== expected.size || diskFiles.some(file => !expected.has(file))) {
    fail('DHC package contains unlisted or missing files.');
  }

  return {
    format: 'DHC', version: 1, id: manifest.id, name: manifest.name,
    vertexCount, indexCount, jointCount, morphTargetCount: manifest.morphTargets.length,
    fileCount: known.size, bytes: totalBytes
  };
}
