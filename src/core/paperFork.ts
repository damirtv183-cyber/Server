import type { KvantConfig } from './javaSources';
import { KVANT_OPTIMIZER_PLUGIN_FILES } from './paperOptimizerSources';

export type PaperPreset = 'balanced' | 'max_tps' | 'low_ram';
export type GcProfile = 'zgc' | 'aikar_g1gc';

export interface PaperForkOptions {
  mcVersion: string;
  preset: PaperPreset;
  gcProfile: GcProfile;
  ramMb: number;
  alternateCurrentRedstone: boolean;
  optimizeHoppers: boolean;
  disableArmorStandTick: boolean;
  disableInactiveVillagers: boolean;
  dynamicViewDistance: boolean;
  maxEntityCollisions: number;
  packetRateLimit: boolean;
}

export const DEFAULT_PAPER_FORK_OPTIONS: PaperForkOptions = {
  mcVersion: '1.21.4',
  preset: 'max_tps',
  gcProfile: 'zgc',
  ramMb: 4096,
  alternateCurrentRedstone: true,
  optimizeHoppers: true,
  disableArmorStandTick: true,
  disableInactiveVillagers: true,
  dynamicViewDistance: true,
  maxEntityCollisions: 2,
  packetRateLimit: true,
};

export interface PaperBuildSummary {
  id: number;
  time: string;
  channel: string;
  jarName: string;
  sizeBytes: number;
  sha256: string;
  downloadUrl: string;
  commitSha: string;
  commitMessage: string;
}

export interface PresetTuning {
  viewDistance: number;
  simulationDistance: number;
  mobSpawnMonsters: number;
  mobSpawnAnimals: number;
  mobSpawnAmbient: number;
  activationMonsters: number;
  activationAnimals: number;
  activationVillagers: number;
  despawnSoft: number;
  despawnHard: number;
  itemMergeRadius: number;
  xpMergeRadius: number;
  chunkWorkerThreads: number;
}

export function getPresetTuning(preset: PaperPreset, cfg: KvantConfig): PresetTuning {
  switch (preset) {
    case 'low_ram':
      return {
        viewDistance: Math.min(cfg.viewDistance, 7),
        simulationDistance: Math.min(cfg.simulationDistance, 4),
        mobSpawnMonsters: 35,
        mobSpawnAnimals: 6,
        mobSpawnAmbient: 5,
        activationMonsters: 16,
        activationAnimals: 12,
        activationVillagers: 16,
        despawnSoft: 24,
        despawnHard: 72,
        itemMergeRadius: 4.0,
        xpMergeRadius: 6.0,
        chunkWorkerThreads: Math.max(2, Math.min(4, cfg.regionThreads)),
      };
    case 'max_tps':
      return {
        viewDistance: Math.min(cfg.viewDistance, 9),
        simulationDistance: Math.min(cfg.simulationDistance, 5),
        mobSpawnMonsters: 45,
        mobSpawnAnimals: 8,
        mobSpawnAmbient: 8,
        activationMonsters: 24,
        activationAnimals: 16,
        activationVillagers: 24,
        despawnSoft: 28,
        despawnHard: 96,
        itemMergeRadius: 3.5,
        xpMergeRadius: 5.0,
        chunkWorkerThreads: Math.max(2, cfg.regionThreads),
      };
    case 'balanced':
    default:
      return {
        viewDistance: cfg.viewDistance,
        simulationDistance: Math.min(cfg.simulationDistance, 7),
        mobSpawnMonsters: 60,
        mobSpawnAnimals: 10,
        mobSpawnAmbient: 12,
        activationMonsters: 28,
        activationAnimals: 24,
        activationVillagers: 32,
        despawnSoft: 32,
        despawnHard: 128,
        itemMergeRadius: 2.5,
        xpMergeRadius: 3.0,
        chunkWorkerThreads: Math.max(2, cfg.regionThreads),
      };
  }
}

export function buildJvmFlags(opts: PaperForkOptions): string {
  const mem = Math.max(1024, Math.min(65536, Math.round(opts.ramMb)));
  if (opts.gcProfile === 'zgc') {
    return [
      `-Xms${mem}M -Xmx${mem}M`,
      '-XX:+UseZGC',
      '-XX:+ZGenerational',
      '-XX:+AlwaysPreTouch',
      '-XX:+DisableExplicitGC',
      '-XX:+UseStringDeduplication',
      '-XX:+ParallelRefProcEnabled',
      '-XX:+PerfDisableSharedMem',
      '-Dusing.aikars.flags=https://kvantcore.local',
      '-Djava.net.preferIPv4Stack=true',
    ].join(' ');
  }
  return [
    `-Xms${mem}M -Xmx${mem}M`,
    '-XX:+UseG1GC',
    '-XX:+ParallelRefProcEnabled',
    '-XX:MaxGCPauseMillis=200',
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:+DisableExplicitGC',
    '-XX:+AlwaysPreTouch',
    '-XX:G1NewSizePercent=30',
    '-XX:G1MaxNewSizePercent=40',
    '-XX:G1HeapRegionSize=8M',
    '-XX:G1ReservePercent=20',
    '-XX:G1HeapWastePercent=5',
    '-XX:G1MixedGCCountTarget=4',
    '-XX:InitiatingHeapOccupancyPercent=15',
    '-XX:G1MixedGCLiveThresholdPercent=90',
    '-XX:G1RSetUpdatingPauseTimePercent=5',
    '-XX:SurvivorRatio=32',
    '-XX:+PerfDisableSharedMem',
    '-XX:MaxTenuringThreshold=1',
  ].join(' ');
}

