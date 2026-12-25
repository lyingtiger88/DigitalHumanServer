const allowedKeys = new Set([
  'template', 'sex', 'ageRange', 'heightCm', 'body', 'face', 'skin', 'hair', 'clothing', 'rig', 'animation', 'metadata'
]);

export function validateCharacterRequest(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const unknown = Object.keys(value).filter(key => !allowedKeys.has(key));
  if (unknown.length) return { ok: false, error: `Unknown fields: ${unknown.join(', ')}` };

  if (value.template !== undefined && (typeof value.template !== 'string' || value.template.length > 80)) {
    return { ok: false, error: 'template must be a string of at most 80 characters.' };
  }
  if (value.heightCm !== undefined && (!Number.isFinite(value.heightCm) || value.heightCm < 80 || value.heightCm > 250)) {
    return { ok: false, error: 'heightCm must be between 80 and 250.' };
  }
  for (const key of ['body', 'face', 'skin', 'hair', 'clothing', 'rig', 'animation', 'metadata']) {
    if (value[key] !== undefined && (value[key] === null || typeof value[key] !== 'object' || Array.isArray(value[key]))) {
      return { ok: false, error: `${key} must be an object.` };
    }
  }
  const serialized = JSON.stringify(value);
  if (Buffer.byteLength(serialized, 'utf8') > 64 * 1024) {
    return { ok: false, error: 'Request exceeds the 64 KiB limit.' };
  }
  return { ok: true, value };
}
