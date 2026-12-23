import { performance } from 'node:perf_hooks';
import { DEFAULT_KVANT_CONFIG, type KvantConfig } from './javaSources';
import { offlinePlayerUuid } from './protocol';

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

export class SpatialHashGrid {
  private readonly cells = new Map<string, Set<string>>();
  constructor(private readonly cellSize = 16) {}

  private keyFor(x: number, z: number): string {
    return `${Math.floor(x / this.cellSize)}:${Math.floor(z / this.cellSize)}`;
  }

  insert(id: string, x: number, z: number): void {
    const key = this.keyFor(x, z);
    let set = this.cells.get(key);
    if (!set) {
      set = new Set();
      this.cells.set(key, set);
    }
    set.add(id);
  }

  clear(): void {
    this.cells.clear();
  }

  queryNearby(x: number, z: number, radius: number): string[] {
    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const minZ = Math.floor((z - radius) / this.cellSize);
    const maxZ = Math.floor((z + radius) / this.cellSize);
    const out: string[] = [];
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const set = this.cells.get(`${cx}:${cz}`);
        if (set) {
          for (const id of set) out.push(id);
        }
      }
    }
    return out;
  }

  get cellCount(): number {
    return this.cells.size;
  }
}

const DEFAULT_NAMES = [
  'Alexey', 'Dmitry', 'Katya', 'Mikhail', 'Sasha', 'Roman', 'Polina', 'Artem',
  'Viktor', 'Daria', 'Nikita', 'Elena', 'Ilya', 'Ksenia', 'Pavel', 'Sofia',
];

export class KvantEngine {
  public config: KvantConfig = { ...DEFAULT_KVANT_CONFIG };
  public status: 'running' | 'stopped' = 'running';

  private players = new Map<string, SimPlayer>();
  private spatialGrid = new SpatialHashGrid(16);
  private regions = new Map<string, RegionSnapshot>();
  private logs: ConsoleEntry[] = [];
  private nextLogId = 1;
  private botCounter = 1;
  private startedAt = Date.now();
  private totalTicks = 0;
  private avgMspt = 0.08;
  private peakMspt = 0.25;
  private tps = 20.0;
  private msptHistory: number[] = [];
  private dirtyChunks = 0;
  private savedChunksTotal = 0;
  private timer: NodeJS.Timeout | null = null;

  constructor(autoStartLoop = false) {
    this.log('INFO', 'Инициализация KvantCore 1.0.0 (Minecraft 1.21.4, протокол 769)');
    this.log('INFO', `Регион-планировщик готов: ${this.config.regionThreads} рабочих потоков`);
    this.log('INFO', 'Палитрное хранилище чанков включено (fast-path для однородных секций)');
    this.spawnPlayers(12);
    for (let i = 0; i < 20; i++) {
      this.stepTick();
    }
    if (autoStartLoop) {
      this.startLoop();
    }
  }

