import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOCK_AIR,
  BLOCK_DIRT,
  BLOCK_GRASS,
  BLOCK_STONE,
  FLAT_INT32_BYTES,
  PalettedChunk,
  generateChunkSection,
} from './chunk';

test('PalettedChunk uniform section uses single-value fast path (24 bytes)', () => {
  const air = new PalettedChunk(BLOCK_AIR);
  assert.equal(air.isSingleValue(), true);
  assert.equal(air.estimateBytes(), 24);
  assert.equal(air.getNonAirCount(), 0);
  assert.equal(air.get(5, 5, 5), BLOCK_AIR);
});

test('PalettedChunk promotes to indirect palette and expands bits dynamically', () => {
  const chunk = new PalettedChunk(BLOCK_AIR);
  // Insert > 16 distinct block states to trigger resize from 4-bit to 5-bit
  for (let i = 1; i <= 20; i++) {
    chunk.set(i % 16, Math.floor(i / 16), 0, i * 10);
  }
  assert.equal(chunk.isSingleValue(), false);
  assert.equal(chunk.getNonAirCount(), 20);
  for (let i = 1; i <= 20; i++) {
    assert.equal(chunk.get(i % 16, Math.floor(i / 16), 0), i * 10);
  }
  assert.equal(chunk.get(15, 15, 15), BLOCK_AIR);
  assert.ok(chunk.estimateBytes() < FLAT_INT32_BYTES);
});

test('PalettedChunk decrements nonAirCount when replacing block with air', () => {
  const chunk = new PalettedChunk(BLOCK_AIR);
  chunk.set(1, 2, 3, BLOCK_STONE);
  chunk.set(4, 5, 6, BLOCK_DIRT);
  chunk.set(7, 8, 9, BLOCK_GRASS);
  assert.equal(chunk.getNonAirCount(), 3);
  chunk.set(4, 5, 6, BLOCK_AIR);
  assert.equal(chunk.getNonAirCount(), 2);
});

test('generateChunkSection returns compact sections for high sky and deep stone', () => {
  const sky = generateChunkSection(123, 0, 10, 0);
  assert.equal(sky.isSingleValue(), true);
  assert.equal(sky.get(0, 0, 0), BLOCK_AIR);

  const deep = generateChunkSection(123, 0, 1, 0);
  assert.equal(deep.isSingleValue(), true);
  assert.equal(deep.get(0, 0, 0), BLOCK_STONE);
});