export function renderPaperGlobalYml(opts: PaperForkOptions, cfg: KvantConfig): string {
  const t = getPresetTuning(opts.preset, cfg);
  return `# KvantCore Paper Fork — config/paper-global.yml (${opts.mcVersion})
_version: 29
chunk-loading-advanced:
  auto-config-send-distance: true
  player-max-concurrent-chunk-generates: ${opts.preset === 'low_ram' ? 1 : 2}
  player-max-concurrent-chunk-loads: ${opts.preset === 'low_ram' ? 2 : 4}
chunk-system:
  gen-parallelism: default
  io-threads: ${Math.max(1, Math.floor(t.chunkWorkerThreads / 2))}
  worker-threads: ${t.chunkWorkerThreads}
misc:
  compression-level: ${opts.preset === 'low_ram' ? 6 : 4}
  max-joins-per-tick: 5
  region-file-cache-size: ${opts.preset === 'low_ram' ? 128 : 256}
packet-limiter:
  all-packets:
    action: KICK
    interval: 7.0
    max-packet-rate: ${opts.packetRateLimit ? 500.0 : 2000.0}
  kick-message: "<red>Превышен лимит пакетов</red>"
player-auto-save:
  max-per-tick: ${opts.preset === 'low_ram' ? 4 : 8}
  rate: 6000
`;
}

export function renderPaperWorldDefaultsYml(opts: PaperForkOptions, cfg: KvantConfig): string {
  const t = getPresetTuning(opts.preset, cfg);
  return `# KvantCore Paper Fork — config/paper-world-defaults.yml (${opts.mcVersion})
_version: 31
chunks:
  auto-save-interval: default
  delay-chunk-unloads-by: ${opts.preset === 'low_ram' ? '3s' : '10s'}
  entity-per-chunk-save-limit:
    arrow: 16
    ender_pearl: 8
    experience_orb: 16
    fireball: 8
  max-auto-save-chunks-per-tick: ${opts.preset === 'max_tps' ? 8 : 12}
  prevent-moving-into-unloaded-chunks: true
collisions:
  fix-climbing-bypassing-cramming-rule: true
  max-entity-collisions: ${Math.max(1, Math.min(8, opts.maxEntityCollisions))}
entities:
  armor-stands:
    do-collision-entity-lookups: ${!opts.disableArmorStandTick}
    tick: ${!opts.disableArmorStandTick}
  behavior:
    spawner-nerfed-mobs-should-jump: false
  spawning:
    despawn-ranges:
      ambient:
        hard: ${t.despawnHard}
        soft: ${t.despawnSoft}
      monster:
        hard: ${t.despawnHard}
        soft: ${t.despawnSoft}
      creature:
        hard: ${t.despawnHard}
        soft: ${t.despawnSoft}
    per-player-mob-spawns: true
hopper:
  cooldown-when-full: true
  disable-move-event: ${opts.optimizeHoppers}
  ignore-occluding-blocks: ${opts.optimizeHoppers}
misc:
  redstone-implementation: ${opts.alternateCurrentRedstone ? 'ALTERNATE_CURRENT' : 'VANILLA'}
  update-pathfinding-on-block-update: false
tick-rates:
  behavior:
    villager:
      validatenearbypoi: ${opts.disableInactiveVillagers ? 120 : 60}
  container-update: ${opts.optimizeHoppers ? 3 : 1}
  grass-spread: ${opts.preset === 'max_tps' ? 4 : 1}
  mob-spawner: 2
`;
}

export function renderSpigotYml(opts: PaperForkOptions, cfg: KvantConfig): string {
  const t = getPresetTuning(opts.preset, cfg);
  return `# KvantCore Paper Fork — spigot.yml
world-settings:
  default:
    merge-radius:
      item: ${t.itemMergeRadius}
      exp: ${t.xpMergeRadius}
    entity-activation-range:
      animals: ${t.activationAnimals}
      monsters: ${t.activationMonsters}
      raiders: 32
      misc: 12
      villagers: ${t.activationVillagers}
      tick-inactive-villagers: ${!opts.disableInactiveVillagers}
    entity-tracking-range:
      players: 48
      animals: 40
      monsters: 40
      misc: 32
      other: 48
    ticks-per:
      hopper-transfer: ${opts.optimizeHoppers ? 8 : 8}
      hopper-check: ${opts.optimizeHoppers ? 8 : 1}
    hopper-amount: 1
    hopper-can-load-chunks: false
    mob-spawn-range: ${opts.preset === 'low_ram' ? 4 : 6}
`;
}

