import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_KVANT_CONFIG } from './javaSources';
import {
  DEFAULT_PAPER_FORK_OPTIONS,
  buildJvmFlags,
  getPaperForkFiles,
  getPresetTuning,
} from './paperFork';

test('getPresetTuning adjusts distances and mob limits across presets', () => {
  const low = getPresetTuning('low_ram', DEFAULT_KVANT_CONFIG);
  const bal = getPresetTuning('balanced', DEFAULT_KVANT_CONFIG);
  assert.ok(low.simulationDistance <= bal.simulationDistance);
  assert.ok(low.mobSpawnMonsters < bal.mobSpawnMonsters);
});

test('buildJvmFlags generates ZGC and Aikar G1GC flags cleanly', () => {
  const zgc = buildJvmFlags({ ...DEFAULT_PAPER_FORK_OPTIONS, gcProfile: 'zgc', ramMb: 4096 });
  assert.match(zgc, /-XX:\+UseZGC/);
  assert.match(zgc, /-Xmx4096M/);

  const g1 = buildJvmFlags({ ...DEFAULT_PAPER_FORK_OPTIONS, gcProfile: 'aikar_g1gc', ramMb: 6144 });
  assert.match(g1, /-XX:\+UseG1GC/);
  assert.match(g1, /-Xmx6144M/);
});

test('getPaperForkFiles outputs all configs, scripts, and Paper optimizer plugin', () => {
  const files = getPaperForkFiles(DEFAULT_PAPER_FORK_OPTIONS, DEFAULT_KVANT_CONFIG, {
    id: 232,
    time: '2025-06-09T10:18:55.778Z',
    channel: 'STABLE',
    jarName: 'paper-1.21.4-232.jar',
    sizeBytes: 51437498,
    sha256: 'abc123',
    downloadUrl: 'https://fill-data.papermc.io/v1/objects/abc123/paper-1.21.4-232.jar',
    commitSha: '12d8fe0',
    commitMessage: 'Fix infinite loop',
  });
  assert.ok(files.length >= 12);
  const worldDefaults = files.find((f) => f.path.endsWith('paper-world-defaults.yml'));
  assert.ok(worldDefaults?.content.includes('ALTERNATE_CURRENT'));
  const script = files.find((f) => f.path === 'setup-and-run.sh');
  assert.ok(script?.content.includes('paper-1.21.4-232.jar'));
  assert.ok(script?.content.includes('abc123'));
  assert.ok(script?.content.includes('kvant-agent-1.0.0.jar'));

  const paths = files.map((f) => f.path);
  for (const required of [
    'ZeroAllocSpatialIndex.java',
    'FlowFieldEngine.java',
    'LosslessPathNavigator.java',
    'LosslessWorldAccel.java',
    'KvantOptimizerPlugin.java',
    'KvantAgent.java',
  ]) {
    assert.ok(paths.some((p) => p.endsWith(required)), `Missing ${required}`);
  }
  for (const removed of ['WeakHardwareShield.java', 'EntityThrottleSystem.java', 'LoadGovernor.java']) {
    assert.ok(!paths.some((p) => p.endsWith(removed)), `Should not contain ${removed}`);
  }
});
