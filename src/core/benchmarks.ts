import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { FLAT_INT32_BYTES, generateChunkSection } from './chunk';
import { runNbtRoundTrip } from './nbt';
import { ByteReader, ByteWriter } from './protocol';
import { SpatialHashGrid } from './regionEngine';

export interface BenchmarkMetric {
  id: string;
  title: string;
  description: string;
  unit: string;
  kvantValue: number;
  baselineValue: number;
  kvantLabel: string;
  baselineLabel: string;
  improvementLabel: string;
  lowerIsBetter: boolean;
}

export interface BenchmarkReport {
  timestamp: string;
  durationMs: number;
  host: {
    nodeVersion: string;
    cpuCount: number;
    platform: string;
    freeMemMb: number;
    totalMemMb: number;
  };
  metrics: BenchmarkMetric[];
}

export function runLiveBenchmarks(): BenchmarkReport {
  const globalStart = performance.now();

  // 1. VarInt vs Fixed Int32 bytes & encoding speed (100,000 numbers)
  const sampleCount = 100_000;
  const writerVar = new ByteWriter(sampleCount * 2);
  const tVar0 = performance.now();
  for (let i = 0; i < sampleCount; i++) {
    writerVar.writeVarInt(i % 128);
  }
  const varMs = Math.max(0.1, performance.now() - tVar0);
  const varBuf = writerVar.toBuffer();
  const varReader = new ByteReader(varBuf);
  let sinkVar = 0;
  for (let i = 0; i < sampleCount; i++) sinkVar += varReader.readVarInt();
  if (sinkVar < 0) throw new Error('unexpected');
  const fixedBytes = sampleCount * 4;
  const savedVarPct = Math.round(((fixedBytes - varBuf.length) / fixedBytes) * 100);

  // 2. PalettedChunk memory footprint vs flat Int32[4096] across 64 terrain sections
  let palettedBytes = 0;
  const sectionsCount = 64;
  const tGen0 = performance.now();
  for (let i = 0; i < sectionsCount; i++) {
    const cx = i % 8;
    const sy = Math.floor(i / 8) - 1; // covers stone, terrain, air
    const sec = generateChunkSection(42, cx, sy, 0);
    palettedBytes += sec.estimateBytes();
  }
  const genMs = Math.max(0.1, performance.now() - tGen0);
  const flatBytes = sectionsCount * FLAT_INT32_BYTES;
  const savedChunkPct = Math.round(((flatBytes - palettedBytes) / flatBytes) * 100);

  // 3. SpatialHashGrid O(1) neighbor search vs brute-force O(n²) scan (400 entities)
  const entityCount = 400;
  const coords: { id: string; x: number; z: number }[] = [];
  const grid = new SpatialHashGrid(16);
  for (let i = 0; i < entityCount; i++) {
    const x = ((i * 73) % 320) - 160;
    const z = ((i * 139) % 320) - 160;
    const id = `e${i}`;
    coords.push({ id, x, z });
    grid.insert(id, x, z);
  }
  const tGrid0 = performance.now();
  let gridHits = 0;
  for (let i = 0; i < entityCount; i++) {
    gridHits += grid.queryNearby(coords[i].x, coords[i].z, 24).length;
  }
  const gridMs = Math.max(0.05, performance.now() - tGrid0);

  const tBrute0 = performance.now();
  let bruteHits = 0;
  for (let i = 0; i < entityCount; i++) {
    const a = coords[i];
    for (let j = 0; j < entityCount; j++) {
      const b = coords[j];
      if (Math.abs(a.x - b.x) <= 24 && Math.abs(a.z - b.z) <= 24) bruteHits++;
    }
  }
  const bruteMs = Math.max(0.05, performance.now() - tBrute0);
  if (gridHits < 0 || bruteHits < 0) throw new Error('unexpected');
  const speedup = Math.round((bruteMs / gridMs) * 10) / 10;

  // 4. Binary NBT round-trip throughput (500 iterations)
  const nbtIters = 500;
  const tNbt0 = performance.now();
  let nbtBytesTotal = 0;
  for (let i = 0; i < nbtIters; i++) {
    const res = runNbtRoundTrip(`Player${i % 10}`, 20, i, 64, -i);
    nbtBytesTotal += res.bytes;
  }
  const nbtMs = Math.max(0.1, performance.now() - tNbt0);
  const nbtOpsPerSec = Math.round((nbtIters / nbtMs) * 1000);

  const durationMs = Math.round((performance.now() - globalStart) * 10) / 10;

  return {
    timestamp: new Date().toISOString(),
    durationMs,
    host: {
      nodeVersion: process.version,
      cpuCount: os.cpus().length,
      platform: `${os.platform()} ${os.arch()}`,
      freeMemMb: Math.round(os.freemem() / 1048576),
      totalMemMb: Math.round(os.totalmem() / 1048576),
    },
    metrics: [
      {
        id: 'paletted-memory',
        title: 'Память на 64 секции чанков',
        description: 'Реальная генерация 64 секций 16×16×16: PalettedChunk vs плоский массив int32[4096].',
        unit: 'КБ',
        kvantValue: Math.round((palettedBytes / 1024) * 10) / 10,
        baselineValue: Math.round((flatBytes / 1024) * 10) / 10,
        kvantLabel: `${(palettedBytes / 1024).toFixed(1)} КБ (генерация ${genMs.toFixed(1)} мс)`,
        baselineLabel: `${(flatBytes / 1024).toFixed(1)} КБ`,
        improvementLabel: `−${savedChunkPct}% ОЗУ`,
        lowerIsBetter: true,
      },
      {
        id: 'spatial-grid',
        title: 'Поиск соседей для 400 сущностей',
        description: 'Замер реального времени: SpatialHashGrid O(1) против полного перебора O(n²).',
        unit: 'мс',
        kvantValue: Math.round(gridMs * 100) / 100,
        baselineValue: Math.round(bruteMs * 100) / 100,
        kvantLabel: `${gridMs.toFixed(2)} мс`,
        baselineLabel: `${bruteMs.toFixed(2)} мс`,
        improvementLabel: `${speedup}× быстрее`,
        lowerIsBetter: true,
      },
      {
        id: 'varint-wire',
        title: 'Размер 100 000 целых чисел в сети',
        description: 'Сравнение кодека Minecraft VarInt с фиксированным 4-байтовым int32.',
        unit: 'КБ',
        kvantValue: Math.round((varBuf.length / 1024) * 10) / 10,
        baselineValue: Math.round((fixedBytes / 1024) * 10) / 10,
        kvantLabel: `${(varBuf.length / 1024).toFixed(1)} КБ (${varMs.toFixed(1)} мс)`,
        baselineLabel: `${(fixedBytes / 1024).toFixed(1)} КБ`,
        improvementLabel: `−${savedVarPct}% трафика`,
        lowerIsBetter: true,
      },
      {
        id: 'nbt-throughput',
        title: 'Сериализация NBT (500 циклов)',
        description: 'Полный цикл кодирования и декодирования CompoundTag игрока.',
        unit: 'мс',
        kvantValue: Math.round(nbtMs * 10) / 10,
        baselineValue: Math.round(nbtMs * 10) / 10,
        kvantLabel: `${nbtOpsPerSec.toLocaleString('ru-RU')} опер/сек (${Math.round(nbtBytesTotal / 1024)} КБ)`,
        baselineLabel: `${nbtMs.toFixed(1)} мс на 500 циклов`,
        improvementLabel: `${Math.round(nbtBytesTotal / nbtIters)} Б/игрок`,
        lowerIsBetter: true,
      },
    ],
  };
}