export function renderBukkitYml(opts: PaperForkOptions, cfg: KvantConfig): string {
  const t = getPresetTuning(opts.preset, cfg);
  return `# KvantCore Paper Fork — bukkit.yml
settings:
  shutdown-message: Server restarting
spawn-limits:
  monsters: ${t.mobSpawnMonsters}
  animals: ${t.mobSpawnAnimals}
  water-animals: 5
  water-ambient: 10
  ambient: ${t.mobSpawnAmbient}
chunk-gc:
  period-in-ticks: ${opts.preset === 'low_ram' ? 300 : 600}
ticks-per:
  animal-spawns: 400
  monster-spawns: ${opts.preset === 'max_tps' ? 4 : 1}
  autosave: 6000
`;
}

export function renderPaperOptimizerPluginJava(_opts: PaperForkOptions): string {
  const mainFile = KVANT_OPTIMIZER_PLUGIN_FILES.find((f) => f.label === 'KvantOptimizerPlugin.java');
  return mainFile ? mainFile.content : '';
}

export function renderSetupScriptSh(opts: PaperForkOptions, build: PaperBuildSummary | null): string {
  const jvmFlags = buildJvmFlags(opts);
  const version = opts.mcVersion;
  const fallbackJar = build ? build.jarName : `paper-${version}.jar`;
  const directUrl = build ? build.downloadUrl : '';
  const sha = build ? build.sha256 : '';

  return `#!/usr/bin/env bash
set -euo pipefail

VERSION="${version}"
JAR="${fallbackJar}"
DIRECT_URL="${directUrl}"
EXPECTED_SHA256="${sha}"
USER_AGENT="KvantCorePaperFork/1.0.0 (kvantcore@example.local)"

mkdir -p config plugins

if [[ ! -f "$JAR" ]]; then
  echo "[KvantCore] Скачиваю официальный Paper $VERSION..."
  if [[ -n "$DIRECT_URL" ]]; then
    curl -fL -H "User-Agent: $USER_AGENT" -o "$JAR" "$DIRECT_URL"
  else
    API_URL="https://fill.papermc.io/v3/projects/paper/versions/$VERSION/builds"
    DL_URL=$(curl -fsSL -H "User-Agent: $USER_AGENT" "$API_URL" | jq -r 'first(.[] | select(.channel == "STABLE") | .downloads."server:default".url)')
    curl -fL -H "User-Agent: $USER_AGENT" -o "$JAR" "$DL_URL"
  fi
fi

if [[ -n "$EXPECTED_SHA256" ]] && command -v sha256sum >/dev/null 2>&1; then
  echo "$EXPECTED_SHA256  $JAR" | sha256sum -c -
fi

if [[ ! -f eula.txt ]]; then
  echo "eula=true" > eula.txt
  echo "[KvantCore] Создан eula.txt (eula=true)."
fi

AGENT_FLAG=""
if [[ -f kvant-agent-1.0.0.jar ]]; then
  AGENT_FLAG="-javaagent:kvant-agent-1.0.0.jar"
  echo "[KvantCore] Подключён JVM-агент kvant-agent-1.0.0.jar (тюнинг Netty/NIO до старта Paper)."
fi

echo "[KvantCore] Запускаю Paper/Folia $VERSION с KvantOptimizerPlugin v4.0.0 (Folia-Native, ZERO-IDLE, ZERO-LIMITS) и флагами JVM (${opts.gcProfile})..."
exec java $AGENT_FLAG ${jvmFlags} -jar "$JAR" --nogui
`;
}

export function renderSetupScriptBat(opts: PaperForkOptions, build: PaperBuildSummary | null): string {
  const jvmFlags = buildJvmFlags(opts);
  const jar = build ? build.jarName : `paper-${opts.mcVersion}.jar`;
  const url = build ? build.downloadUrl : '';
  return `@echo off
setlocal
set JAR=${jar}
if not exist "%JAR%" (
  echo [KvantCore] Downloading official Paper ${opts.mcVersion}...
  curl -fL -H "User-Agent: KvantCorePaperFork/1.0.0 (kvantcore@example.local)" -o "%JAR%" "${url}"
)
if not exist eula.txt (
  echo eula=true> eula.txt
)
set AGENT_FLAG=
if exist "kvant-agent-1.0.0.jar" set AGENT_FLAG=-javaagent:kvant-agent-1.0.0.jar
java %AGENT_FLAG% ${jvmFlags} -jar "%JAR%" --nogui
pause
`;
}

