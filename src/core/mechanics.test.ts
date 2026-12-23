import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SleepingHopper,
  computeFallDamage,
  computeJavaDamage,
  matchCraftingRecipe,
  shouldTickMobAi,
  smeltItem,
  solveRedstoneAndLight,
  stepFluidLevel,
  type GridCellType,
} from './mechanics';

test('BFS redstone propagates power decay and repeater boosts back to 15', () => {
  const cells: GridCellType[] = ['lever_on', 'wire', 'wire', 'repeater', 'wire', 'lamp'];
  const res = solveRedstoneAndLight(6, 1, cells);
  assert.deepEqual(res.power, [15, 14, 13, 15, 14, 13]);
  assert.equal(res.light[5], 15); // Lit lamp emits light 15
  assert.equal(res.nibbleMemoryBytes, 3); // 6 cells packed into 3 bytes (50% RAM savings)
});

test('Nibble-packed light stops at opaque wall', () => {
  const cells: GridCellType[] = ['lantern', 'empty', 'wall', 'empty'];
  const res = solveRedstoneAndLight(4, 1, cells);
  assert.equal(res.light[0], 15);
  assert.equal(res.light[1], 14);
  assert.equal(res.light[2], 0);
  assert.equal(res.light[3], 0);
});

test('Java armor & critical hit damage formula matches Minecraft 1.9–1.21.4', () => {
  const crit = computeJavaDamage({ rawDamage: 7, armor: 0, toughness: 0, isCritical: true });
  assert.equal(crit.damageBeforeArmor, 10.5);
  assert.equal(crit.damageFinal, 10.5);

  const diamond = computeJavaDamage({ rawDamage: 10, armor: 20, toughness: 8, isCritical: false });
  assert.ok(diamond.damageFinal < 4);
  assert.ok(diamond.reductionPercent > 60);

  assert.equal(computeFallDamage(3), 0);
  assert.equal(computeFallDamage(10.7), 7);
});

test('AI throttling ticks close mobs every tick and distant mobs every 4th tick', () => {
  assert.equal(shouldTickMobAi(1, 10), true);
  assert.equal(shouldTickMobAi(1, 24), false);
  assert.equal(shouldTickMobAi(2, 24), true);
  assert.equal(shouldTickMobAi(2, 48), false);
  assert.equal(shouldTickMobAi(4, 48), true);
});

test('O(1) crafting matches shifted 2x2 recipes anywhere in 3x3 grid', () => {
  const craftingTableBottomRight = [
    '', '', '',
    '', 'oak_planks', 'oak_planks',
    '', 'oak_planks', 'oak_planks',
  ];
  const recipe = matchCraftingRecipe(craftingTableBottomRight);
  assert.ok(recipe);
  assert.equal(recipe.outputItem, 'crafting_table');

  const smelt = smeltItem('raw_iron');
  assert.ok(smelt);
  assert.equal(smelt.result, 'iron_ingot');
});

test('SleepingHopper sleeps when source empty and wakes on neighbor change', () => {
  const h = new SleepingHopper();
  assert.equal(h.tick(0, 0, 64), false);
  assert.equal(h.sleeping, true);
  assert.equal(h.tick(0, 0, 64), false);
  assert.equal(h.ticksSaved, 1);

  h.notifyChange();
  assert.equal(h.tick(5, 0, 64), true);
  assert.equal(h.cooldownTicks, 8);

  assert.equal(stepFluidLevel(8, 'water'), 7);
  assert.equal(stepFluidLevel(8, 'lava_overworld'), 6);
});
