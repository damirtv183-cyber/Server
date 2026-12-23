import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FlyweightSection,
  compareChunkGeneration,
} from './holographicChunkGen';

test('FlyweightSection Copy-on-Write protects canonical shared instances', () => {
  const air = FlyweightSection.CANONICAL_AIR;
  assert.equal(air.getBlock(3, 5, 7), 0);
  assert.equal(air.estimateBytes(), 0);

  const edited = air.withBlockSet(3, 5, 7, 1);
  assert.equal(edited.getBlock(3, 5, 7), 1);
  assert.equal(air.getBlock(3, 5, 7), 0); // canonical air untouched!
});

test('HSCG dramatically reduces 3D noise calls, memory, and preserves high fidelity', () => {
  const fast = compareChunkGeneration({
    seed: 42,
    chunkCount: 16,
    roughness: 1.0,
    caves: 0.8,
    exactRefine: false,
  });
  assert.ok(fast.sectionsSkippedAir > 0, 'Expected sky sections to be skipped via flyweight');
  assert.ok(fast.savedNoisePercent > 75, `Expected >75% noise saved, got ${fast.savedNoisePercent}%`);
  assert.ok(fast.savedMemPercent > 80, `Expected >80% memory saved, got ${fast.savedMemPercent}%`);
  assert.ok(fast.fidelityPercent >= 93, `Expected >=93% fidelity, got ${fast.fidelityPercent}%`);

  const refined = compareChunkGeneration({
    seed: 42,
    chunkCount: 16,
    roughness: 1.0,
    caves: 0.8,
    exactRefine: true,
  });
  assert.ok(
    refined.fidelityPercent >= fast.fidelityPercent,
    `Adaptive refinement should match or exceed fast pass (${refined.fidelityPercent}% vs ${fast.fidelityPercent}%)`
  );
  assert.ok(refined.fidelityPercent >= 98, `Expected >=98% refined fidelity, got ${refined.fidelityPercent}%`);
  assert.equal(refined.sliceBlocks.length, refined.sliceWidth * refined.sliceHeight);
});