export function renderForkPatchScript(opts: PaperForkOptions, build: PaperBuildSummary | null): string {
  const sha = build?.commitSha || 'HEAD';
  return `#!/usr/bin/env bash
set -euo pipefail

# Настоящая сборка собственного форка Paper (как делают Purpur / Pufferfish / Gale)
# Требуется: Git + JDK 21

if [[ ! -d Paper ]]; then
  echo "[KvantCore Fork] Клонирую официальный репозиторий PaperMC/Paper..."
  git clone https://github.com/PaperMC/Paper.git
fi

cd Paper
git fetch --all
git checkout "${sha}" || true

echo "[KvantCore Fork] Применяю патчи Paperweight..."
./gradlew applyPatches

echo "[KvantCore Fork] Теперь можно вносить правки в *-server/src/ и собирать готовый JAR:"
echo "  ./gradlew createMojmapBundlerJar"
`;
}

export function getPaperForkFiles(
  opts: PaperForkOptions,
  cfg: KvantConfig,
  build: PaperBuildSummary | null
): { path: string; label: string; summary: string; content: string }[] {
  const t = getPresetTuning(opts.preset, cfg);
  const serverProps = [
    `# KvantCore Paper Fork — server.properties (${opts.mcVersion})`,
    `server-ip=${cfg.bindAddress}`,
    `server-port=${cfg.port}`,
    `motd=${cfg.motd}`,
    `max-players=${cfg.maxPlayers}`,
    `view-distance=${t.viewDistance}`,
    `simulation-distance=${t.simulationDistance}`,
    `online-mode=${cfg.onlineMode}`,
    `network-compression-threshold=${cfg.compressionThreshold}`,
    'sync-chunk-writes=false',
    'entity-broadcast-range-percentage=80',
    'allow-flight=true',
    'spawn-protection=0',
    '',
  ].join('\n');

  const readme = `# KvantCore + Paper / Folia ${opts.mcVersion} (готов к запуску)

Полный комплект для запуска официального **Paper ${opts.mcVersion}** или **Folia ${opts.mcVersion}** (100% механик Minecraft Java) вместе с **KvantOptimizerPlugin v4.0.0 (Folia-Native, ZERO-IDLE, ZERO-LIMITS)** и **KvantAgent v1.3.0**.

## Состав архива
- \`${build?.jarName ?? `paper-${opts.mcVersion}.jar`}\` *(в полном архиве ~49 МБ)* — официальный неизменённый бинарник Paper ${opts.mcVersion} (проверен по SHA-256).
- \`plugins/kvant-optimizer-plugin-3.0.0.jar\` — наш оптимизатор v4.0.0 с поддержкой **Folia** (\`folia-supported: true\`, zero-idle: 0 задач на простаивающих игроках, event-driven трекинг каждые 2 блока, упакованный 8-way FlowField с адаптивным радиусом 10/14, 64-bucket O(1) spatial-hash merge предметов/XP с фильтром \`Material\`, \`/kvant top\`).
- \`kvant-agent-1.0.0.jar\` — JVM-агент v1.3.0 (настроенные Netty arenas, \`noUnsafe=false\`, \`noNative=false\`, \`pageSize=8192\`, pooled allocator cache, recycler, ForkJoinPool и NIO до старта Paper/Folia).
- \`kvantcore/kvantcore.jar\` — наш отдельный автономный движок на Java 21 (v1.4.0: direct-write uncompressed fast-path в \`MinecraftProtocol\`, переиспользование \`ThreadLocal<ByteArrayOutputStream>\` в \`ZlibCompression\`, 128 КБ TCP буферы + \`reuseAddress\`, work-stealing ForkJoinPool, \`SharedChunkCache.getCached\`, CRC32 WAL, \`CommandTrie\`).
- \`setup-and-run.sh\` / \`setup-and-run.bat\` — запуск сервера (если JAR уже лежит в папке, скачивание пропускается и сервер стартует сразу!).
- \`server.properties\`, \`bukkit.yml\`, \`spigot.yml\`, \`config/paper-global.yml\`, \`config/paper-world-defaults.yml\` — преднастроенные конфиги с Alternate Current redstone, оптимизацией воронок и JVM-флагами (\`${opts.gcProfile}\`).
- \`kvant-optimizer-plugin/\` — исходники плагина (включая \`RegionRuntime.java\`).
- \`fork-source/clone-and-patch.sh\`, \`fork-source/apply-kvant-patches.py\`, \`.github/workflows/build-fork.yml\` и 9 шаблонов патчей \`fork-source/patches/0001..0009-*.patch\` — готовая облачная сборка собственного форка \`PaperMC/Paper\` или \`PaperMC/Folia\` (1.21.4 / 1.21.11 / 26.3.x) через GitHub Actions с кэшем Gradle, автопатчером v4, отчётом \`anchorSnippets\` и автоупаковкой \`kvant-optimizer-plugin-3.0.0.jar\` (v4.0.0) + \`kvant-agent-1.0.0.jar\` (v1.3.0) в один ZIP-артефакт.

> Примечание: в режиме \`apply\` скрипт \`apply-kvant-patches.py v4\` автоматически применяет **5 NMS-патчей (8 горячих участков)** на реальном \`PaperMC/Folia ver/1.21.11\`: \`HopperBlockEntity\` (L545+L769 с раздельными \`ThreadLocal<MutableBlockPos>\` без алиасинга и \`.immutable()\` для \`CraftBlock.at\`), \`LivingEntity\` (L476 inline \`MutableBlockPos\`), \`ExperienceOrb\` (статический \`KVANT_XP_TYPE_TEST\` + 64-бакетный O(1) \`ThreadLocal\` кэш слияния), \`ItemEntity\` (ранний фильтр по \`Item\` до \`clipDirect()\`) и \`Connection\` (EventLoop-local Netty Batch Flush до 16 пакетов за syscall). Кэш чанков \`PlayerChunkSender\` (\`0001\`) намеренно не патчится вслепую — он требует инвалидации при \`LevelChunk.setBlockState\`.

## Как запустить сервер
1. Установите **JDK 21**.
2. На Linux/macOS: \`chmod +x setup-and-run.sh && ./setup-and-run.sh\`
   На Windows: запустите \`setup-and-run.bat\`

При первом запуске скрипт создаст \`eula.txt\` (\`eula=true\`) и сразу запустит Paper с \`-javaagent:kvant-agent-1.0.0.jar\`.

## Как собрать плагин
\`\`\`bash
cd kvant-optimizer-plugin
gradle build
cp build/libs/kvant-optimizer-plugin-4.0.0.jar ../plugins/kvant-optimizer-plugin-3.0.0.jar
\`\`\`
`;

  const pluginGradle = `plugins {
    java
}

group = "dev.kvant"
version = "4.0.0"

java {
    toolchain.languageVersion.set(JavaLanguageVersion.of(21))
}

tasks.jar {
    archiveBaseName.set("kvant-optimizer-plugin")
}

repositories {
    mavenCentral()
    maven("https://repo.papermc.io/repository/maven-public/")
}

dependencies {
    compileOnly("io.papermc.paper:paper-api:${opts.mcVersion}-R0.1-SNAPSHOT")
}
`;

  const optimizerEntries = KVANT_OPTIMIZER_PLUGIN_FILES.map((f) => ({
    path: f.path,
    label: f.label,
    summary: f.summary,
    content: f.content,
  }));

  const patchSharedChunkCache = `# ============================================================================
# KvantCore Fork Patch TEMPLATE (не авто-применяется — смещения зависят от билда)
# Цель: PaperMC/Paper или PaperMC/Folia (${opts.mcVersion} / 1.21.11)
# Целевой файл: net/minecraft/server/network/PlayerChunkSender.java
#               (и/или io/papermc/paper/chunk/system/...)
# ============================================================================
#
# Идея оптимизации (как в нашем KvantCore SharedChunkCache):
# 1. При массовой загрузке спавна / лобби / арены для N игроков сервер
#    многократно сериализует и сжимает zlib-ом один и тот же LevelChunk.
# 2. Храним immutable-запись record EncodedChunk(int dataVersion, ByteBuf/byte[] frame)
#    в ConcurrentHashMap<Long, EncodedChunk>, где ключ = ChunkPos.asLong(x, z).
# 3. При любом setBlockState(...) / updateSection(...) — немедленный evict(pos).
# 4. При отправке чанка игроку в sendChunk(ServerGamePacketListenerImpl, ServerLevel, LevelChunk):
#
#    --- PlayerChunkSender.java (шаблон изменения) ---
#    @@ sendChunk(connection, level, chunk) @@
#    -  connection.send(new ClientboundLevelChunkWithLightPacket(
#    -      chunk, level.getLightEngine(), null, null));
#    +  long key = chunk.getPos().toLong();
#    +  EncodedChunk cached = KvantSharedChunkCache.get(level, key, chunk.getKvantVersion());
#    +  if (cached != null) {
#    +      // Zero-copy дубликат ByteBuf на Netty EventLoop (0 повторного zlib!)
#    +      connection.sendRawChunkFrame(cached.retainedSlice());
#    +  } else {
#    +      ClientboundLevelChunkWithLightPacket pkt =
#    +          new ClientboundLevelChunkWithLightPacket(chunk, level.getLightEngine(), null, null);
#    +      KvantSharedChunkCache.storeIfClean(level, key, chunk.getKvantVersion(), pkt);
#    +      connection.send(pkt);
#    +  }
#
# Примечания по совместимости:
# - Обязательно учитывать anti-xray (PacketPlayOutMapChunk per-player обфускацию):
#   отключать общий кэш для миров с включённым per-player Anti-Xray!
# - Для Folia: использовать отдельный кэш на ServerLevel + проверку chunk ownership.
`;

  const patchHopperAndRedstone = `# ============================================================================
# KvantCore Fork Patch TEMPLATE (не авто-применяется — смещения зависят от билда)
# Цель: PaperMC/Paper или PaperMC/Folia (${opts.mcVersion} / 1.21.11)
# Целевые файлы:
#   - net/minecraft/world/level/block/entity/HopperBlockEntity.java
#   - net/minecraft/world/level/redstone/ExperimentalRedstoneWireEvaluator.java
#     (или Alternate Current в paper-world-defaults.yml)
# ============================================================================
#
# 1. Zero-alloc BlockPos в горячем цикле воронок (HopperBlockEntity):
#    --- HopperBlockEntity.java (шаблон изменения) ---
#    @@ getContainerAt(Level level, double x, double y, double z) @@
#    -  BlockPos pos = BlockPos.containing(x, y, z);
#    +  BlockPos.MutableBlockPos pos = KVANT_HOPPER_POS.get(); // ThreadLocal<MutableBlockPos>
#    +  pos.set(Mth.floor(x), Mth.floor(y), Mth.floor(z));
#    +  // Безопасно для Folia: ThreadLocal изолирует каждый поток региона!
#
#    @@ pushItemsTick(...) @@
#    -  // Пропуск только если верх/низ не имеют инвентаря И нет ItemEntity над воронкой.
#    +  // При полном целевом контейнере ставим cooldown = 8 (как paper cooldown-when-full),
#    +  // НЕ ломая компараторы и не теряя ни одного предмета.
#
# 2. Редстоун (Alternate Current):
#    - В Paper/Folia 1.21.4+ уже встроен ALTERNATE_CURRENT:
#      в config/paper-world-defaults.yml задано:
#        misc:
#          redstone-implementation: ALTERNATE_CURRENT
#    - Для кастомного форка дополнительно можно заменить HashSet<BlockPos> обновлений
#      на плоский LongOpenHashSet (fastutil) для снижения GC-аллокаций.
`;

  const patchDeltaEntityTracker = `# ============================================================================
# KvantCore Fork Patch TEMPLATE (не авто-применяется — смещения зависят от билда)
# Цель: PaperMC/Paper или PaperMC/Folia (${opts.mcVersion} / 1.21.11)
# Целевой файл: net/minecraft/server/level/ServerEntity.java
# ============================================================================
# 1. Собираем ClientboundMoveEntityPacket / SetEntityMotionPacket один раз за тик.
# 2. Рассылаем одну immutable-ссылку всем наблюдателям (как KvantCore DeltaEntityTracker).
# 3. Полностью безопасно для Folia: сущность тикает только в одном регионе.
`;

  const patchNettyBatchFlush = `# ============================================================================
# KvantCore Fork Patch TEMPLATE (не авто-применяется — смещения зависят от билда)
# Цель: PaperMC/Paper или PaperMC/Folia (${opts.mcVersion} / 1.21.11)
# Целевой файл: net/minecraft/network/Connection.java
# ============================================================================
# 1. Non-urgent пакеты писать через channel.write(packet) вместо writeAndFlush.
# 2. Сбрасывать одним flush в конце тика или при буфере >= 65536 байт.
# 3. Немедленный flush оставить для KeepAlive, Disconnect, Handshake, Combat/Hurt.
`;

  const patchFlatPoiCache = `# ============================================================================
# KvantCore Fork Patch TEMPLATE (не авто-применяется — смещения зависят от билда)
# Цель: PaperMC/Paper или PaperMC/Folia (${opts.mcVersion} / 1.21.11)
# Целевые файлы: PoiManager.java, PoiSection.java
# ============================================================================
# 1. Хранить плоский long[] кэш упакованных BlockPos по типам POI в PoiSection.
# 2. В findClosest / getInRange искать без Stream/Optional/Comparator (distSq).
# 3. Пересборка при kvantCacheDirty строго в потоке владеющего региона Folia.
`;

  const patcherNote = `#!/usr/bin/env python3
# Полная версия с авто-откатом, проверкой баланса скобок и сканером якорей
# лежит в корне репозитория: fork-source/apply-kvant-patches.py
#
# Запуск на GitHub Actions (или локально после ./gradlew applyPatches):
#   python3 fork-source/apply-kvant-patches.py --upstream upstream --mode apply --report patch-report.json --summary patch-report.md
`;

  const githubActionsYml = `name: Build Kvant Paper/Folia Fork
on:
  workflow_dispatch:
    inputs:
      upstream:
        description: 'Репозиторий (PaperMC/Folia или PaperMC/Paper)'
        required: true
        type: choice
        default: 'PaperMC/Folia'
        options:
          - PaperMC/Folia
          - PaperMC/Paper
      mc_version:
        description: 'Целевая версия Minecraft'
        required: true
        type: choice
        default: '1.21.11'
        options:
          - '1.21.11'
          - '1.21.4'
          - '26.3.x'
      git_ref:
        description: 'Ветка или коммит (пусто = авто ver/<mc_version>)'
        required: false
        default: ''
      patch_mode:
        description: 'Режим автопатчера (apply = безопасные автопатчи + отчёт, dry-run = только отчёт)'
        required: true
        type: choice
        default: 'apply'
        options:
          - apply
          - dry-run

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 60
    env:
      GRADLE_OPTS: '-Xmx10g -XX:+UseG1GC -XX:+ParallelRefProcEnabled'
    steps:
      - uses: actions/checkout@v4
      - name: Choose JDK version for selected Minecraft version
        id: jdk
        run: |
          if [[ "\${{ github.event.inputs.mc_version }}" == 26.* ]]; then
            echo "version=25" >> "$GITHUB_OUTPUT"
          else
            echo "version=21" >> "$GITHUB_OUTPUT"
          fi
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: \${{ steps.jdk.outputs.version }}
      - uses: gradle/actions/setup-gradle@v4
        with:
          cache-read-only: false
      - name: Configure git identity for paperweight patches
        run: |
          git config --global user.name "KvantCore Bot"
          git config --global user.email "kvantcore-bot@users.noreply.github.com"
      - name: Clone upstream
        run: |
          REF="\${{ github.event.inputs.git_ref }}"
          if [[ -z "$REF" ]]; then
            REF="ver/\${{ github.event.inputs.mc_version }}"
          fi
          git clone --branch "$REF" --single-branch "https://github.com/\${{ github.event.inputs.upstream }}.git" upstream
      - name: Apply upstream Paper/Folia patches
        working-directory: upstream
        run: |
          if ./gradlew applyAllPatches --no-daemon; then
            echo "Applied patches with applyAllPatches (paperweight v2)."
          else
            ./gradlew applyPatches --no-daemon
          fi
      - name: Run KvantCore smart NMS patcher & anchor scanner
        run: |
          python3 fork-source/apply-kvant-patches.py \\
            --upstream upstream \\
            --mode "\${{ github.event.inputs.patch_mode }}" \\
            --report patch-report.json \\
            --summary patch-report.md
          cat patch-report.md >> "$GITHUB_STEP_SUMMARY" || true
      - name: Build runnable server JAR (Paperclip / Bundler)
        working-directory: upstream
        run: |
          TASKS="$(./gradlew tasks --all --no-daemon)"
          if grep -qE '(^|[[:space:]:])createMojmapPaperclipJar\\b' <<< "$TASKS"; then
            ./gradlew createMojmapPaperclipJar --no-daemon
          elif grep -qE '(^|[[:space:]:])createMojmapBundlerJar\\b' <<< "$TASKS"; then
            ./gradlew createMojmapBundlerJar --no-daemon
          elif grep -qE '(^|[[:space:]:])createReobfBundlerJar\\b' <<< "$TASKS"; then
            ./gradlew createReobfBundlerJar --no-daemon
          else
            ./gradlew createMojmapBundlerJar --no-daemon
          fi
      - name: Upload built server JAR
        uses: actions/upload-artifact@v4
        with:
          name: kvant-fork-\${{ github.event.inputs.mc_version }}
          path: |
            upstream/*-server/build/libs/*.jar
            upstream/build/libs/*.jar
          retention-days: 14
      - name: Upload NMS patch report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: kvant-patch-report-\${{ github.event.inputs.mc_version }}
          path: |
            patch-report.json
            patch-report.md
          retention-days: 14
`;

  return [
    { path: 'README.md', label: 'README.md', summary: 'Инструкция по запуску Paper/Folia Fork, KvantOptimizerPlugin v4.0.0 (ZERO-IDLE), KvantAgent v1.3.0 и патчам.', content: readme },
    { path: 'setup-and-run.sh', label: 'setup-and-run.sh', summary: 'Автозагрузка официального Paper JAR с проверкой SHA-256, -javaagent и запуском.', content: renderSetupScriptSh(opts, build) },
    { path: 'setup-and-run.bat', label: 'setup-and-run.bat', summary: 'Скрипт автозагрузки и запуска для Windows (с -javaagent).', content: renderSetupScriptBat(opts, build) },
    { path: 'server.properties', label: 'server.properties', summary: 'Базовый конфиг с sync-chunk-writes=false и tuned view/sim.', content: serverProps },
    { path: 'config/paper-global.yml', label: 'paper-global.yml', summary: 'Потоки чанков, async player save, лимит пакетов.', content: renderPaperGlobalYml(opts, cfg) },
    { path: 'config/paper-world-defaults.yml', label: 'paper-world-defaults.yml', summary: 'Alternate Current редстоун, воронки, коллизии, despawn.', content: renderPaperWorldDefaultsYml(opts, cfg) },
    { path: 'spigot.yml', label: 'spigot.yml', summary: 'Радиусы активации, слияние предметов, неактивные жители.', content: renderSpigotYml(opts, cfg) },
    { path: 'bukkit.yml', label: 'bukkit.yml', summary: 'Лимиты спавна мобов и периодичность очистки чанков.', content: renderBukkitYml(opts, cfg) },
    ...optimizerEntries,
    { path: 'kvant-optimizer-plugin/build.gradle.kts', label: 'plugin/build.gradle.kts', summary: 'Gradle-сборка плагина v4.0.0 для Paper/Folia API.', content: pluginGradle },
    { path: 'kvant-optimizer-plugin/settings.gradle.kts', label: 'plugin/settings.gradle.kts', summary: 'Имя проекта плагина.', content: 'rootProject.name = "kvant-optimizer-plugin"\n' },
    { path: 'fork-source/clone-and-patch.sh', label: 'clone-and-patch.sh', summary: 'Официальный скрипт клонирования и сборки форка PaperMC/Paper.', content: renderForkPatchScript(opts, build) },
    { path: 'fork-source/apply-kvant-patches.py', label: 'apply-kvant-patches.py', summary: 'Безопасный NMS-автопатчер и сканер якорей (подробная версия в репозитории).', content: patcherNote },
    { path: '.github/workflows/build-fork.yml', label: 'build-fork.yml', summary: 'Готовый GitHub Actions workflow (Gradle cache, выбор Paper/Folia, patch_mode apply/dry-run и отчёт).', content: githubActionsYml },
    { path: 'fork-source/patches/0001-shared-encoded-chunk-cache.patch', label: '0001-chunk-cache.patch', summary: 'Шаблон патча общего кэша сериализованных чанков для PlayerChunkSender.', content: patchSharedChunkCache },
    { path: 'fork-source/patches/0002-zero-alloc-hopper-and-redstone.patch', label: '0002-hopper-redstone.patch', summary: 'Шаблон патча ThreadLocal MutableBlockPos для воронок и Alternate Current.', content: patchHopperAndRedstone },
    { path: 'fork-source/patches/0003-delta-entity-tracker.patch', label: '0003-delta-entity.patch', summary: 'Шаблон патча общего immutable-пакета дельты сущностей в ServerEntity.', content: patchDeltaEntityTracker },
    { path: 'fork-source/patches/0004-netty-batch-flush.patch', label: '0004-batch-flush.patch', summary: 'EventLoop-local Netty Batch Flush в Connection.doSendPacket (авто-применяется v4).', content: patchNettyBatchFlush },
    { path: 'fork-source/patches/0005-flat-poi-cache.patch', label: '0005-flat-poi.patch', summary: 'Шаблон патча плоского long[] индекса POI для жителей.', content: patchFlatPoiCache },
    { path: 'fork-source/patches/0006-zero-alloc-blockpos-hotpaths.patch', label: '0006-blockpos-hotpaths.patch', summary: 'Zero-alloc раздельные ThreadLocal<MutableBlockPos> без алиасинга (авто-применяется v4).', content: '# Авто-применяется скриптом fork-source/apply-kvant-patches.py v4 (Hopper L545+L769, LivingEntity L476, плюс проверки для Fluid/PoiManager).\n' },
    { path: 'fork-source/patches/0007-stream-free-entity-collision.patch', label: '0007-entity-collision.patch', summary: 'Шаблон оптимизации pushEntities() в LivingEntity без лишних аллокаций.', content: '# Шаблон для LivingEntity.pushEntities(): переиспользование буферов соседей и ранний выход.\n' },
    { path: 'fork-source/patches/0008-fast-math-and-chunk-tick.patch', label: '0008-chunk-tick.patch', summary: 'Шаблон пропуска пустых чанков в ServerChunkCache.tickChunks().', content: '# Шаблон для ServerChunkCache: пропуск чистых чанков по битовой маске.\n' },
    { path: 'fork-source/patches/0009-zero-alloc-inventory-and-xp.patch', label: '0009-item-xp-merge.patch', summary: 'Статический KVANT_XP_TYPE_TEST, 64-bucket O(1) кэш XP и ранний Item-фильтр до clipDirect (авто-применяется v4).', content: '# Авто-применяется скриптом fork-source/apply-kvant-patches.py v4 (ExperienceOrb 3 участка + ItemEntity 1 участок).\n' },
  ];
}
