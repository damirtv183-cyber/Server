import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { runLiveBenchmarks } from './src/core/benchmarks';
import { comparePathfinding } from './src/core/flowField';
import { compareChunkGeneration } from './src/core/holographicChunkGen';
import { getAllJavaSources, getSourceSummaryList } from './src/core/javaSources';
import { computeFallDamage, computeJavaDamage, matchCraftingRecipe, smeltItem, solveRedstoneAndLight, type GridCellType } from './src/core/mechanics';
import {
  DEFAULT_PAPER_FORK_OPTIONS,
  getPaperForkFiles,
  type PaperBuildSummary,
  type PaperForkOptions,
} from './src/core/paperFork';
import { runNbtRoundTrip } from './src/core/nbt';
import { MC_PROTOCOL_VERSION, runProtocolRoundTrip } from './src/core/protocol';
import { KvantEngine } from './src/core/regionEngine';
import { buildZipArchive, buildZipArchiveToFile, type ZipFileEntry } from './src/core/zipBuilder';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const engine = new KvantEngine(true);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  // Health & state
  app.get('/api/state', (_req, res) => {
    res.json(engine.getSnapshot());
  });

  // Server lifecycle control
  app.post('/api/control', (req, res) => {
    const action = req.body?.action;
    const allowed = new Set(['start', 'stop', 'restart', 'tick', 'save', 'gc']);
    if (typeof action !== 'string' || !allowed.has(action)) {
      res.status(400).json({ error: 'Недопустимое действие управления.' });
      return;
    }
    const message = engine.control(action as 'start' | 'stop' | 'restart' | 'tick' | 'save' | 'gc');
    res.json({ message, state: engine.getSnapshot() });
  });

  // Console command execution
  app.post('/api/command', (req, res) => {
    const command = req.body?.command;
    if (typeof command !== 'string' || !command.trim()) {
      res.status(400).json({ error: 'Введите команду.' });
      return;
    }
    const output = engine.executeCommand(command.slice(0, 256));
    res.json({ output, state: engine.getSnapshot() });
  });

  // Spawn simulated players/entities into regions
  app.post('/api/players/spawn', (req, res) => {
    const count = Number(req.body?.count ?? 10);
    const name = typeof req.body?.name === 'string' ? req.body.name : undefined;
    if (!Number.isFinite(count) || count < 1 || count > 200) {
      res.status(400).json({ error: 'Количество должно быть от 1 до 200.' });
      return;
    }
    const spawned = engine.spawnPlayers(count, name);
    res.json({ spawnedCount: spawned.length, state: engine.getSnapshot() });
  });

  app.post('/api/players/clear', (_req, res) => {
    engine.clearPlayers();
    res.json({ state: engine.getSnapshot() });
  });

  // Live config update
  app.post('/api/config', (req, res) => {
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({ error: 'Ожидался объект конфигурации.' });
      return;
    }
    const config = engine.updateConfig(req.body);
    res.json({ config, state: engine.getSnapshot() });
  });

  // Real binary Minecraft 1.21.4 packet round-trip test
  app.post('/api/protocol/test', (req, res) => {
    const host = typeof req.body?.host === 'string' ? req.body.host : 'play.example.local';
    const portNum = Number(req.body?.port ?? engine.config.port);
    const port = Number.isFinite(portNum) ? Math.max(1, Math.min(65535, Math.round(portNum))) : 25565;
    const username = typeof req.body?.username === 'string' ? req.body.username : 'BuilderTest';
    const protoNum = Number(req.body?.protocolVersion ?? MC_PROTOCOL_VERSION);
    const protocolVersion = Number.isFinite(protoNum) ? Math.max(1, Math.min(9999, Math.round(protoNum))) : MC_PROTOCOL_VERSION;
    const compNum = Number(req.body?.compressionThreshold ?? engine.config.compressionThreshold);
    const compressionThreshold = Number.isFinite(compNum) ? Math.max(-1, Math.min(65536, Math.round(compNum))) : 256;

    const result = runProtocolRoundTrip({
      host,
      port,
      username,
      protocolVersion,
      motd: engine.config.motd,
      maxPlayers: engine.config.maxPlayers,
      onlinePlayers: engine.getSnapshot().playerCount,
      compressionThreshold,
    });
    res.json(result);
  });

  // Real binary NBT codec round-trip test
  app.post('/api/protocol/nbt-test', (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().slice(0, 16) : 'BuilderTest';
    const health = Number(req.body?.health ?? 20);
    const x = Number(req.body?.x ?? 128.5);
    const y = Number(req.body?.y ?? 65.0);
    const z = Number(req.body?.z ?? -42.25);

    const result = runNbtRoundTrip(
      username || 'BuilderTest',
      Number.isFinite(health) ? health : 20,
      Number.isFinite(x) ? x : 0,
      Number.isFinite(y) ? y : 64,
      Number.isFinite(z) ? z : 0
    );
    res.json(result);
  });

  // Real live CPU & memory benchmarks
  app.post('/api/benchmark', (_req, res) => {
    try {
      const report = runLiveBenchmarks();
      res.json(report);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Ошибка бенчмарка.' });
    }
  });

  // Java 21 source file browser API
  app.get('/api/sources', (_req, res) => {
    res.json({ files: getSourceSummaryList(engine.config) });
  });

  app.get('/api/sources/:id', (req, res) => {
    const id = req.params.id;
    const file = getAllJavaSources(engine.config).find((f) => f.id === id);
    if (!file) {
      res.status(404).json({ error: 'Файл исходного кода не найден.' });
      return;
    }
    res.json(file);
  });

  const buildsDir = path.join(__dirname, 'builds');
  const kvantJarPath = path.join(buildsDir, 'kvantcore.jar');
  const pluginJarPath = path.join(buildsDir, 'kvant-optimizer-plugin-3.0.0.jar');
  const agentJarPath = path.join(buildsDir, 'kvant-agent-1.0.0.jar');
  const buildInfoPath = path.join(buildsDir, 'build-info.json');

  // Verified JDK 21 compiled binary status & smoke-test telemetry
  app.get('/api/build-status', (_req, res) => {
    let info: Record<string, unknown> = {};
    try {
      if (fs.existsSync(buildInfoPath)) {
        info = JSON.parse(fs.readFileSync(buildInfoPath, 'utf8')) as Record<string, unknown>;
      }
    } catch {
      info = {};
    }
    res.json({
      ...info,
      kvantcoreAvailable: fs.existsSync(kvantJarPath),
      paperPluginAvailable: fs.existsSync(pluginJarPath),
      jvmAgentAvailable: fs.existsSync(agentJarPath),
    });
  });

  // Direct download of compiled Java 21 server JAR
  app.get('/api/download/kvantcore.jar', (_req, res) => {
    if (!fs.existsSync(kvantJarPath)) {
      res.status(404).json({ error: 'Собранный kvantcore.jar не найден.' });
      return;
    }
    const stat = fs.statSync(kvantJarPath);
    res.setHeader('Content-Type', 'application/java-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="kvantcore.jar"');
    res.setHeader('Content-Length', String(stat.size));
    fs.createReadStream(kvantJarPath).pipe(res);
  });

  // Direct download of compiled Paper + Folia 1.21.4 optimizer plugin v4.0.0 (ZERO-IDLE, ZERO-LIMITS) JAR
  app.get('/api/paper/download-plugin.jar', (_req, res) => {
    if (!fs.existsSync(pluginJarPath)) {
      res.status(404).json({ error: 'Собранный KvantOptimizerPlugin v4.0.0 JAR не найден.' });
      return;
    }
    const stat = fs.statSync(pluginJarPath);
    res.setHeader('Content-Type', 'application/java-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="kvant-optimizer-plugin-3.0.0.jar"');
    res.setHeader('Content-Length', String(stat.size));
    fs.createReadStream(pluginJarPath).pipe(res);
  });

  // Direct download of compiled JVM premain agent JAR (-javaagent)
  app.get('/api/paper/download-agent.jar', (_req, res) => {
    if (!fs.existsSync(agentJarPath)) {
      res.status(404).json({ error: 'Собранный kvant-agent-1.0.0.jar не найден.' });
      return;
    }
    const stat = fs.statSync(agentJarPath);
    res.setHeader('Content-Type', 'application/java-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="kvant-agent-1.0.0.jar"');
    res.setHeader('Content-Length', String(stat.size));
    fs.createReadStream(agentJarPath).pipe(res);
  });

  // Download complete real Java 21 project as a valid .zip archive (including compiled JAR if available)
  app.get('/api/download/kvantcore.zip', (_req, res) => {
    const files: Array<{ path: string; content: string | Buffer }> = getAllJavaSources(engine.config).map((f) => ({
      path: `kvantcore-java21/${f.path}`,
      content: f.content,
    }));
    if (fs.existsSync(kvantJarPath)) {
      files.push({
        path: 'kvantcore-java21/build/libs/kvantcore.jar',
        content: fs.readFileSync(kvantJarPath),
      });
    }
    const zipBuffer = buildZipArchive(files);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="kvantcore-java21-1.21.4.zip"');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  });

  // Real fast Minecraft Java mechanics endpoints
  app.post('/api/mechanics/redstone', (req, res) => {
    const width = Math.max(1, Math.min(24, Number(req.body?.width) || 12));
    const height = Math.max(1, Math.min(16, Number(req.body?.height) || 8));
    const allowed = new Set<GridCellType>([
      'empty', 'wall', 'wire', 'lever_off', 'lever_on', 'torch', 'lamp', 'repeater', 'lantern',
    ]);
    const rawCells = Array.isArray(req.body?.cells) ? req.body.cells : [];
    const cells: GridCellType[] = Array.from({ length: width * height }, (_, i) => {
      const c = rawCells[i];
      return typeof c === 'string' && allowed.has(c as GridCellType) ? (c as GridCellType) : 'empty';
    });
    res.json(solveRedstoneAndLight(width, height, cells));
  });

  app.post('/api/mechanics/combat', (req, res) => {
    const rawDamage = Number(req.body?.rawDamage ?? 7);
    const armor = Number(req.body?.armor ?? 0);
    const toughness = Number(req.body?.toughness ?? 0);
    const isCritical = Boolean(req.body?.isCritical);
    const fallDistance = Number(req.body?.fallDistance ?? 0);
    res.json({
      ...computeJavaDamage({
        rawDamage: Number.isFinite(rawDamage) ? rawDamage : 7,
        armor: Number.isFinite(armor) ? armor : 0,
        toughness: Number.isFinite(toughness) ? toughness : 0,
        isCritical,
      }),
      fallDamage: computeFallDamage(Number.isFinite(fallDistance) ? fallDistance : 0),
    });
  });

  app.post('/api/mechanics/craft', (req, res) => {
    const grid = Array.isArray(req.body?.grid) ? req.body.grid.slice(0, 9).map(String) : [];
    const smeltInput = typeof req.body?.smeltInput === 'string' ? req.body.smeltInput : '';
    res.json({
      recipe: matchCraftingRecipe(grid),
      smelt: smeltInput ? smeltItem(smeltInput) : null,
    });
  });

  app.post('/api/mechanics/flowfield', (req, res) => {
    const width = Math.max(6, Math.min(24, Number(req.body?.width) || 18));
    const height = Math.max(6, Math.min(16, Number(req.body?.height) || 10));
    const rawWalls = Array.isArray(req.body?.walls) ? req.body.walls : [];
    const walls = Array.from({ length: width * height }, (_, i) => Boolean(rawWalls[i]));
    const tx = Math.max(0, Math.min(width - 1, Math.round(Number(req.body?.target?.x ?? 15))));
    const ty = Math.max(0, Math.min(height - 1, Math.round(Number(req.body?.target?.y ?? 4))));
    const mobCount = Math.max(1, Math.min(200, Math.round(Number(req.body?.mobCount ?? 80))));
    res.json(comparePathfinding(width, height, walls, { x: tx, y: ty }, mobCount));
  });

  app.post('/api/mechanics/chunkgen', (req, res) => {
    const seed = Number.isFinite(Number(req.body?.seed)) ? Math.round(Number(req.body.seed)) : 42;
    const chunkCount = Math.max(4, Math.min(64, Math.round(Number(req.body?.chunkCount) || 24)));
    const roughness = Math.max(0.4, Math.min(2.0, Number(req.body?.roughness) || 1.0));
    const caves = Math.max(0.0, Math.min(1.5, Number.isFinite(Number(req.body?.caves)) ? Number(req.body.caves) : 0.8));
    const exactRefine = Boolean(req.body?.exactRefine);
    res.json(compareChunkGeneration({ seed, chunkCount, roughness, caves, exactRefine }));
  });

  // Live PaperMC v3 (fill.papermc.io) API lookup & custom Paper Fork ZIP generator
  const paperBuildsCache = new Map<string, { fetchedAt: number; builds: PaperBuildSummary[] }>();
  const allowedPaperVersions = new Set(['1.21.4', '1.21.5', '1.21.3', '1.21.1', '1.20.6', '1.20.4']);

  async function fetchPaperBuilds(version: string): Promise<PaperBuildSummary[]> {
    const cached = paperBuildsCache.get(version);
    if (cached && Date.now() - cached.fetchedAt < 5 * 60 * 1000) {
      return cached.builds;
    }
    const url = `https://fill.papermc.io/v3/projects/paper/versions/${encodeURIComponent(version)}/builds`;
    const response = await fetch(url, {
      headers: { 'User-Agent': 'KvantCoreBuilder/1.0.0 (kvantcore@example.local)' },
    });
    if (!response.ok) {
      throw new Error(`PaperMC API вернул HTTP ${response.status}`);
    }
    const raw = (await response.json()) as Array<{
      id: number;
      time: string;
      channel: string;
      commits?: Array<{ sha?: string; message?: string }>;
      downloads?: Record<string, { name?: string; size?: number; url?: string; checksums?: { sha256?: string } }>;
    }>;
    const builds: PaperBuildSummary[] = raw
      .filter((b) => b.downloads?.['server:default']?.url)
      .slice(0, 12)
      .map((b) => {
        const dl = b.downloads!['server:default'];
        const firstCommit = b.commits?.[0];
        return {
          id: b.id,
          time: b.time,
          channel: b.channel || 'STABLE',
          jarName: dl.name || `paper-${version}-${b.id}.jar`,
          sizeBytes: dl.size || 0,
          sha256: dl.checksums?.sha256 || '',
          downloadUrl: dl.url || '',
          commitSha: firstCommit?.sha || '',
          commitMessage: (firstCommit?.message || '').split('\n')[0],
        };
      });
    paperBuildsCache.set(version, { fetchedAt: Date.now(), builds });
    return builds;
  }

  function sanitizePaperOptions(body: unknown): PaperForkOptions {
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const ver = typeof b.mcVersion === 'string' && allowedPaperVersions.has(b.mcVersion) ? b.mcVersion : '1.21.4';
    const preset = b.preset === 'low_ram' || b.preset === 'max_tps' || b.preset === 'balanced' ? b.preset : DEFAULT_PAPER_FORK_OPTIONS.preset;
    const gcProfile = b.gcProfile === 'aikar_g1gc' || b.gcProfile === 'zgc' ? b.gcProfile : DEFAULT_PAPER_FORK_OPTIONS.gcProfile;
    const ramRaw = Number(b.ramMb ?? DEFAULT_PAPER_FORK_OPTIONS.ramMb);
    const colRaw = Number(b.maxEntityCollisions ?? DEFAULT_PAPER_FORK_OPTIONS.maxEntityCollisions);
    return {
      mcVersion: ver,
      preset,
      gcProfile,
      ramMb: Number.isFinite(ramRaw) ? Math.max(1024, Math.min(65536, Math.round(ramRaw))) : 4096,
      alternateCurrentRedstone: typeof b.alternateCurrentRedstone === 'boolean' ? b.alternateCurrentRedstone : true,
      optimizeHoppers: typeof b.optimizeHoppers === 'boolean' ? b.optimizeHoppers : true,
      disableArmorStandTick: typeof b.disableArmorStandTick === 'boolean' ? b.disableArmorStandTick : true,
      disableInactiveVillagers: typeof b.disableInactiveVillagers === 'boolean' ? b.disableInactiveVillagers : true,
      dynamicViewDistance: typeof b.dynamicViewDistance === 'boolean' ? b.dynamicViewDistance : true,
      maxEntityCollisions: Number.isFinite(colRaw) ? Math.max(1, Math.min(8, Math.round(colRaw))) : 2,
      packetRateLimit: typeof b.packetRateLimit === 'boolean' ? b.packetRateLimit : true,
    };
  }

  app.get('/api/paper/builds', async (req, res) => {
    const rawVer = typeof req.query.version === 'string' ? req.query.version : '1.21.4';
    const version = allowedPaperVersions.has(rawVer) ? rawVer : '1.21.4';
    try {
      const builds = await fetchPaperBuilds(version);
      res.json({ version, builds });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Не удалось связаться с PaperMC API.',
        version,
        builds: [],
      });
    }
  });

  app.post('/api/paper/preview', async (req, res) => {
    const opts = sanitizePaperOptions(req.body);
    let latestBuild: PaperBuildSummary | null = null;
    try {
      const builds = await fetchPaperBuilds(opts.mcVersion);
      const selectedId = Number(req.body?.buildId);
      latestBuild = builds.find((b) => b.id === selectedId) ?? builds.find((b) => b.channel === 'STABLE') ?? builds[0] ?? null;
    } catch {
      latestBuild = null;
    }
    const files = getPaperForkFiles(opts, engine.config, latestBuild);
    res.json({ build: latestBuild, files });
  });

  app.post('/api/paper/download-fork.zip', async (req, res) => {
    const opts = sanitizePaperOptions(req.body);
    let latestBuild: PaperBuildSummary | null = null;
    try {
      const builds = await fetchPaperBuilds(opts.mcVersion);
      const selectedId = Number(req.body?.buildId);
      latestBuild = builds.find((b) => b.id === selectedId) ?? builds.find((b) => b.channel === 'STABLE') ?? builds[0] ?? null;
    } catch {
      latestBuild = null;
    }
    const zipEntries: Array<{ path: string; content: string | Buffer }> = getPaperForkFiles(opts, engine.config, latestBuild).map((f) => ({
      path: `kvant-paper-${opts.mcVersion}/${f.path}`,
      content: f.content,
    }));
    if (fs.existsSync(pluginJarPath)) {
      zipEntries.push({
        path: `kvant-paper-${opts.mcVersion}/plugins/kvant-optimizer-plugin-3.0.0.jar`,
        content: fs.readFileSync(pluginJarPath),
      });
    }
    if (fs.existsSync(agentJarPath)) {
      zipEntries.push({
        path: `kvant-paper-${opts.mcVersion}/kvant-agent-1.0.0.jar`,
        content: fs.readFileSync(agentJarPath),
      });
    }
    const zipBuffer = buildZipArchive(zipEntries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="kvant-paper-fork-${opts.mcVersion}.zip"`);
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  });

  // Full all-in-one Paper server bundle cache (includes official Paper JAR verified by SHA-256)
  const paperCacheDir = path.join('/tmp', 'kvant-paper-cache');
  const fullBundles = new Map<string, { filePath: string; filename: string; sizeBytes: number; createdAt: number }>();
  const inflightPaperDownloads = new Map<string, Promise<string>>();

  function pruneOldBundles() {
    const cutoff = Date.now() - 15 * 60 * 1000;
    for (const [token, entry] of fullBundles.entries()) {
      if (entry.createdAt < cutoff) {
        fullBundles.delete(token);
        try {
          if (fs.existsSync(entry.filePath)) fs.unlinkSync(entry.filePath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  }

  async function computeFileSha256(filePath: string): Promise<string> {
    const hash = crypto.createHash('sha256');
    await new Promise<void>((resolve, reject) => {
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', resolve);
      stream.on('error', reject);
    });
    return hash.digest('hex');
  }

  async function ensurePaperJarCached(build: PaperBuildSummary): Promise<string> {
    const safeName = path.basename(build.jarName).replace(/[^a-zA-Z0-9._-]/g, '');
    if (!safeName.endsWith('.jar')) {
      throw new Error('Некорректное имя файла Paper JAR.');
    }
    fs.mkdirSync(paperCacheDir, { recursive: true });
    const targetPath = path.join(paperCacheDir, safeName);

    if (fs.existsSync(targetPath)) {
      const stat = fs.statSync(targetPath);
      if (stat.size > 1_000_000 && (!build.sizeBytes || stat.size === build.sizeBytes)) {
        if (!build.sha256) return targetPath;
        const actual = await computeFileSha256(targetPath);
        if (actual.toLowerCase() === build.sha256.toLowerCase()) {
          return targetPath;
        }
      }
    }

    const existing = inflightPaperDownloads.get(safeName);
    if (existing) return existing;

    const promise = (async () => {
      const parsed = new URL(build.downloadUrl);
      if (parsed.protocol !== 'https:' || parsed.hostname !== 'fill-data.papermc.io') {
        throw new Error('Недопустимый источник загрузки PaperMC.');
      }
      const response = await fetch(build.downloadUrl, {
        headers: { 'User-Agent': 'KvantCoreBuilder/1.0.0 (kvantcore@example.local)' },
      });
      if (!response.ok || !response.body) {
        throw new Error(`Не удалось скачать Paper JAR (HTTP ${response.status}).`);
      }
      const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
      try {
        const nodeReadable = Readable.fromWeb(response.body as unknown as Parameters<typeof Readable.fromWeb>[0]);
        await pipeline(nodeReadable, fs.createWriteStream(tmpPath));
        if (build.sha256) {
          const actual = await computeFileSha256(tmpPath);
          if (actual.toLowerCase() !== build.sha256.toLowerCase()) {
            throw new Error('Проверка SHA-256 официального Paper JAR не пройдена.');
          }
        }
        fs.renameSync(tmpPath, targetPath);
        return targetPath;
      } catch (err) {
        try {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch {
          // ignore cleanup failure
        }
        throw err;
      } finally {
        inflightPaperDownloads.delete(safeName);
      }
    })();

    inflightPaperDownloads.set(safeName, promise);
    return promise;
  }

  app.post('/api/paper/prepare-full-bundle', async (req, res) => {
    pruneOldBundles();
    const opts = sanitizePaperOptions(req.body);
    try {
      const builds = await fetchPaperBuilds(opts.mcVersion);
      const selectedId = Number(req.body?.buildId);
      const build = builds.find((b) => b.id === selectedId) ?? builds.find((b) => b.channel === 'STABLE') ?? builds[0];
      if (!build) {
        res.status(404).json({ error: `Сборка Paper ${opts.mcVersion} не найдена.` });
        return;
      }

      const paperJarPath = await ensurePaperJarCached(build);
      const rootDir = `kvant-paper-${opts.mcVersion}`;
      const entries: ZipFileEntry[] = getPaperForkFiles(opts, engine.config, build).map((f) => ({
        path: `${rootDir}/${f.path}`,
        content: f.content,
      }));
      entries.push({
        path: `${rootDir}/${path.basename(build.jarName)}`,
        filePath: paperJarPath,
      });
      if (fs.existsSync(pluginJarPath)) {
        entries.push({
          path: `${rootDir}/plugins/kvant-optimizer-plugin-3.0.0.jar`,
          filePath: pluginJarPath,
        });
      }
      if (fs.existsSync(agentJarPath)) {
        entries.push({
          path: `${rootDir}/kvant-agent-1.0.0.jar`,
          filePath: agentJarPath,
        });
      }
      if (fs.existsSync(kvantJarPath)) {
        entries.push({
          path: `${rootDir}/kvantcore/kvantcore.jar`,
          filePath: kvantJarPath,
        });
      }

      const token = crypto.randomBytes(16).toString('hex');
      const filename = `kvant-paper-full-${opts.mcVersion}-b${build.id}.zip`;
      const bundlePath = path.join(paperCacheDir, `bundle-${token}.zip`);
      const sizeBytes = buildZipArchiveToFile(bundlePath, entries);

      fullBundles.set(token, {
        filePath: bundlePath,
        filename,
        sizeBytes,
        createdAt: Date.now(),
      });

      res.json({
        token,
        filename,
        sizeBytes,
        chunkSize: 8 * 1024 * 1024,
        paperJarName: build.jarName,
        paperJarSizeBytes: build.sizeBytes,
        paperSha256: build.sha256,
        includedFilesCount: entries.length,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Не удалось собрать полный архив сервера Paper.',
      });
    }
  });

  app.get('/api/paper/bundle/:token', (req, res) => {
    const token = req.params.token;
    if (!/^[a-f0-9]{32}$/.test(token)) {
      res.status(400).json({ error: 'Некорректный идентификатор архива.' });
      return;
    }
    const entry = fullBundles.get(token);
    if (!entry || !fs.existsSync(entry.filePath)) {
      res.status(404).json({ error: 'Архив не найден или срок его действия истёк.' });
      return;
    }

    const total = entry.sizeBytes;
    const rangeHeader = req.headers.range;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Disposition', `attachment; filename="${entry.filename}"`);
    res.setHeader('Cache-Control', 'no-store');

    if (rangeHeader) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const start = Number(match[1]);
      const end = match[2] ? Math.min(total - 1, Number(match[2])) : Math.min(total - 1, start + 8 * 1024 * 1024 - 1);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start >= total || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(entry.filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(total));
    fs.createReadStream(entry.filePath).pipe(res);
  });

  // Vite dev middleware or static production serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[KvantCore] Сервер панели управления запущен на http://localhost:${PORT}`);
  });

  const handleShutdown = () => {
    engine.dispose();
    httpServer.close(() => process.exit(0));
  };
  process.on('SIGINT', handleShutdown);
  process.on('SIGTERM', handleShutdown);
}

startServer().catch((err) => {
  console.error('[KvantCore] Критическая ошибка запуска:', err);
  process.exit(1);
});
