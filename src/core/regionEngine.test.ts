import test from 'node:test';
import assert from 'node:assert/strict';
import { KvantEngine, SpatialHashGrid } from './regionEngine';

test('SpatialHashGrid returns nearby entities in O(1) cell lookup', () => {
  const grid = new SpatialHashGrid(16);
  grid.insert('a', 5, 5);
  grid.insert('b', 10, 12);
  grid.insert('far', 500, 500);

  const nearby = grid.queryNearby(6, 6, 16);
  assert.ok(nearby.includes('a'));
  assert.ok(nearby.includes('b'));
  assert.ok(!nearby.includes('far'));
});

test('KvantEngine handles ticks, player spawning, commands, and config clamping', () => {
  const engine = new KvantEngine(false);
  const initialCount = engine.getSnapshot().playerCount;
  assert.equal(initialCount, 12);

  engine.spawnPlayers(5);
  assert.equal(engine.getSnapshot().playerCount, 17);

  const beforeTicks = engine.getSnapshot().totalTicks;
  engine.control('tick');
  assert.equal(engine.getSnapshot().totalTicks, beforeTicks + 1);

  const playersOut = engine.executeCommand('/players');
  assert.match(playersOut, /17/);

  const sayOut = engine.executeCommand('/say Тестовое сообщение');
  assert.equal(sayOut, '[Сервер] Тестовое сообщение');

  engine.updateConfig({ port: 99999, regionThreads: 8, maxPlayers: 250 });
  const cfg = engine.getSnapshot().config;
  assert.equal(cfg.port, 65535);
  assert.equal(cfg.regionThreads, 8);
  assert.equal(cfg.maxPlayers, 250);

  engine.clearPlayers();
  assert.equal(engine.getSnapshot().playerCount, 0);
  engine.dispose();
});