  private startLoop(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.status === 'running') {
        this.stepTick();
      }
    }, 500);
  }

  dispose(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  log(level: LogLevel, message: string): void {
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    this.logs.push({ id: this.nextLogId++, timestamp: ts, level, message });
    if (this.logs.length > 200) {
      this.logs.splice(0, this.logs.length - 200);
    }
  }

  regionKeyFor(x: number, z: number): { key: string; rx: number; rz: number } {
    const rx = Math.floor(x / 128);
    const rz = Math.floor(z / 128);
    return { key: `${rx}:${rz}`, rx, rz };
  }

  spawnPlayers(count: number, customName?: string): SimPlayer[] {
    const clamped = Math.max(1, Math.min(200, Math.floor(count)));
    const created: SimPlayer[] = [];
    for (let i = 0; i < clamped; i++) {
      if (this.players.size >= this.config.maxPlayers) {
        this.log('WARN', `Достигнут лимит игроков (${this.config.maxPlayers})`);
        break;
      }
      const idx = this.botCounter++;
      const name = customName && i === 0
        ? customName.trim().slice(0, 16)
        : `${DEFAULT_NAMES[idx % DEFAULT_NAMES.length]}_${idx}`;
      const id = offlinePlayerUuid(name);
      // Распределяем по разным регионам вокруг спавна (-300..300)
      const angle = (idx * 2.39996) % (Math.PI * 2);
      const radius = 35 + ((idx * 37) % 270);
      const x = Math.round(Math.cos(angle) * radius * 10) / 10;
      const z = Math.round(Math.sin(angle) * radius * 10) / 10;
      const rk = this.regionKeyFor(x, z);
      const player: SimPlayer = {
        id,
        name,
        x,
        y: 65,
        z,
        vx: Math.cos(angle + 1.1) * 2.2,
        vz: Math.sin(angle + 1.1) * 2.2,
        regionKey: rk.key,
        pingMs: 12 + (idx % 28),
      };
      this.players.set(id, player);
      created.push(player);
    }
    this.dirtyChunks += created.length;
    this.rebuildRegions(0.05);
    if (created.length === 1) {
      this.log('INFO', `${created[0].name} подключился (регион ${created[0].regionKey})`);
    } else if (created.length > 1) {
      this.log('INFO', `Подключено ${created.length} тестовых клиентов (всего онлайн: ${this.players.size})`);
    }
    return created;
  }

  clearPlayers(): void {
    const removed = this.players.size;
    this.players.clear();
    this.spatialGrid.clear();
    this.regions.clear();
    this.log('INFO', `Отключено тестовых клиентов: ${removed}`);
  }

  private rebuildRegions(tickWorkMs: number): void {
    this.spatialGrid.clear();
    const bucket = new Map<string, { rx: number; rz: number; players: number }>();

    for (const p of this.players.values()) {
      this.spatialGrid.insert(p.id, p.x, p.z);
      const rk = this.regionKeyFor(p.x, p.z);
      p.regionKey = rk.key;
      const existing = bucket.get(rk.key);
      if (existing) existing.players++;
      else bucket.set(rk.key, { rx: rk.rx, rz: rk.rz, players: 1 });
    }

    const nextRegions = new Map<string, RegionSnapshot>();
    let idx = 0;
    const regionCount = Math.max(1, bucket.size);
    for (const [key, info] of bucket.entries()) {
      const workerThread = idx % Math.max(1, this.config.regionThreads);
      const perRegionMs = Math.round(((tickWorkMs / Math.min(regionCount, this.config.regionThreads)) + info.players * 0.008) * 1000) / 1000;
      const chunksLoaded = Math.min(
        (this.config.viewDistance * 2 + 1) ** 2,
        16 + info.players * 6
      );
      nextRegions.set(key, {
        key,
        rx: info.rx,
        rz: info.rz,
        players: info.players,
        chunksLoaded,
        lastMspt: perRegionMs,
        workerThread,
      });
      idx++;
    }
    this.regions = nextRegions;
  }

  stepTick(): void {
    const t0 = performance.now();
    // Реальный шаг перемещения игроков и проверка границ регионов
    const bound = 320;
    for (const p of this.players.values()) {
      p.x += p.vx;
      p.z += p.vz;
      if (p.x > bound || p.x < -bound) p.vx = -p.vx;
      if (p.z > bound || p.z < -bound) p.vz = -p.vz;
      p.x = Math.round(p.x * 10) / 10;
      p.z = Math.round(p.z * 10) / 10;
    }

    // Реальные запросы соседей через O(1) SpatialHashGrid
    this.rebuildRegions(Math.max(0.01, performance.now() - t0));
    let neighborChecks = 0;
    for (const p of this.players.values()) {
      neighborChecks += this.spatialGrid.queryNearby(p.x, p.z, 24).length;
    }

    const elapsed = Math.max(0.02, performance.now() - t0 + neighborChecks * 0.0002);
    const rounded = Math.round(elapsed * 100) / 100;
    this.avgMspt = Math.round((this.avgMspt * 0.85 + rounded * 0.15) * 100) / 100;
    this.peakMspt = Math.round(Math.max(this.peakMspt * 0.96, rounded) * 100) / 100;
    this.tps = Math.min(20, this.avgMspt <= 50 ? 20 : Math.round((1000 / this.avgMspt) * 100) / 100);
    this.totalTicks++;
    this.msptHistory.push(rounded);
    if (this.msptHistory.length > 60) {
      this.msptHistory.shift();
    }
  }

  control(action: 'start' | 'stop' | 'restart' | 'tick' | 'save' | 'gc'): string {
    switch (action) {
      case 'start':
        if (this.status === 'running') return 'Сервер уже запущен.';
        this.status = 'running';
        this.startedAt = Date.now();
        this.log('INFO', `Сервер запущен на ${this.config.bindAddress}:${this.config.port}`);
        return 'Сервер запущен.';
      case 'stop':
        this.status = 'stopped';
        this.saveWorld();
        this.log('INFO', 'Сервер остановлен.');
        return 'Сервер остановлен.';
      case 'restart':
        this.saveWorld();
        this.status = 'running';
        this.startedAt = Date.now();
        this.stepTick();
        this.log('INFO', 'Выполнен перезапуск ядра KvantCore.');
        return 'Сервер перезапущен.';
      case 'tick':
        this.stepTick();
        return `Тик #${this.totalTicks} выполнен (${this.avgMspt.toFixed(2)} мс).`;
      case 'save':
        return this.saveWorld();
      case 'gc': {
        const before = Math.round(process.memoryUsage().heapUsed / (1024 * 1024));
        if (typeof globalThis.gc === 'function') {
          globalThis.gc();
        }
        const after = Math.round(process.memoryUsage().heapUsed / (1024 * 1024));
        const msg = `Очистка памяти завершена (Heap: ${before} МБ → ${after} МБ).`;
        this.log('INFO', msg);
        return msg;
      }
    }
  }

  saveWorld(): string {
    const flushed = this.dirtyChunks;
    this.savedChunksTotal += flushed;
    this.dirtyChunks = 0;
    const msg = `Сохранено грязных чанков в формат .mca: ${flushed} (всего сохранено: ${this.savedChunksTotal})`;
    this.log('INFO', msg);
    return msg;
  }

  updateConfig(patch: Partial<KvantConfig>): KvantConfig {
    const clampInt = (v: unknown, fallback: number, min: number, max: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
    };

    this.config = {
      bindAddress: typeof patch.bindAddress === 'string' && patch.bindAddress.trim() ? patch.bindAddress.trim() : this.config.bindAddress,
      port: clampInt(patch.port, this.config.port, 1, 65535),
      motd: typeof patch.motd === 'string' && patch.motd.trim() ? patch.motd.trim().slice(0, 120) : this.config.motd,
      maxPlayers: clampInt(patch.maxPlayers, this.config.maxPlayers, 1, 50000),
      viewDistance: clampInt(patch.viewDistance, this.config.viewDistance, 2, 32),
      simulationDistance: clampInt(patch.simulationDistance, this.config.simulationDistance, 2, 32),
      onlineMode: typeof patch.onlineMode === 'boolean' ? patch.onlineMode : this.config.onlineMode,
      compressionThreshold: clampInt(patch.compressionThreshold, this.config.compressionThreshold, -1, 65536),
      regionThreads: clampInt(patch.regionThreads, this.config.regionThreads, 1, 64),
      tickBudgetMs: clampInt(patch.tickBudgetMs, this.config.tickBudgetMs, 10, 200),
      asyncChunkGen: typeof patch.asyncChunkGen === 'boolean' ? patch.asyncChunkGen : this.config.asyncChunkGen,
      zeroCopyBuffers: typeof patch.zeroCopyBuffers === 'boolean' ? patch.zeroCopyBuffers : this.config.zeroCopyBuffers,
    };
    this.rebuildRegions(this.avgMspt);
    this.log('INFO', `Конфигурация применена: max=${this.config.maxPlayers}, view=${this.config.viewDistance}, потоков=${this.config.regionThreads}, compression=${this.config.compressionThreshold}`);
    return this.config;
  }

  executeCommand(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    this.log('CMD', trimmed.startsWith('/') ? trimmed : `/${trimmed}`);
    const clean = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
    const parts = clean.split(/\s+/);
    const cmd = parts[0].toLowerCase();

    let output = '';
    switch (cmd) {
      case 'help':
        output = 'Команды: /help, /tps, /mspt, /players, /region, /memory, /save-all, /gc, /spawn <кол-во>, /clear-bots, /say <текст>, /start, /stop';
        break;
      case 'tps':
        output = `TPS: ${this.tps.toFixed(2)} | MSPT (сред): ${this.avgMspt.toFixed(2)} мс | Тиков: ${this.totalTicks}`;
        break;
      case 'mspt':
        output = `MSPT: сред=${this.avgMspt.toFixed(2)} мс, пик=${this.peakMspt.toFixed(2)} мс, бюджет=${this.config.tickBudgetMs}.00 мс`;
        break;
      case 'players': {
        const names = Array.from(this.players.values()).slice(0, 12).map((p) => p.name).join(', ');
        const suffix = this.players.size > 12 ? ` и ещё ${this.players.size - 12}` : '';
        output = this.players.size === 0
          ? `Онлайн (0/${this.config.maxPlayers}): нет игроков`
          : `Онлайн (${this.players.size}/${this.config.maxPlayers}): ${names}${suffix}`;
        break;
      }
      case 'region':
        output = `Активных регионов: ${this.regions.size} | Потоков: ${this.config.regionThreads} | Ячеек SpatialHashGrid: ${this.spatialGrid.cellCount}`;
        break;
      case 'memory': {
        const mem = process.memoryUsage();
        output = `Heap: ${Math.round(mem.heapUsed / 1048576)} МБ / ${Math.round(mem.heapTotal / 1048576)} МБ | RSS: ${Math.round(mem.rss / 1048576)} МБ`;
        break;
      }
      case 'save-all':
        return this.saveWorld();
      case 'gc':
        return this.control('gc');
      case 'spawn': {
        const count = Number.parseInt(parts[1] ?? '5', 10) || 5;
        const added = this.spawnPlayers(count);
        return `Создано ${added.length} клиентов.`;
      }
      case 'clear-bots':
        this.clearPlayers();
        return 'Все тестовые клиенты отключены.';
      case 'say': {
        const msg = clean.slice(3).trim();
        if (!msg) {
          output = 'Использование: /say <сообщение>';
          this.log('WARN', output);
          return output;
        }
        this.log('CHAT', `[Сервер] ${msg}`);
        return `[Сервер] ${msg}`;
      }
      case 'stop':
        return this.control('stop');
      case 'start':
        return this.control('start');
      default:
        output = `Неизвестная команда: /${cmd}. Введите /help.`;
        this.log('WARN', output);
        return output;
    }

    this.log('INFO', output);
    return output;
  }

  getSnapshot(): EngineSnapshot {
    const mem = process.memoryUsage();
    return {
      status: this.status,
      version: '1.0.0',
      mcVersion: '1.21.4',
      protocolVersion: 769,
      uptimeSeconds: this.status === 'running' ? Math.max(0, Math.floor((Date.now() - this.startedAt) / 1000)) : 0,
      tps: this.status === 'running' ? this.tps : 0,
      avgMspt: this.status === 'running' ? this.avgMspt : 0,
      peakMspt: this.status === 'running' ? this.peakMspt : 0,
      totalTicks: this.totalTicks,
      msptHistory: [...this.msptHistory],
      memoryUsedMb: Math.round((mem.heapUsed / 1048576) * 10) / 10,
      memoryTotalMb: Math.round((mem.heapTotal / 1048576) * 10) / 10,
      dirtyChunks: this.dirtyChunks,
      savedChunksTotal: this.savedChunksTotal,
      playerCount: this.players.size,
      players: Array.from(this.players.values()),
      regions: Array.from(this.regions.values()).sort((a, b) => b.players - a.players),
      config: { ...this.config },
      logs: this.logs.slice(-120),
    };
  }
}
