import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeNbtCompound, encodeNbtCompound, runNbtRoundTrip } from './nbt';

test('NBT compound encodes and decodes all supported tag types losslessly', () => {
  const input = {
    Name: { type: 'string' as const, value: 'Кварк' },
    Level: { type: 'int' as const, value: 42 },
    Health: { type: 'short' as const, value: 20 },
    Alive: { type: 'byte' as const, value: 1 },
    Seed: { type: 'long' as const, value: '987654321012345' },
    PosX: { type: 'double' as const, value: -128.75 },
    Yaw: { type: 'float' as const, value: 90.5 },
    Chunk: { type: 'intArray' as const, value: [1, 4, -2] },
    Flags: { type: 'byteArray' as const, value: [0, 1, -1, 127] },
  };
  const buf = encodeNbtCompound('Root', input);
  const decoded = decodeNbtCompound(buf);
  assert.equal(decoded.rootName, 'Root');
  assert.deepEqual(decoded.root, input);
});

test('runNbtRoundTrip reports lossless result', () => {
  const res = runNbtRoundTrip('Tester', 18, 10.5, 64, -20.25);
  assert.equal(res.lossless, true);
  assert.ok(res.bytes > 20);
  assert.ok(res.hex.length > 0);
});
