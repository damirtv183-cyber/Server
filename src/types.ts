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

export interface SimPlayer {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  regionKey: string;
  pingMs: number;
}

export interface RegionSnapshot {
  key: string;
  rx: number;
  rz: number;
  players: number;
  chunksLoaded: number;
  lastMspt: number;
  workerThread: number;
}

export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'CHAT' | 'CMD';

export interface ConsoleEntry {
  id: number;
  timestamp: string;
  level: LogLevel;
  message: string;
}

export interface EngineSnapshot {
  status: 'running' | 'stopped';
  version: string;
  mcVersion: string;
  protocolVersion: number;
  uptimeSeconds: number;
  tps: number;
  avgMspt: number;
  peakMspt: number;
  totalTicks: number;
  msptHistory: number[];
  memoryUsedMb: number;
  memoryTotalMb: number;
  dirtyChunks: number;
  savedChunksTotal: number;
  playerCount: number;
  players: SimPlayer[];
  regions: RegionSnapshot[];
  config: KvantConfig;
  logs: ConsoleEntry[];
}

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

export interface ProtocolRoundTripResult {
  protocolVersion: number;
  mcVersion: string;
  offlineUuid: string;
  compressionThreshold: number;
  packets: {
    name: string;
    packetId: string;
    bytesRaw: number;
    bytesCompressed: number;
    savedPercent: number;
    hex: string;
    decoded: unknown;
  }[];
  totalRawBytes: number;
  totalWireBytes: number;
}

export interface NbtRoundTripResult {
  rootName: string;
  bytes: number;
  lossless: boolean;
  hex: string;
  decoded: Record<string, { type: string; value: unknown }>;
}

export interface SourceSummary {
  id: string;
  path: string;
  name: string;
  category: 'build' | 'core' | 'protocol' | 'world' | 'engine' | 'nbt' | 'plugin';
  language: string;
  summary: string;
  lines: number;
  bytes: number;
}

export interface SourceFileFull extends SourceSummary {
  content: string;
}

export type AppTab = 'overview' | 'paper' | 'mechanics' | 'console' | 'benchmarks' | 'protocol' | 'source' | 'config';
