import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSharedFlowField, comparePathfinding, createDefaultFlowArena } from './flowField';

test('Shared Flow Field computes valid directional vectors around walls', () => {
  const { walls, target } = createDefaultFlowArena(18, 10);
  const field = buildSharedFlowField(18, 10, walls, target);
  assert.equal(field.dist[target.y * 18 + target.x], 0);
  assert.ok(field.visited > 100);
  // Wall cell remains unreachable
  assert.equal(field.dist[3 * 18 + 7], -1);
  // Cell just left of wall still finds a path around it
  assert.ok(field.dist[4 * 18 + 5] > 0);
});

test('Shared Flow Field dramatically cuts node visits compared to 80 separate A* searches', () => {
  const { walls, target } = createDefaultFlowArena(18, 10);
  const cmp = comparePathfinding(18, 10, walls, target, 80);
  assert.equal(cmp.flowBfsBuilds, 1);
  assert.equal(cmp.aStarSearches, 80);
  assert.ok(cmp.aStarNodeVisits > cmp.flowNodeVisits + cmp.flowLookupOps);
  assert.ok(cmp.speedupRatio > 2.0, `Expected >2x fewer node visits, got ${cmp.speedupRatio}x`);
  assert.ok(cmp.samplePaths.length > 0);
});
