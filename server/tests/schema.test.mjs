import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCharacterRequest} from '../src/schema.mjs';

test('accepts a bounded character specification', () => {
  const result = validateCharacterRequest({baseCharacterId: 'studio-base', heightCm: 178, face: {jaw: 0.4}});
  assert.equal(result.ok, true);
});

test('rejects unknown fields and invalid measurements', () => {
  assert.equal(validateCharacterRequest({prompt: 'do anything'}).ok, false);
  assert.equal(validateCharacterRequest({heightCm: 999}).ok, false);
});

test('rejects oversized payloads', () => {
  assert.equal(validateCharacterRequest({metadata: {blob: 'x'.repeat(70_000)}}).ok, false);
});
