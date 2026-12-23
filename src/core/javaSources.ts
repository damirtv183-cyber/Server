import { JAVA_SOURCES_PART_A, type JavaSourceFile } from './javaCoreSourcesA';
import { JAVA_SOURCES_PART_B } from './javaCoreSourcesB';
import { JAVA_SOURCES_PART_C } from './javaCoreSourcesC';
import { JAVA_SOURCES_PART_D } from './javaCoreSourcesD';
import { JAVA_SOURCES_PART_E } from './javaCoreSourcesE';
import { JAVA_SOURCES_PART_F } from './javaCoreSourcesF';
import { JAVA_SOURCES_PART_G } from './javaCoreSourcesG';

export type { JavaSourceFile };

export interface KvantConfig {
  bindAddress: string;
  port: number;
  motd: string;
  maxPlayers: number;
  viewDistance: number;
  simulationDistance: number;
  onlineMode: boolean;
  compressionThreshold: number;
  regionThreads: number;
  tickBudgetMs: number;
  asyncChunkGen: boolean;
  zeroCopyBuffers: boolean;
}

export const DEFAULT_KVANT_CONFIG: KvantConfig = {
  bindAddress: '0.0.0.0',
  port: 25565,
  motd: 'KvantCore 1.21.4 — Высокоскоростной сервер',
  maxPlayers: 120,
  viewDistance: 10,
  simulationDistance: 8,
  onlineMode: false,
  compressionThreshold: 256,
  regionThreads: 4,
  tickBudgetMs: 50,
  asyncChunkGen: true,
  zeroCopyBuffers: true,
};

export function renderServerProperties(cfg: KvantConfig): string {
  return [
    '# Конфигурация сервера Minecraft: Java Edition (KvantCore 1.21.4)',
    `server-ip=${cfg.bindAddress}`,
    `server-port=${cfg.port}`,
    `motd=${cfg.motd}`,
    `max-players=${cfg.maxPlayers}`,
    `view-distance=${cfg.viewDistance}`,
    `simulation-distance=${cfg.simulationDistance}`,
    `online-mode=${cfg.onlineMode}`,
    `network-compression-threshold=${cfg.compressionThreshold}`,
    'difficulty=normal',
    'gamemode=survival',
    'pvp=true',
    'enable-command-block=false',
    '',
  ].join('\n');
}

export function renderKvantProperties(cfg: KvantConfig): string {
  return [
    '# Расширенная оптимизация ядра KvantCore',
    `region-threads=${cfg.regionThreads}`,
    `tick-budget-ms=${cfg.tickBudgetMs}`,
    `async-chunk-gen=${cfg.asyncChunkGen}`,
    `zero-copy-buffers=${cfg.zeroCopyBuffers}`,
    'spatial-hash-cell-size=16',
    'paletted-single-value-fast-path=true',
    '',
  ].join('\n');
}

export function getAllJavaSources(cfg: KvantConfig = DEFAULT_KVANT_CONFIG): JavaSourceFile[] {
  const dynamicConfigs: JavaSourceFile[] = [
    {
      id: 'server-properties',
      path: 'server.properties',
      name: 'server.properties',
      category: 'build',
      language: 'properties',
      summary: 'Текущая конфигурация сервера (синхронизируется с вкладкой Настройки).',
      content: renderServerProperties(cfg),
    },
    {
      id: 'kvant-properties',
      path: 'kvant.properties',
      name: 'kvant.properties',
      category: 'build',
      language: 'properties',
      summary: 'Параметры многопоточного движка KvantCore.',
      content: renderKvantProperties(cfg),
    },
  ];
  return [...JAVA_SOURCES_PART_A, ...JAVA_SOURCES_PART_B, ...JAVA_SOURCES_PART_C, ...JAVA_SOURCES_PART_D, ...JAVA_SOURCES_PART_E, ...JAVA_SOURCES_PART_F, ...JAVA_SOURCES_PART_G, ...dynamicConfigs];
}

export function getSourceSummaryList(cfg: KvantConfig = DEFAULT_KVANT_CONFIG) {
  return getAllJavaSources(cfg).map((f) => ({
    id: f.id,
    path: f.path,
    name: f.name,
    category: f.category,
    language: f.language,
    summary: f.summary,
    lines: f.content.split('\n').length,
    bytes: Buffer.byteLength(f.content, 'utf8'),
  }));
}
