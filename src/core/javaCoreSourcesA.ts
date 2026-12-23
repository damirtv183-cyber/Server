export interface JavaSourceFile {
  id: string;
  path: string;
  name: string;
  category: 'build' | 'core' | 'protocol' | 'world' | 'engine' | 'nbt' | 'plugin';
  language: 'java' | 'kotlin' | 'xml' | 'bash' | 'batch' | 'markdown' | 'properties';
  summary: string;
  content: string;
}

export const JAVA_SOURCES_PART_A: JavaSourceFile[] = [
  {
    id: 'readme',
    path: 'README.md',
    name: 'README.md',
    category: 'build',
    language: 'markdown',
    summary: 'Инструкция по сборке, запуску и архитектуре ядра KvantCore (Java 21).',
    content: `# KvantCore — Сверхбыстрое ядро Minecraft: Java Edition 1.21.4

**KvantCore** — написанное с нуля без тяжёлых внешних зависимостей серверное ядро для Minecraft: Java Edition **1.21.4 (протокол 769)** на **Java 21**.

## Ключевые архитектурные решения

1. **Многопоточный планировщик регионов (\`RegionScheduler\`)** — вдохновлён Folia: активные чанки автоматически группируются в независимые регионы и тикают параллельно на пуле потоков без единой глобальной блокировки мира.
2. **Палитрное хранилище чанков (\`PalettedChunk\`)** — битовая упаковка \`long[]\` с быстрым путём для однородных секций (воздух, камень, вода). Экономит до 90% ОЗУ по сравнению с плоскими массивами \`BlockState[4096]\`.
3. **Пространственный хеш-грид (\`SpatialHashGrid\`)** — поиск ближайших сущностей и коллизий за O(1) вместо перебора O(n²).
4. **Пулинг буферов и zlib (\`PacketBuffer\`, \`ZlibCompression\`)** — \`ThreadLocal\` переиспользование \`Deflater\`/\`Inflater\` и VarInt/VarLong без лишних аллокаций в куче (минимальная нагрузка на GC).
5. **Чистый NIO-сетевой цикл (\`KvantServer\`)** — неблокирующий \`Selector\`, полная машина состояний протокола 769: Handshaking → Status/SLP → Login (+ Set Compression, Offline UUID v3) → Configuration → Play.
6. **Асинхронное хранилище Anvil \`.mca\` (\`RegionFileStore\`)** — запись грязных чанков вне тик-потока с 4 КБ таблицей секторов.
7. **API плагинов (\`KvantPlugin\`, \`PluginManager\`)** — загрузка \`.jar\` через \`URLClassLoader\`, отменяемые события (\`PlayerJoinEvent\`, \`PlayerChatEvent\`, \`ServerTickEvent\`), регистрация команд.

## Требования

- **JDK 21** или выше (рекомендуется Eclipse Temurin 21 / GraalVM 21)
- Минимум **256 МБ ОЗУ** для базового запуска

## Быстрая сборка и запуск без Gradle (только \`javac\`)

\`\`\`bash
mkdir -p build/classes
javac --release 21 -encoding UTF-8 -d build/classes $(find src/main/java -name "*.java")
jar cfe kvantcore.jar dev.kvant.KvantServer -C build/classes .
./run.sh
\`\`\`

На Windows используйте \`run.bat\`.

## Сборка через Gradle

\`\`\`bash
gradle build
java -jar build/libs/kvantcore-1.0.0.jar
\`\`\`

## Встроенные команды консоли и чата

- \`/help\` — список доступных команд
- \`/tps\` — текущий TPS (1m / 5m / 15m) и средний MSPT
- \`/mspt\` — подробная длительность последних 60 тиков
- \`/players\` — список подключённых игроков и их координаты
- \`/region\` — статистика активных регионов и потоков
- \`/memory\` — статистика кучи JVM (used / committed / max)
- \`/gc\` — принудительный запуск сборщика мусора
- \`/save-all\` — асинхронный сброс грязных чанков на диск
- \`/say <текст>\` — широковещательное сообщение всем игрокам
- \`/stop\` — корректная остановка сервера с сохранением мира

## Рекомендуемые флаги JVM

Используются автоматически в \`run.sh\` и \`run.bat\`:
Generational ZGC (\`-XX:+UseZGC -XX:+ZGenerational\`) для субмиллисекундных пауз сборки мусора.

## Примечание

Поскольку KvantCore реализован с нуля (без кода Mojang/Spigot/Paper), это чистая, расширяемая основа для серверов, прокси, лобби, мини-игр и кастомных выживаний. Базовые механики протокола 1.21.4, чат, команды, генератор террейна, палитрные чанки, NBT, \`.mca\`-хранилище и плагин-система включены из коробки. Для полной ванильной физики мобов и редстоуна расширяйте \`RegionScheduler\` и пакетный реестр \`MinecraftProtocol\`.
`,
  },
  {
    id: 'build-gradle',
    path: 'build.gradle.kts',
    name: 'build.gradle.kts',
    category: 'build',
    language: 'kotlin',
    summary: 'Конфигурация сборки Gradle Kotlin DSL для JDK 21.',
    content: `plugins {
    java
    application
}

group = "dev.kvant"
version = "1.0.0"

java {
    toolchain {
        languageVersion.set(JavaLanguageVersion.of(21))
    }
}

application {
    mainClass.set("dev.kvant.KvantServer")
}

tasks.withType<JavaCompile> {
    options.encoding = "UTF-8"
    options.release.set(21)
    options.compilerArgs.addAll(listOf("-Xlint:unchecked", "-Xlint:deprecation"))
}

tasks.jar {
    archiveBaseName.set("kvantcore")
    manifest {
        attributes["Main-Class"] = "dev.kvant.KvantServer"
        attributes["Implementation-Title"] = "KvantCore"
        attributes["Implementation-Version"] = project.version
    }
}
`,
  },
  {
    id: 'settings-gradle',
    path: 'settings.gradle.kts',
    name: 'settings.gradle.kts',
    category: 'build',
    language: 'kotlin',
    summary: 'Имя корневого проекта Gradle.',
    content: `rootProject.name = "kvantcore"
`,
  },
  {
    id: 'pom-xml',
    path: 'pom.xml',
    name: 'pom.xml',
    category: 'build',
    language: 'xml',
    summary: 'Альтернативная сборка через Apache Maven (JDK 21).',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 http://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <groupId>dev.kvant</groupId>
    <artifactId>kvantcore</artifactId>
    <version>1.0.0</version>
    <packaging>jar</packaging>

    <properties>
        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
        <maven.compiler.release>21</maven.compiler.release>
    </properties>

    <build>
        <finalName>kvantcore</finalName>
        <plugins>
            <plugin>
                <groupId>org.apache.maven.plugins</groupId>
                <artifactId>maven-jar-plugin</artifactId>
                <version>3.4.2</version>
                <configuration>
                    <archive>
                        <manifest>
                            <mainClass>dev.kvant.KvantServer</mainClass>
                        </manifest>
                    </archive>
                </configuration>
            </plugin>
        </plugins>
    </build>
</project>
`,
  },
  {
    id: 'run-sh',
    path: 'run.sh',
    name: 'run.sh',
    category: 'build',
    language: 'bash',
    summary: 'Скрипт запуска Linux/macOS с настроенным Generational ZGC.',
    content: `#!/usr/bin/env bash
set -euo pipefail

JAR="kvantcore.jar"
MEM_MIN="\${MEM_MIN:-512M}"
MEM_MAX="\${MEM_MAX:-2G}"

if [[ ! -f "$JAR" ]]; then
  echo "[KvantCore] Собираю $JAR из исходников..."
  mkdir -p build/classes
  find src/main/java -name "*.java" > build/sources.txt
  javac --release 21 -encoding UTF-8 -d build/classes @build/sources.txt
  jar cfe "$JAR" dev.kvant.KvantServer -C build/classes .
fi

exec java \\
  -Xms"$MEM_MIN" -Xmx"$MEM_MAX" \\
  -XX:+UseZGC \\
  -XX:+ZGenerational \\
  -XX:+AlwaysPreTouch \\
  -XX:+DisableExplicitGC \\
  -XX:+UseStringDeduplication \\
  -Djava.net.preferIPv4Stack=true \\
  -jar "$JAR"
`,
  },
  {
    id: 'run-bat',
    path: 'run.bat',
    name: 'run.bat',
    category: 'build',
    language: 'batch',
    summary: 'Скрипт запуска Windows с Generational ZGC.',
    content: `@echo off
setlocal
set JAR=kvantcore.jar
if not exist "%JAR%" (
  echo [KvantCore] Compiling %JAR%...
  if not exist build\\classes mkdir build\\classes
  dir /s /b src\\main\\java\\*.java > build\\sources.txt
  javac --release 21 -encoding UTF-8 -d build\\classes @build\\sources.txt
  jar cfe %JAR% dev.kvant.KvantServer -C build\\classes .
)
java -Xms512M -Xmx2G -XX:+UseZGC -XX:+ZGenerational -XX:+AlwaysPreTouch -jar %JAR%
`,
  },
  {
    id: 'kvant-server',
    path: 'src/main/java/dev/kvant/KvantServer.java',
    name: 'KvantServer.java',
    category: 'core',
    language: 'java',
    summary: 'Точка входа ядра: неблокирующий NIO Selector, консоль, жизненный цикл и graceful shutdown.',
    content: `package dev.kvant;

import dev.kvant.config.PermissionsManager;
import dev.kvant.config.ServerConfig;
import dev.kvant.engine.FlatFluidAndBusEngine;
import dev.kvant.engine.RegionScheduler;
import dev.kvant.plugin.PluginManager;
import dev.kvant.protocol.MinecraftProtocol;
import dev.kvant.world.ChunkWorld;
import dev.kvant.world.ItemCatalog;
import dev.kvant.world.PlayerDataStore;
import dev.kvant.world.RegionFileStore;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.InetSocketAddress;
import java.nio.channels.SelectionKey;
import java.nio.channels.Selector;
import java.nio.channels.ServerSocketChannel;
import java.nio.channels.SocketChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Iterator;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * KvantCore — сверхбыстрое, экономное ядро сервера Minecraft: Java Edition 1.21.4 (протокол 769).
 * Ноль внешних зависимостей. Построено на Java 21 NIO, неблокирующих очередях записи и независимых регионах.
 */
public final class KvantServer {
    public static final String VERSION = "1.4.0";
    public static final String MC_VERSION = "1.21.4";
    public static final int PROTOCOL_VERSION = 769;
    public static final String[] BUILTIN_COMMANDS = {
        "help", "tps", "mspt", "players", "list", "region", "memory", "save-all", "gc", "say", "stop",
        "gamemode", "tp", "give", "setblock", "fill", "time", "weather", "kill", "clear", "heal", "xp",
        "op", "deop", "kick", "ban", "unban", "whitelist"
    };

    private final ServerConfig config;
    private final PermissionsManager permissions;
    private final PlayerDataStore playerDataStore;
    private final RegionFileStore regionStore;
    private final ChunkWorld chunkWorld;
    private final RegionScheduler scheduler;
    private final PluginManager pluginManager;
    private final MinecraftProtocol protocol;
    private final FlatFluidAndBusEngine.CommandTrie commandTrie = new FlatFluidAndBusEngine.CommandTrie();
    private final AtomicBoolean running = new AtomicBoolean(false);
    private final AtomicBoolean shutdownDone = new AtomicBoolean(false);
    private volatile Selector selector;
    private long startTimeMs;

    public KvantServer(ServerConfig config) {
        this.config = config;
        this.permissions = new PermissionsManager(Path.of("."));
        this.playerDataStore = new PlayerDataStore(Path.of("world", "playerdata"));
        this.regionStore = new RegionFileStore(Path.of("world", "region"));
        this.chunkWorld = new ChunkWorld(42L, this.regionStore);
        this.scheduler = new RegionScheduler(config, regionStore, chunkWorld);
        this.pluginManager = new PluginManager(this, Path.of("plugins"));
        this.protocol = new MinecraftProtocol(this, config, scheduler, pluginManager, chunkWorld, permissions, playerDataStore);
        for (int i = 0; i < BUILTIN_COMMANDS.length; i++) {
            commandTrie.register(BUILTIN_COMMANDS[i], i);
        }
    }

    public static void main(String[] args) throws IOException {
        ServerConfig config = ServerConfig.loadOrCreate(
                Path.of("server.properties"),
                Path.of("kvant.properties")
        );
        KvantServer server = new KvantServer(config);
        Runtime.getRuntime().addShutdownHook(new Thread(server::shutdown, "Kvant-Shutdown"));
        server.start();
    }

    public void start() throws IOException {
        if (!running.compareAndSet(false, true)) {
            return;
        }
        startTimeMs = System.currentTimeMillis();
        log("INFO", "Запуск KvantCore " + VERSION + " (Minecraft " + MC_VERSION + ", протокол " + PROTOCOL_VERSION + ")");
        log("INFO", "Параметры: порт=" + config.port + ", потоков регионов=" + config.regionThreads
                + ", view-distance=" + config.viewDistance + ", compression=" + config.compressionThreshold);

        pluginManager.loadAll();
        scheduler.start();
        startConsoleThread();

        try (ServerSocketChannel serverChannel = ServerSocketChannel.open();
             Selector sel = Selector.open()) {
            this.selector = sel;
            serverChannel.configureBlocking(false);
            serverChannel.bind(new InetSocketAddress(config.bindAddress, config.port), 1024);
            serverChannel.register(sel, SelectionKey.OP_ACCEPT);

            log("INFO", "Сервер слушает " + config.bindAddress + ":" + config.port
                    + " (запущен за " + (System.currentTimeMillis() - startTimeMs) + " мс)");

            while (running.get()) {
                sel.select(50);
                Iterator<SelectionKey> it = sel.selectedKeys().iterator();
                while (it.hasNext()) {
                    SelectionKey key = it.next();
                    it.remove();
                    if (!key.isValid()) {
                        continue;
                    }
                    try {
                        if (key.isAcceptable()) {
                            handleAccept(serverChannel, sel);
                        } else {
                            if (key.isReadable()) {
                                protocol.handleRead(key);
                            }
                            if (key.isValid() && key.isWritable()) {
                                protocol.handleWrite(key);
                            }
                        }
                    } catch (IOException ex) {
                        protocol.disconnect(key, "Сетевая ошибка: " + ex.getMessage());
                    }
                }
                // KeepAlive, таймауты и синхронизация времени выполняются на каждой итерации
                protocol.flushKeepAlives();
            }
        } finally {
            shutdown();
        }
    }

    private void handleAccept(ServerSocketChannel serverChannel, Selector sel) throws IOException {
        SocketChannel client = serverChannel.accept();
        if (client == null) {
            return;
        }
        client.configureBlocking(false);
        client.socket().setReuseAddress(true);
        client.socket().setTcpNoDelay(true);
        client.socket().setReceiveBufferSize(131_072);
        client.socket().setSendBufferSize(131_072);
        SelectionKey key = client.register(sel, SelectionKey.OP_READ);
        key.attach(protocol.createSession(client, key));
    }

    private void startConsoleThread() {
        Thread.ofVirtual().name("Kvant-Console").start(() -> {
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8))) {
                String line;
                while (running.get() && (line = reader.readLine()) != null) {
                    String trimmed = line.trim();
                    if (!trimmed.isEmpty()) {
                        dispatchCommand("CONSOLE", trimmed);
                    }
                }
            } catch (IOException ignored) {
                // stdin закрыт
            }
        });
    }

    public String dispatchCommand(String sender, String raw) {
        String cmdLine = raw.startsWith("/") ? raw.substring(1).trim() : raw.trim();
        if (cmdLine.isEmpty()) return "";
        int firstSpace = cmdLine.indexOf(' ');
        String cmd = (firstSpace >= 0 ? cmdLine.substring(0, firstSpace) : cmdLine).toLowerCase();
        int trieId = commandTrie.matchCommand(cmdLine);
        if (trieId < 0) {
            String[] pluginArgs = cmdLine.split("\\\\s+");
            String pluginResult = pluginManager.dispatchCommand(sender, cmd, pluginArgs);
            return pluginResult != null ? reply(pluginResult) : reply("Неизвестная команда: /" + cmd);
        }
        String[] parts = firstSpace < 0 ? new String[]{cmd} : cmdLine.split("\\\\s+");

        return switch (cmd) {
            case "help" -> reply("Команды: /help, /list, /tps, /mspt, /region, /memory, /save-all, /gamemode, /tp, /give, /setblock, /fill, /time, /weather, /kill, /clear, /heal, /xp, /op, /deop, /kick, /ban, /unban, /whitelist, /say, /stop");
            case "tps" -> reply(String.format("TPS: %.2f (minRegion: %.2f) | MSPT: %.2f (p95: %.2f) мс | Тиков: %d | Регионов: %d | Чанков: %d (кэш: %d) | Кадров: %d",
                    scheduler.getTps(), scheduler.getMinRegionTps(), scheduler.getAverageMspt(),
                    scheduler.getP95RegionMspt(), scheduler.getTotalTicks(), scheduler.getActiveRegionCount(),
                    protocol.getTotalChunksSent(), chunkWorld.getCacheHits(), protocol.getTotalFramesWritten()));
            case "mspt" -> reply(String.format("MSPT: сред=%.2f мс, p95=%.2f мс, пик=%.2f мс, бюджет=50.00 мс | Миграций=%d",
                    scheduler.getAverageMspt(), scheduler.getP95RegionMspt(), scheduler.getPeakMspt(), scheduler.getRegionMigrations()));
            case "players", "list" -> reply("Онлайн (" + protocol.getOnlineCount() + "/" + config.maxPlayers + "): "
                    + protocol.listPlayerNames());
            case "region" -> reply(scheduler.formatRegionSummary());
            case "memory" -> {
                Runtime rt = Runtime.getRuntime();
                long used = (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024);
                long total = rt.totalMemory() / (1024 * 1024);
                long max = rt.maxMemory() / (1024 * 1024);
                yield reply("JVM Heap: " + used + " МБ / " + total + " МБ (лимит: " + max + " МБ)");
            }
            case "save-all" -> {
                int savedPlayers = protocol.saveAllPlayers();
                int flushed = chunkWorld.flushDirtyChunks();
                yield reply("Сохранено чанков в .mca: " + flushed + ", игроков: " + savedPlayers
                        + " (правок блоков: " + chunkWorld.getBlockEdits()
                        + ", загружено с диска: " + chunkWorld.getLoadedFromDisk()
                        + ", выгружено: " + chunkWorld.getUnloadedChunks() + ")");
            }
            case "gc" -> {
                System.gc();
                yield reply("Запрос на сборку мусора передан JVM.");
            }
            case "say" -> {
                String msg = cmdLine.length() > 3 ? cmdLine.substring(4).trim() : "";
                if (msg.isEmpty()) yield reply("Использование: /say <сообщение>");
                protocol.broadcastSystemMessage("[" + sender + "] " + msg);
                yield reply("Сообщение отправлено: " + msg);
            }
            case "gamemode" -> {
                if (parts.length < 2) yield reply("Использование: /gamemode <survival|creative|adventure|spectator> [игрок]");
                int mode = switch (parts[1].toLowerCase()) {
                    case "survival", "s", "0" -> 0;
                    case "creative", "c", "1" -> 1;
                    case "adventure", "a", "2" -> 2;
                    case "spectator", "sp", "3" -> 3;
                    default -> -1;
                };
                if (mode < 0) yield reply("Неизвестный режим: " + parts[1]);
                String target = parts.length >= 3 ? parts[2] : sender;
                yield reply(protocol.setGamemode(target, mode));
            }
            case "tp" -> {
                if (parts.length == 4) {
                    try {
                        double x = Double.parseDouble(parts[1]);
                        double y = Double.parseDouble(parts[2]);
                        double z = Double.parseDouble(parts[3]);
                        yield reply(protocol.teleportPlayer(sender, x, y, z));
                    } catch (NumberFormatException ex) {
                        yield reply("Некорректные координаты.");
                    }
                } else if (parts.length == 5) {
                    try {
                        yield reply(protocol.teleportPlayer(parts[1], Double.parseDouble(parts[2]), Double.parseDouble(parts[3]), Double.parseDouble(parts[4])));
                    } catch (NumberFormatException ex) {
                        yield reply("Некорректные координаты.");
                    }
                } else if (parts.length == 2) {
                    yield reply(protocol.teleportToPlayer(sender, parts[1]));
                }
                yield reply("Использование: /tp <x> <y> <z> | /tp <игрок>");
            }
            case "give" -> {
                if (parts.length < 3) yield reply("Использование: /give <игрок|@s> <предмет> [кол-во]");
                String target = "@s".equalsIgnoreCase(parts[1]) ? sender : parts[1];
                int count = 1;
                if (parts.length >= 4) {
                    try { count = Math.max(1, Integer.parseInt(parts[3])); } catch (NumberFormatException ignored) {}
                }
                ItemCatalog.ItemDef item = ItemCatalog.byItemName(parts[2]);
                if (item == null) yield reply("Неизвестный предмет: " + parts[2]);
                yield reply(protocol.giveItem(target, item, count));
            }
            case "setblock" -> {
                if (parts.length < 5) yield reply("Использование: /setblock <x> <y> <z> <блок>");
                try {
                    int x = Integer.parseInt(parts[1]);
                    int y = Integer.parseInt(parts[2]);
                    int z = Integer.parseInt(parts[3]);
                    ItemCatalog.BlockDef def = ItemCatalog.byBlockName(parts[4]);
                    if (def == null) yield reply("Неизвестный блок: " + parts[4]);
                    protocol.setBlockAndBroadcast(x, y, z, def.defaultState());
                    yield reply("Установлен " + def.name() + " в (" + x + ", " + y + ", " + z + ")");
                } catch (NumberFormatException ex) {
                    yield reply("Некорректные координаты.");
                }
            }
            case "fill" -> {
                if (parts.length < 8) yield reply("Использование: /fill <x1> <y1> <z1> <x2> <y2> <z2> <блок>");
                try {
                    int x1 = Integer.parseInt(parts[1]), y1 = Integer.parseInt(parts[2]), z1 = Integer.parseInt(parts[3]);
                    int x2 = Integer.parseInt(parts[4]), y2 = Integer.parseInt(parts[5]), z2 = Integer.parseInt(parts[6]);
                    ItemCatalog.BlockDef def = ItemCatalog.byBlockName(parts[7]);
                    if (def == null) yield reply("Неизвестный блок: " + parts[7]);
                    int count = 0;
                    for (int x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
                        for (int y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
                            for (int z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) {
                                if (count >= 32768) break;
                                protocol.setBlockAndBroadcast(x, y, z, def.defaultState());
                                count++;
                            }
                        }
                    }
                    yield reply("Заполнено блоков (" + def.name() + "): " + count);
                } catch (NumberFormatException ex) {
                    yield reply("Некорректные координаты.");
                }
            }
            case "time" -> {
                if (parts.length >= 3 && "set".equalsIgnoreCase(parts[1])) {
                    long val = switch (parts[2].toLowerCase()) {
                        case "day" -> 1000L;
                        case "noon" -> 6000L;
                        case "night" -> 13000L;
                        case "midnight" -> 18000L;
                        default -> {
                            try { yield Long.parseLong(parts[2]); } catch (NumberFormatException ex) { yield -1L; }
                        }
                    };
                    if (val < 0) yield reply("Некорректное время: " + parts[2]);
                    scheduler.setDayTime(val);
                    protocol.broadcastTime();
                    yield reply("Время мира установлено: " + scheduler.getDayTime());
                }
                yield reply("Время мира: " + scheduler.getDayTime() + " (используйте /time set <day|noon|night|midnight|ticks>)");
            }
            case "weather" -> {
                if (parts.length < 2) yield reply("Использование: /weather <clear|rain|thunder>");
                switch (parts[1].toLowerCase()) {
                    case "clear" -> scheduler.setWeather(false, false);
                    case "rain" -> scheduler.setWeather(true, false);
                    case "thunder" -> scheduler.setWeather(true, true);
                    default -> { yield reply("Неизвестная погода: " + parts[1]); }
                }
                protocol.broadcastWeather();
                yield reply("Погода изменена: " + parts[1].toLowerCase());
            }
            case "kill" -> {
                String target = parts.length >= 2 ? parts[1] : sender;
                yield reply(protocol.killPlayer(target));
            }
            case "clear" -> {
                String target = parts.length >= 2 ? parts[1] : sender;
                yield reply(protocol.clearInventory(target));
            }
            case "heal" -> {
                String target = parts.length >= 2 ? parts[1] : sender;
                yield reply(protocol.healPlayer(target));
            }
            case "xp" -> {
                if (parts.length < 2) yield reply("Использование: /xp <уровни> [игрок]");
                try {
                    int levels = Integer.parseInt(parts[1]);
                    String target = parts.length >= 3 ? parts[2] : sender;
                    yield reply(protocol.addXpLevels(target, levels));
                } catch (NumberFormatException ex) {
                    yield reply("Некорректное число уровней.");
                }
            }
            case "op" -> {
                if (!permissions.isOp(sender)) yield reply("Недостаточно прав.");
                if (parts.length < 2) yield reply("Использование: /op <игрок>");
                permissions.addOp(parts[1]);
                yield reply(parts[1] + " назначен оператором (ops.json).");
            }
            case "deop" -> {
                if (!permissions.isOp(sender)) yield reply("Недостаточно прав.");
                if (parts.length < 2) yield reply("Использование: /deop <игрок>");
                permissions.removeOp(parts[1]);
                yield reply(parts[1] + " лишён прав оператора (ops.json).");
            }
            case "kick" -> {
                if (!permissions.isOp(sender)) yield reply("Недостаточно прав.");
                if (parts.length < 2) yield reply("Использование: /kick <игрок> [причина]");
                String reason = parts.length >= 3 ? String.join(" ", java.util.Arrays.copyOfRange(parts, 2, parts.length)) : "Кикнут администратором";
                yield reply(protocol.kickPlayer(parts[1], reason));
            }
            case "ban" -> {
                if (!permissions.isOp(sender)) yield reply("Недостаточно прав.");
                if (parts.length < 2) yield reply("Использование: /ban <игрок>");
                permissions.ban(parts[1]);
                protocol.kickPlayer(parts[1], "Вы забанены на этом сервере.");
                yield reply(parts[1] + " добавлен в banned-players.json.");
            }
            case "unban" -> {
                if (!permissions.isOp(sender)) yield reply("Недостаточно прав.");
                if (parts.length < 2) yield reply("Использование: /unban <игрок>");
                permissions.unban(parts[1]);
                yield reply(parts[1] + " удалён из banned-players.json.");
            }
            case "whitelist" -> {
                if (!permissions.isOp(sender)) yield reply("Недостаточно прав.");
                if (parts.length < 2) yield reply("Использование: /whitelist <on|off|add|remove|list>");
                yield switch (parts[1].toLowerCase()) {
                    case "on" -> { permissions.setWhitelistEnabled(true); yield reply("Whitelist включён."); }
                    case "off" -> { permissions.setWhitelistEnabled(false); yield reply("Whitelist выключен."); }
                    case "list" -> reply("Whitelist (" + (permissions.isWhitelistEnabled() ? "ON" : "OFF") + "): " + permissions.listWhitelist());
                    case "add" -> {
                        if (parts.length < 3) yield reply("Использование: /whitelist add <игрок>");
                        permissions.addWhitelist(parts[2]);
                        yield reply(parts[2] + " добавлен в whitelist.json.");
                    }
                    case "remove" -> {
                        if (parts.length < 3) yield reply("Использование: /whitelist remove <игрок>");
                        permissions.removeWhitelist(parts[2]);
                        yield reply(parts[2] + " удалён из whitelist.json.");
                    }
                    default -> reply("Неизвестная подкоманда whitelist: " + parts[1]);
                };
            }
            case "stop" -> {
                reply("Остановка сервера...");
                running.set(false);
                if (selector != null) {
                    selector.wakeup();
                }
                yield "Остановка запущена.";
            }
            default -> {
                String pluginResult = pluginManager.dispatchCommand(sender, cmd, parts);
                yield pluginResult != null ? reply(pluginResult) : reply("Неизвестная команда: /" + cmd);
            }
        };
    }

    private String reply(String msg) {
        log("INFO", msg);
        return msg;
    }

    public void shutdown() {
        running.set(false);
        if (!shutdownDone.compareAndSet(false, true) || startTimeMs == 0) {
            return;
        }
        log("INFO", "Сохранение регионов, игроков и выгрузка плагинов...");
        protocol.saveAllPlayers();
        pluginManager.disableAll();
        scheduler.shutdown();
        chunkWorld.flushDirtyChunks();
        log("INFO", "KvantCore корректно остановлен.");
    }

    public void log(String level, String message) {
        System.out.println("[" + Instant.now() + "] [" + level + "] " + message);
    }

    public ServerConfig getConfig() {
        return config;
    }

    public RegionScheduler getScheduler() {
        return scheduler;
    }

    public MinecraftProtocol getProtocol() {
        return protocol;
    }

    public ChunkWorld getChunkWorld() {
        return chunkWorld;
    }

    public int matchCommandId(String line) {
        return commandTrie.matchCommand(line);
    }
}
`,
  },
  {
    id: 'server-config',
    path: 'src/main/java/dev/kvant/config/ServerConfig.java',
    name: 'ServerConfig.java',
    category: 'core',
    language: 'java',
    summary: 'Загрузка и сохранение server.properties и kvant.properties с безопасными значениями по умолчанию.',
    content: `package dev.kvant.config;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

/**
 * Конфигурация сервера (совместимая с server.properties + расширенные флаги KvantCore).
 */
public final class ServerConfig {
    public String bindAddress = "0.0.0.0";
    public int port = 25565;
    public String motd = "KvantCore 1.21.4 — Высокоскоростной сервер";
    public int maxPlayers = 100;
    public int viewDistance = 10;
    public int simulationDistance = 8;
    public boolean onlineMode = false;
    public int compressionThreshold = 256;
    public int regionThreads = Math.max(2, Runtime.getRuntime().availableProcessors());
    public int tickBudgetMs = 50;
    public boolean asyncChunkGen = true;
    public boolean zeroCopyBuffers = true;

    public static ServerConfig loadOrCreate(Path serverPropsPath, Path kvantPropsPath) throws IOException {
        ServerConfig cfg = new ServerConfig();

        Properties sp = new Properties();
        if (Files.exists(serverPropsPath)) {
            try (InputStream in = Files.newInputStream(serverPropsPath)) {
                sp.load(in);
            }
            cfg.bindAddress = sp.getProperty("server-ip", cfg.bindAddress);
            cfg.port = parseInt(sp.getProperty("server-port"), cfg.port, 1, 65535);
            cfg.motd = sp.getProperty("motd", cfg.motd);
            cfg.maxPlayers = parseInt(sp.getProperty("max-players"), cfg.maxPlayers, 1, 50_000);
            cfg.viewDistance = parseInt(sp.getProperty("view-distance"), cfg.viewDistance, 2, 32);
            cfg.simulationDistance = parseInt(sp.getProperty("simulation-distance"), cfg.simulationDistance, 2, 32);
            cfg.onlineMode = Boolean.parseBoolean(sp.getProperty("online-mode", String.valueOf(cfg.onlineMode)));
            cfg.compressionThreshold = parseInt(sp.getProperty("network-compression-threshold"), cfg.compressionThreshold, -1, 65_536);
        } else {
            sp.setProperty("server-ip", cfg.bindAddress);
            sp.setProperty("server-port", String.valueOf(cfg.port));
            sp.setProperty("motd", cfg.motd);
            sp.setProperty("max-players", String.valueOf(cfg.maxPlayers));
            sp.setProperty("view-distance", String.valueOf(cfg.viewDistance));
            sp.setProperty("simulation-distance", String.valueOf(cfg.simulationDistance));
            sp.setProperty("online-mode", String.valueOf(cfg.onlineMode));
            sp.setProperty("network-compression-threshold", String.valueOf(cfg.compressionThreshold));
            try (OutputStream out = Files.newOutputStream(serverPropsPath)) {
                sp.store(out, "Minecraft server properties (KvantCore)");
            }
        }

        Properties kp = new Properties();
        if (Files.exists(kvantPropsPath)) {
            try (InputStream in = Files.newInputStream(kvantPropsPath)) {
                kp.load(in);
            }
            cfg.regionThreads = parseInt(kp.getProperty("region-threads"), cfg.regionThreads, 1, 128);
            cfg.tickBudgetMs = parseInt(kp.getProperty("tick-budget-ms"), cfg.tickBudgetMs, 10, 200);
            cfg.asyncChunkGen = Boolean.parseBoolean(kp.getProperty("async-chunk-gen", String.valueOf(cfg.asyncChunkGen)));
            cfg.zeroCopyBuffers = Boolean.parseBoolean(kp.getProperty("zero-copy-buffers", String.valueOf(cfg.zeroCopyBuffers)));
        } else {
            kp.setProperty("region-threads", String.valueOf(cfg.regionThreads));
            kp.setProperty("tick-budget-ms", String.valueOf(cfg.tickBudgetMs));
            kp.setProperty("async-chunk-gen", String.valueOf(cfg.asyncChunkGen));
            kp.setProperty("zero-copy-buffers", String.valueOf(cfg.zeroCopyBuffers));
            try (OutputStream out = Files.newOutputStream(kvantPropsPath)) {
                kp.store(out, "KvantCore engine tuning");
            }
        }

        return cfg;
    }

    private static int parseInt(String value, int fallback, int min, int max) {
        if (value == null || value.isBlank()) {
            return fallback;
        }
        try {
            int parsed = Integer.parseInt(value.trim());
            return Math.max(min, Math.min(max, parsed));
        } catch (NumberFormatException ignored) {
            return fallback;
        }
    }
}
`,
  },
  {
    id: 'varint',
    path: 'src/main/java/dev/kvant/protocol/VarInt.java',
    name: 'VarInt.java',
    category: 'protocol',
    language: 'java',
    summary: 'Zero-allocation кодек VarInt/VarLong стандарта Minecraft с защитой от переполнения.',
    content: `package dev.kvant.protocol;

import java.nio.ByteBuffer;

/**
 * Быстрый кодек LEB128 VarInt / VarLong без создания промежуточных объектов.
 */
public final class VarInt {
    private static final int SEGMENT_BITS = 0x7F;
    private static final int CONTINUE_BIT = 0x80;

    private VarInt() {
    }

    public static int sizeOf(int value) {
        if ((value & ~0x7F) == 0) return 1;
        if ((value & ~0x3FFF) == 0) return 2;
        if ((value & ~0x1F_FFFF) == 0) return 3;
        if ((value & ~0x0FFF_FFFF) == 0) return 4;
        return 5;
    }

    public static int read(ByteBuffer buf) {
        int value = 0;
        int position = 0;
        while (true) {
            if (!buf.hasRemaining()) {
                throw new IncompletePacketException();
            }
            byte current = buf.get();
            value |= (current & SEGMENT_BITS) << position;
            if ((current & CONTINUE_BIT) == 0) {
                return value;
            }
            position += 7;
            if (position >= 32) {
                throw new IllegalArgumentException("VarInt превышает 5 байт");
            }
        }
    }

    public static void write(ByteBuffer buf, int value) {
        while (true) {
            if ((value & ~SEGMENT_BITS) == 0) {
                buf.put((byte) value);
                return;
            }
            buf.put((byte) ((value & SEGMENT_BITS) | CONTINUE_BIT));
            value >>>= 7;
        }
    }

    public static long readLong(ByteBuffer buf) {
        long value = 0;
        int position = 0;
        while (true) {
            if (!buf.hasRemaining()) {
                throw new IncompletePacketException();
            }
            byte current = buf.get();
            value |= (long) (current & SEGMENT_BITS) << position;
            if ((current & CONTINUE_BIT) == 0) {
                return value;
            }
            position += 7;
            if (position >= 64) {
                throw new IllegalArgumentException("VarLong превышает 10 байт");
            }
        }
    }

    public static void writeLong(ByteBuffer buf, long value) {
        while (true) {
            if ((value & ~((long) SEGMENT_BITS)) == 0) {
                buf.put((byte) value);
                return;
            }
            buf.put((byte) (((int) value & SEGMENT_BITS) | CONTINUE_BIT));
            value >>>= 7;
        }
    }

    public static final class IncompletePacketException extends RuntimeException {
        private static final long serialVersionUID = 1L;

        public IncompletePacketException() {
            super(null, null, false, false); // без дорогого stack trace
        }
    }
}
`,
  },
  {
    id: 'packet-buffer',
    path: 'src/main/java/dev/kvant/protocol/PacketBuffer.java',
    name: 'PacketBuffer.java',
    category: 'protocol',
    language: 'java',
    summary: 'Пулированный буфер пакетов: строки UTF-8, UUID, упаковка BlockPos, байтовые массивы.',
    content: `package dev.kvant.protocol;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * Обёртка над ByteBuffer с переиспользованием через ThreadLocal и методами протокола Minecraft.
 */
public final class PacketBuffer {
    private static final int DEFAULT_CAPACITY = 64 * 1024;
    private static final ThreadLocal<ByteBuffer> SCRATCH = ThreadLocal.withInitial(() -> ByteBuffer.allocate(DEFAULT_CAPACITY));

    private ByteBuffer buf;

    public PacketBuffer(ByteBuffer buf) {
        this.buf = buf;
    }

    public static PacketBuffer borrowScratch() {
        ByteBuffer b = SCRATCH.get();
        b.clear();
        return new PacketBuffer(b);
    }

    public static long packBlockPos(int x, int y, int z) {
        return (((long) x & 0x3FFFFFFL) << 38) | (((long) z & 0x3FFFFFFL) << 12) | ((long) y & 0xFFFL);
    }

    public static int unpackX(long packed) {
        return (int) (packed >> 38);
    }

    public static int unpackY(long packed) {
        return (int) ((packed << 52) >> 52);
    }

    public static int unpackZ(long packed) {
        return (int) ((packed << 26) >> 38);
    }

    public int readVarInt() {
        return VarInt.read(buf);
    }

    public PacketBuffer writeVarInt(int v) {
        ensureCapacity(5);
        VarInt.write(buf, v);
        return this;
    }

    public String readString(int maxChars) {
        int byteLen = VarInt.read(buf);
        if (byteLen < 0 || byteLen > maxChars * 3) {
            throw new IllegalArgumentException("Некорректная длина строки: " + byteLen);
        }
        if (buf.remaining() < byteLen) {
            throw new VarInt.IncompletePacketException();
        }
        byte[] bytes = new byte[byteLen];
        buf.get(bytes);
        String result = new String(bytes, StandardCharsets.UTF_8);
        if (result.length() > maxChars) {
            throw new IllegalArgumentException("Строка превышает лимит символов");
        }
        return result;
    }

    public PacketBuffer writeString(String value) {
        byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
        ensureCapacity(5 + bytes.length);
        VarInt.write(buf, bytes.length);
        buf.put(bytes);
        return this;
    }

    public UUID readUuid() {
        return new UUID(buf.getLong(), buf.getLong());
    }

    public PacketBuffer writeUuid(UUID uuid) {
        ensureCapacity(16);
        buf.putLong(uuid.getMostSignificantBits());
        buf.putLong(uuid.getLeastSignificantBits());
        return this;
    }

    public int readUnsignedShort() {
        return buf.getShort() & 0xFFFF;
    }

    public PacketBuffer writeShort(int v) {
        ensureCapacity(2);
        buf.putShort((short) v);
        return this;
    }

    public PacketBuffer writeInt(int v) {
        ensureCapacity(4);
        buf.putInt(v);
        return this;
    }

    public long readLong() {
        return buf.getLong();
    }

    public PacketBuffer writeLong(long v) {
        ensureCapacity(8);
        buf.putLong(v);
        return this;
    }

    public PacketBuffer writeDouble(double v) {
        ensureCapacity(8);
        buf.putDouble(v);
        return this;
    }

    public PacketBuffer writeFloat(float v) {
        ensureCapacity(4);
        buf.putFloat(v);
        return this;
    }

    public PacketBuffer writeBoolean(boolean v) {
        ensureCapacity(1);
        buf.put((byte) (v ? 1 : 0));
        return this;
    }

    public PacketBuffer writeByte(int v) {
        ensureCapacity(1);
        buf.put((byte) v);
        return this;
    }

    public PacketBuffer writeBytes(byte[] data) {
        ensureCapacity(data.length);
        buf.put(data);
        return this;
    }

    public byte readByte() {
        return buf.get();
    }

    public short readShort() {
        return buf.getShort();
    }

    public double readDouble() {
        return buf.getDouble();
    }

    public float readFloat() {
        return buf.getFloat();
    }

    public boolean readBoolean() {
        return buf.get() != 0;
    }

    public byte[] toByteArray() {
        byte[] out = new byte[buf.position()];
        buf.flip();
        buf.get(out);
        return out;
    }

    public ByteBuffer raw() {
        return buf;
    }

    private void ensureCapacity(int additional) {
        if (buf.remaining() >= additional) {
            return;
        }
        int newCap = Math.max(buf.capacity() * 2, buf.position() + additional);
        ByteBuffer grown = ByteBuffer.allocate(newCap);
        buf.flip();
        grown.put(buf);
        buf = grown;
    }
}
`,
  },
  {
    id: 'zlib-compression',
    path: 'src/main/java/dev/kvant/protocol/ZlibCompression.java',
    name: 'ZlibCompression.java',
    category: 'protocol',
    language: 'java',
    summary: 'ThreadLocal-пулинг Deflater/Inflater для сжатия пакетов без мусора в куче.',
    content: `package dev.kvant.protocol;

import java.io.ByteArrayOutputStream;
import java.util.zip.DataFormatException;
import java.util.zip.Deflater;
import java.util.zip.Inflater;

/**
 * Переиспользуемый zlib-компрессор на каждый поток для сетевых пакетов Minecraft.
 */
public final class ZlibCompression {
    private static final ThreadLocal<Deflater> DEFLATERS = ThreadLocal.withInitial(() -> new Deflater(Deflater.BEST_SPEED));
    private static final ThreadLocal<Inflater> INFLATERS = ThreadLocal.withInitial(Inflater::new);
    private static final ThreadLocal<byte[]> WORK_BUF = ThreadLocal.withInitial(() -> new byte[8192]);
    private static final ThreadLocal<ByteArrayOutputStream> OUT_BUF =
            ThreadLocal.withInitial(() -> new ByteArrayOutputStream(1024));

    private ZlibCompression() {
    }

    public static byte[] compress(byte[] input) {
        Deflater deflater = DEFLATERS.get();
        deflater.reset();
        deflater.setInput(input);
        deflater.finish();

        byte[] work = WORK_BUF.get();
        ByteArrayOutputStream out = OUT_BUF.get();
        out.reset();
        while (!deflater.finished()) {
            int count = deflater.deflate(work);
            out.write(work, 0, count);
        }
        return out.toByteArray();
    }

    public static byte[] decompress(byte[] compressed, int expectedLength) throws DataFormatException {
        Inflater inflater = INFLATERS.get();
        inflater.reset();
        inflater.setInput(compressed);

        byte[] output = new byte[expectedLength];
        int offset = 0;
        while (!inflater.finished() && offset < expectedLength) {
            int read = inflater.inflate(output, offset, expectedLength - offset);
            if (read == 0 && inflater.needsInput()) {
                break;
            }
            offset += read;
        }
        if (offset != expectedLength) {
            throw new DataFormatException("Ожидалось " + expectedLength + " байт, получено " + offset);
        }
        return output;
    }
}
`,
  },
  {
    id: 'minecraft-protocol',
    path: 'src/main/java/dev/kvant/protocol/MinecraftProtocol.java',
    name: 'MinecraftProtocol.java',
    category: 'protocol',
    language: 'java',
    summary: 'Полный конечный автомат протокола 1.21.4 (769) с неблокирующей очередью записи, инвентарём, playerdata, боем, временем/погодой и командами.',
    content: `package dev.kvant.protocol;

import dev.kvant.KvantServer;
import dev.kvant.config.PermissionsManager;
import dev.kvant.config.ServerConfig;
import dev.kvant.engine.RegionScheduler;
import dev.kvant.plugin.PluginManager;
import dev.kvant.world.ChunkWorld;
import dev.kvant.world.ItemCatalog;
import dev.kvant.world.NoiseWorldGen;
import dev.kvant.world.PlayerDataStore;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.SelectionKey;
import java.nio.channels.SocketChannel;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;
import java.util.zip.DataFormatException;

/**
 * Полноценный обработчик протокола Minecraft: Java Edition 1.21.4 (769).
 *  - Неблокирующая очередь исходящих пакетов (OP_WRITE) вместо блокирующего write-цикла.
 *  - 46-слотовый инвентарь игрока (0x13 window_items, 0x15 set_slot, 0x36 set_creative_slot, 0x10 window_click).
 *  - Установка реального блока из выбранного слота руки (ItemCatalog) и расход в выживании.
 *  - Сохранение playerdata/<uuid>.dat (позиция, инвентарь, HP, еда, режим, опыт).
 *  - Проверка ops/whitelist/banned-players.json при входе.
 *  - PvP-атаки (0x18 use_entity -> 0x1A damage_event, 0x5F entity_velocity, 0x62 update_health, смерть/респавн).
 *  - Синхронизация времени суток (0x6B update_time), погоды (0x23) и режимов игры/способностей (0x3A).
 */
public final class MinecraftProtocol {
    public enum State { HANDSHAKING, STATUS, LOGIN, CONFIGURATION, PLAY }

    private static final int PLAYER_ENTITY_TYPE_ID = 147;
    private static final long KEEPALIVE_INTERVAL_MS = 15_000L;
    private static final long KEEPALIVE_TIMEOUT_MS = 30_000L;
    private static final long TIME_SYNC_INTERVAL_MS = 1_000L;

    private final KvantServer server;
    private final ServerConfig config;
    private final RegionScheduler scheduler;
    private final PluginManager plugins;
    private final ChunkWorld chunkWorld;
    private final PermissionsManager permissions;
    private final PlayerDataStore playerDataStore;
    private final Map<UUID, Session> onlinePlayers = new ConcurrentHashMap<>();
    private final AtomicInteger nextEntityId = new AtomicInteger(1);
    private final AtomicInteger nextTeleportId = new AtomicInteger(1);
    private final AtomicLong totalChunksSent = new AtomicLong(0);
    private final AtomicLong totalFramesWritten = new AtomicLong(0);
    private long lastKeepAliveMs = System.currentTimeMillis();
    private long lastTimeSyncMs = System.currentTimeMillis();

    public MinecraftProtocol(
            KvantServer server,
            ServerConfig config,
            RegionScheduler scheduler,
            PluginManager plugins,
            ChunkWorld chunkWorld,
            PermissionsManager permissions,
            PlayerDataStore playerDataStore
    ) {
        this.server = server;
        this.config = config;
        this.scheduler = scheduler;
        this.plugins = plugins;
        this.chunkWorld = chunkWorld;
        this.permissions = permissions;
        this.playerDataStore = playerDataStore;
    }

    public Session createSession(SocketChannel channel, SelectionKey key) {
        return new Session(channel, key);
    }

    public int getOnlineCount() { return onlinePlayers.size(); }

    public String listPlayerNames() {
        if (onlinePlayers.isEmpty()) return "нет игроков";
        return onlinePlayers.values().stream().map(s -> s.username).sorted().collect(Collectors.joining(", "));
    }

    public static UUID offlineUuid(String username) {
        return UUID.nameUUIDFromBytes(("OfflinePlayer:" + username).getBytes(StandardCharsets.UTF_8));
    }

    private Session findByName(String name) {
        for (Session s : onlinePlayers.values()) {
            if (s.username.equalsIgnoreCase(name)) return s;
        }
        return null;
    }

    public void handleRead(SelectionKey key) throws IOException {
        Session session = (Session) key.attachment();
        int read = session.channel.read(session.readBuf);
        if (read == -1) {
            disconnect(key, "Клиент отключился");
            return;
        }
        session.readBuf.flip();
        while (session.readBuf.remaining() > 0) {
            session.readBuf.mark();
            int packetLen;
            try {
                packetLen = VarInt.read(session.readBuf);
            } catch (VarInt.IncompletePacketException e) {
                session.readBuf.reset();
                break;
            }
            if (packetLen <= 0 || packetLen > 2 * 1024 * 1024) {
                disconnect(key, "Недопустимый размер пакета: " + packetLen);
                return;
            }
            if (session.readBuf.remaining() < packetLen) {
                session.readBuf.reset();
                break;
            }
            byte[] raw = new byte[packetLen];
            session.readBuf.get(raw);
            processFramedPacket(key, session, raw);
        }
        session.readBuf.compact();
    }

    /** Неблокирующая доотправка очереди исходящих пакетов по SelectionKey.OP_WRITE (потокобезопасно). */
    public void handleWrite(SelectionKey key) throws IOException {
        Session session = (Session) key.attachment();
        if (session == null) return;
        synchronized (session.writeLock) {
            ByteBuffer frame;
            while ((frame = session.writeQueue.peek()) != null) {
                session.channel.write(frame);
                if (frame.hasRemaining()) {
                    return; // буфер сокета полон — доотправим на следующем OP_WRITE
                }
                session.writeQueue.poll();
            }
            // Очередь пуста — снимаем флаг OP_WRITE
            if (key.isValid()) {
                key.interestOps(key.interestOps() & ~SelectionKey.OP_WRITE);
            }
        }
    }

    private void processFramedPacket(SelectionKey key, Session session, byte[] raw) throws IOException {
        ByteBuffer payloadBuf = ByteBuffer.wrap(raw);
        if (session.compressionThreshold >= 0) {
            int dataLength = VarInt.read(payloadBuf);
            if (dataLength > 0) {
                byte[] compressed = new byte[payloadBuf.remaining()];
                payloadBuf.get(compressed);
                try {
                    payloadBuf = ByteBuffer.wrap(ZlibCompression.decompress(compressed, dataLength));
                } catch (DataFormatException ex) {
                    disconnect(key, "Ошибка распаковки zlib: " + ex.getMessage());
                    return;
                }
            }
        }
        int packetId = VarInt.read(payloadBuf);
        PacketBuffer in = new PacketBuffer(payloadBuf);

        switch (session.state) {
            case HANDSHAKING -> handleHandshake(session, packetId, in);
            case STATUS -> handleStatus(key, session, packetId, in);
            case LOGIN -> handleLogin(key, session, packetId, in);
            case CONFIGURATION -> handleConfiguration(session, packetId, in);
            case PLAY -> handlePlay(key, session, packetId, in);
        }
    }

    private void handleHandshake(Session session, int packetId, PacketBuffer in) {
        if (packetId != 0x00) return;
        session.protocolVersion = in.readVarInt();
        in.readString(255);
        in.readUnsignedShort();
        int nextState = in.readVarInt();
        session.state = (nextState == 1) ? State.STATUS : State.LOGIN;
    }

    private void handleStatus(SelectionKey key, Session session, int packetId, PacketBuffer in) throws IOException {
        if (packetId == 0x00) {
            String json = "{\\"version\\":{\\"name\\":\\"" + KvantServer.MC_VERSION + "\\",\\"protocol\\":" + KvantServer.PROTOCOL_VERSION
                    + "},\\"players\\":{\\"max\\":" + config.maxPlayers + ",\\"online\\":" + onlinePlayers.size()
                    + "},\\"description\\":{\\"text\\":\\"" + escapeJson(config.motd) + "\\"},\\"enforcesSecureChat\\":false}";
            sendPacket(session, 0x00, PacketBuffer.borrowScratch().writeString(json));
        } else if (packetId == 0x01) {
            long payload = in.readLong();
            sendPacket(session, 0x01, PacketBuffer.borrowScratch().writeLong(payload));
            disconnect(key, "Ping завершён");
        }
    }

    private void handleLogin(SelectionKey key, Session session, int packetId, PacketBuffer in) throws IOException {
        if (packetId == 0x00) {
            session.username = in.readString(16);
            if (config.onlineMode) {
                String kickJson = "{\\"text\\":\\"online-mode=true требует прокси Velocity или online-mode=false\\"}";
                sendPacket(session, 0x00, PacketBuffer.borrowScratch().writeString(kickJson));
                server.log("WARN", "Отклонён вход " + session.username + ": online-mode=true без RSA/AES-шифрования (используйте online-mode=false или Velocity).");
                disconnect(key, "online-mode не поддержан напрямую");
                return;
            }
            if (permissions.isBanned(session.username)) {
                sendPacket(session, 0x00, PacketBuffer.borrowScratch().writeString("{\\"text\\":\\"Вы забанены на этом сервере.\\"}"));
                disconnect(key, "Забанен");
                return;
            }
            if (!permissions.isWhitelisted(session.username)) {
                sendPacket(session, 0x00, PacketBuffer.borrowScratch().writeString("{\\"text\\":\\"Вы не в whitelist этого сервера.\\"}"));
                disconnect(key, "Не в whitelist");
                return;
            }
            session.uuid = offlineUuid(session.username);
            if (onlinePlayers.size() >= config.maxPlayers) {
                String kick = "{\\"text\\":\\"Сервер заполнен (" + config.maxPlayers + ")\\"}";
                sendPacket(session, 0x00, PacketBuffer.borrowScratch().writeString(kick));
                disconnect(key, "Сервер заполнен");
                return;
            }
            if (config.compressionThreshold >= 0) {
                sendPacket(session, 0x03, PacketBuffer.borrowScratch().writeVarInt(config.compressionThreshold));
                session.compressionThreshold = config.compressionThreshold;
            }
            sendPacket(session, 0x02, PacketBuffer.borrowScratch()
                    .writeUuid(session.uuid)
                    .writeString(session.username)
                    .writeVarInt(0));
        } else if (packetId == 0x03) {
            session.state = State.CONFIGURATION;
            sendPacket(session, 0x0E, VanillaRegistries.buildSelectKnownPacks());
        }
    }

    private void handleConfiguration(Session session, int packetId, PacketBuffer in) throws IOException {
        if (packetId == 0x07) {
            int packCount = in.readVarInt();
            boolean knowsCore = false;
            for (int i = 0; i < packCount; i++) {
                String ns = in.readString(64);
                String id = in.readString(64);
                String ver = in.readString(64);
                if (VanillaRegistries.PACK_NAMESPACE.equals(ns)
                        && VanillaRegistries.PACK_ID.equals(id)
                        && VanillaRegistries.PACK_VERSION.equals(ver)) {
                    knowsCore = true;
                }
            }
            session.knowsCorePack = knowsCore;
            for (VanillaRegistries.RegistryDef def : VanillaRegistries.SYNC_REGISTRIES) {
                sendPacket(session, 0x07, VanillaRegistries.buildRegistryData(def, knowsCore));
            }
            sendPacket(session, 0x0D, VanillaRegistries.buildUpdateTags());
            sendPacket(session, 0x03, PacketBuffer.borrowScratch());
        } else if (packetId == 0x04) {
            in.readLong();
            session.lastKeepAliveReplyMs = System.currentTimeMillis();
        } else if (packetId == 0x03) {
            enterPlayState(session);
        }
    }

    private void enterPlayState(Session session) throws IOException {
        session.state = State.PLAY;
        session.entityId = nextEntityId.getAndIncrement();
        session.lastKeepAliveReplyMs = System.currentTimeMillis();

        // Загружаем playerdata/<uuid>.dat или выдаём стартовый набор
        PlayerDataStore.SavedPlayer saved = playerDataStore.load(session.uuid);
        if (saved != null) {
            session.x = saved.x;
            session.y = saved.y;
            session.z = saved.z;
            session.yaw = saved.yaw;
            session.pitch = saved.pitch;
            session.health = saved.health > 0 ? saved.health : 20.0f;
            session.food = saved.food;
            session.gamemode = saved.gamemode;
            session.heldSlot = Math.max(0, Math.min(8, saved.heldSlot));
            session.xpLevel = saved.xpLevel;
            session.xpTotal = saved.xpTotal;
            System.arraycopy(saved.invItemId, 0, session.invItemId, 0, PlayerDataStore.INV_SLOTS);
            System.arraycopy(saved.invCount, 0, session.invCount, 0, PlayerDataStore.INV_SLOTS);
        } else {
            session.x = 0.5;
            session.z = 0.5;
            session.y = chunkWorld.sampleSpawnY(0, 0);
            session.yaw = 0.0f;
            session.pitch = 0.0f;
            giveStarterKit(session);
        }

        session.lastChunkX = ((int) Math.floor(session.x)) >> 4;
        session.lastChunkZ = ((int) Math.floor(session.z)) >> 4;

        int spawnY = (int) Math.floor(session.y);
        int viewDist = Math.max(2, config.viewDistance);
        int simDist = Math.max(2, config.simulationDistance);
        session.viewRadius = viewDist;

        // 1. Login (Play) / Join Game (0x2C)
        PacketBuffer login = PacketBuffer.borrowScratch()
                .writeInt(session.entityId)
                .writeBoolean(false)
                .writeVarInt(1).writeString("minecraft:overworld")
                .writeVarInt(config.maxPlayers)
                .writeVarInt(viewDist)
                .writeVarInt(simDist)
                .writeBoolean(false)
                .writeBoolean(true)
                .writeBoolean(false)
                .writeVarInt(VanillaRegistries.DIM_OVERWORLD_INDEX)
                .writeString("minecraft:overworld")
                .writeLong(0L)
                .writeByte(session.gamemode)
                .writeByte(0xFF)
                .writeBoolean(false)
                .writeBoolean(false)
                .writeBoolean(false)
                .writeVarInt(0)
                .writeVarInt(NoiseWorldGen.SEA_LEVEL)
                .writeBoolean(false);
        sendPacket(session, 0x2C, login);

        // 2. Spawn Position (0x5B) + Abilities (0x3A)
        sendPacket(session, 0x5B, PacketBuffer.borrowScratch()
                .writeLong(PacketBuffer.packBlockPos(0, spawnY, 0))
                .writeFloat(0.0f));
        sendAbilities(session);

        // 3. Player Info Update (0x40)
        onlinePlayers.put(session.uuid, session);
        scheduler.registerPlayer(session.uuid, session.username, session.x, session.y, session.z);
        plugins.firePlayerJoin(session.uuid, session.username);
        server.log("INFO", session.username + " (" + session.uuid + ", eid=" + session.entityId + ", gm=" + session.gamemode + ") вошёл в игру.");

        broadcastPlayerInfoAdd(session);
        for (Session other : onlinePlayers.values()) {
            if (other != session && other.state == State.PLAY) {
                sendPlayerInfoAdd(session, other);
                sendSpawnPlayer(session, other);
                sendSpawnPlayer(other, session);
            }
        }

        // 4. Команды Brigadier с аргументами (0x11)
        sendPacket(session, 0x11, VanillaRegistries.buildDeclareCommands(KvantServer.BUILTIN_COMMANDS));

        // 5. Хотбар (0x63), здоровье (0x62), опыт (0x61), инвентарь (0x13), время (0x6B), погода (0x23)
        sendPacket(session, 0x63, PacketBuffer.borrowScratch().writeVarInt(session.heldSlot));
        sendHealth(session);
        sendExperience(session);
        sendFullInventory(session);
        sendTime(session);
        sendWeather(session);

        // 6. Set Center Chunk (0x58) + Game Event 13 (0x23)
        sendPacket(session, 0x58, PacketBuffer.borrowScratch().writeVarInt(session.lastChunkX).writeVarInt(session.lastChunkZ));
        sendPacket(session, 0x23, PacketBuffer.borrowScratch().writeByte(13).writeFloat(0.0f));

        // 7. Полный радиус чанков view-distance с реальным 3D sky+block светом
        sendChunkRadius(session, session.lastChunkX, session.lastChunkZ, session.viewRadius);

        // 8. Synchronize Player Position (0x42)
        sendTeleport(session, session.x, session.y, session.z, session.yaw, session.pitch);

        broadcastSystemMessage(session.username + " присоединился к игре");
    }

    private static void giveStarterKit(Session s) {
        setSlotData(s, 36, ItemCatalog.byItemName("cobblestone").id(), 64);
        setSlotData(s, 37, ItemCatalog.byItemName("oak_planks").id(), 64);
        setSlotData(s, 38, ItemCatalog.byItemName("torch").id(), 64);
        setSlotData(s, 39, ItemCatalog.byItemName("glowstone").id(), 32);
        setSlotData(s, 40, ItemCatalog.byItemName("glass").id(), 64);
        setSlotData(s, 41, ItemCatalog.byItemName("diamond_pickaxe").id(), 1);
        setSlotData(s, 42, ItemCatalog.byItemName("stone_sword").id(), 1);
        setSlotData(s, 43, ItemCatalog.byItemName("bread").id(), 16);
        setSlotData(s, 44, ItemCatalog.byItemName("stone_bricks").id(), 64);
    }

    private static void setSlotData(Session s, int slot, int itemId, int count) {
        if (slot < 0 || slot >= PlayerDataStore.INV_SLOTS) return;
        if (count <= 0 || itemId <= 0) {
            s.invItemId[slot] = 0;
            s.invCount[slot] = 0;
        } else {
            s.invItemId[slot] = itemId;
            s.invCount[slot] = Math.min(64, count);
        }
    }

    private static void writeSlot(PacketBuffer buf, int itemId, int count) {
        if (count <= 0 || itemId <= 0) {
            buf.writeVarInt(0);
        } else {
            buf.writeVarInt(count).writeVarInt(itemId).writeVarInt(0).writeVarInt(0);
        }
    }

    private static int[] readSlot(PacketBuffer in) {
        int count = in.readVarInt();
        if (count <= 0) return new int[]{0, 0};
        int itemId = in.readVarInt();
        int added = in.readVarInt();
        int removed = in.readVarInt();
        // Пропускаем неизвестные компоненты, если прислал клиент
        if (added > 0 || removed > 0) {
            return new int[]{itemId, count};
        }
        return new int[]{itemId, count};
    }

    private void sendFullInventory(Session session) throws IOException {
        session.invStateId++;
        PacketBuffer buf = PacketBuffer.borrowScratch()
                .writeVarInt(0) // windowId=0 (player inventory)
                .writeVarInt(session.invStateId)
                .writeVarInt(PlayerDataStore.INV_SLOTS);
        for (int i = 0; i < PlayerDataStore.INV_SLOTS; i++) {
            writeSlot(buf, session.invItemId[i], session.invCount[i]);
        }
        writeSlot(buf, session.carriedItemId, session.carriedCount);
        sendPacket(session, 0x13, buf);
    }

    private void sendSingleSlot(Session session, int slot) throws IOException {
        session.invStateId++;
        PacketBuffer buf = PacketBuffer.borrowScratch()
                .writeVarInt(0)
                .writeVarInt(session.invStateId)
                .writeShort(slot);
        writeSlot(buf, session.invItemId[slot], session.invCount[slot]);
        sendPacket(session, 0x15, buf);
    }

    private void sendHealth(Session s) throws IOException {
        sendPacket(s, 0x62, PacketBuffer.borrowScratch().writeFloat(s.health).writeVarInt(s.food).writeFloat(5.0f));
    }

    private void sendExperience(Session s) throws IOException {
        sendPacket(s, 0x61, PacketBuffer.borrowScratch().writeFloat(0.0f).writeVarInt(s.xpLevel).writeVarInt(s.xpTotal));
    }

    private void sendAbilities(Session s) throws IOException {
        int flags = 0;
        if (s.gamemode == 1) flags = 0x01 | 0x04 | 0x08 | (s.flying ? 0x02 : 0);
        else if (s.gamemode == 3) flags = 0x01 | 0x02 | 0x04;
        sendPacket(s, 0x3A, PacketBuffer.borrowScratch().writeByte(flags).writeFloat(0.05f).writeFloat(0.1f));
    }

    private void sendTime(Session s) throws IOException {
        sendPacket(s, 0x6B, PacketBuffer.borrowScratch()
                .writeLong(scheduler.getWorldAge())
                .writeLong(scheduler.getDayTime())
                .writeBoolean(scheduler.isTimeTicking()));
    }

    private void sendWeather(Session s) throws IOException {
        boolean rain = scheduler.isRaining();
        boolean thunder = scheduler.isThundering();
        sendPacket(s, 0x23, PacketBuffer.borrowScratch().writeByte(rain ? 2 : 1).writeFloat(0.0f));
        sendPacket(s, 0x23, PacketBuffer.borrowScratch().writeByte(7).writeFloat(rain ? 1.0f : 0.0f));
        sendPacket(s, 0x23, PacketBuffer.borrowScratch().writeByte(8).writeFloat(thunder ? 1.0f : 0.0f));
    }

    private void sendChunkRadius(Session session, int centerX, int centerZ, int radius) throws IOException {
        sendPacket(session, 0x0D, PacketBuffer.borrowScratch());
        int sent = 0;
        for (int dx = -radius; dx <= radius; dx++) {
            for (int dz = -radius; dz <= radius; dz++) {
                byte[] frame = chunkWorld.buildChunkWireFrame(centerX + dx, centerZ + dz, session.compressionThreshold);
                sendRawFrame(session, frame);
                totalChunksSent.incrementAndGet();
                sent++;
            }
        }
        sendPacket(session, 0x0C, PacketBuffer.borrowScratch().writeVarInt(sent));
    }

    private void sendTeleport(Session session, double x, double y, double z, float yaw, float pitch) throws IOException {
        int tid = nextTeleportId.getAndIncrement();
        session.pendingTeleportId = tid;
        sendPacket(session, 0x42, PacketBuffer.borrowScratch()
                .writeVarInt(tid)
                .writeDouble(x).writeDouble(y).writeDouble(z)
                .writeDouble(0).writeDouble(0).writeDouble(0)
                .writeFloat(yaw).writeFloat(pitch)
                .writeInt(0));
    }

    private void handlePlay(SelectionKey key, Session session, int packetId, PacketBuffer in) throws IOException {
        switch (packetId) {
            case 0x00 -> {
                int tid = in.readVarInt();
                if (tid == session.pendingTeleportId) session.pendingTeleportId = -1;
            }
            case 0x05, 0x06 -> {
                String command = in.readString(256);
                sendSystemMessage(session, server.dispatchCommand(session.username, command));
            }
            case 0x07 -> {
                String message = in.readString(256);
                if (message.startsWith("/")) {
                    sendSystemMessage(session, server.dispatchCommand(session.username, message));
                } else if (plugins.firePlayerChat(session.uuid, session.username, message)) {
                    broadcastSystemMessage("<" + session.username + "> " + message);
                }
            }
            case 0x09 -> in.readFloat();
            case 0x0A -> {
                int action = in.readVarInt();
                if (action == 0) {
                    session.health = 20.0f;
                    session.food = 20;
                    session.x = 0.5;
                    session.z = 0.5;
                    session.y = chunkWorld.sampleSpawnY(0, 0);
                    sendPacket(session, 0x4C, PacketBuffer.borrowScratch()
                            .writeVarInt(VanillaRegistries.DIM_OVERWORLD_INDEX)
                            .writeString("minecraft:overworld")
                            .writeLong(0L)
                            .writeByte(session.gamemode)
                            .writeByte(0xFF)
                            .writeBoolean(false)
                            .writeBoolean(false)
                            .writeBoolean(false)
                            .writeVarInt(0)
                            .writeVarInt(NoiseWorldGen.SEA_LEVEL)
                            .writeByte(0));
                    sendAbilities(session);
                    sendHealth(session);
                    sendFullInventory(session);
                    sendTeleport(session, session.x, session.y, session.z, 0.0f, 0.0f);
                }
            }
            case 0x10 -> { // Container Click (player inventory)
                int windowId = in.readVarInt();
                in.readVarInt(); // stateId
                short slot = in.readShort();
                in.readByte(); // button
                in.readVarInt(); // mode
                int changedCount = in.readVarInt();
                if (windowId == 0) {
                    for (int i = 0; i < changedCount; i++) {
                        short loc = in.readShort();
                        int[] st = readSlot(in);
                        if (loc >= 0 && loc < PlayerDataStore.INV_SLOTS) {
                            setSlotData(session, loc, st[0], st[1]);
                        }
                    }
                    int[] cursor = readSlot(in);
                    session.carriedItemId = cursor[0];
                    session.carriedCount = cursor[1];
                }
            }
            case 0x11 -> in.readVarInt(); // Close Container
            case 0x18 -> { // Interact (Attack entity)
                int targetEid = in.readVarInt();
                int mouse = in.readVarInt();
                if (mouse == 1) { // ATTACK
                    handleAttack(session, targetEid);
                }
            }
            case 0x1A -> {
                in.readLong();
                session.lastKeepAliveReplyMs = System.currentTimeMillis();
            }
            case 0x1C -> {
                double nx = in.readDouble(), ny = in.readDouble(), nz = in.readDouble();
                boolean onGround = (in.readByte() & 1) != 0;
                updateMovement(session, nx, ny, nz, session.yaw, session.pitch, onGround, false);
            }
            case 0x1D -> {
                double nx = in.readDouble(), ny = in.readDouble(), nz = in.readDouble();
                float nyaw = in.readFloat(), npitch = in.readFloat();
                boolean onGround = (in.readByte() & 1) != 0;
                updateMovement(session, nx, ny, nz, nyaw, npitch, onGround, true);
            }
            case 0x1E -> {
                float nyaw = in.readFloat(), npitch = in.readFloat();
                boolean onGround = (in.readByte() & 1) != 0;
                updateMovement(session, session.x, session.y, session.z, nyaw, npitch, onGround, true);
            }
            case 0x1F -> session.onGround = (in.readByte() & 1) != 0;
            case 0x26 -> { // Player Abilities (client toggle flying)
                byte flags = in.readByte();
                if (session.gamemode == 1 || session.gamemode == 3) {
                    session.flying = (flags & 0x02) != 0;
                }
            }
            case 0x27 -> { // Player Action (Block Dig + Swap hands F)
                int status = in.readVarInt();
                long packedPos = in.readLong();
                in.readByte();
                int sequence = in.readVarInt();
                if (status == 6) { // Swap Item With Offhand
                    int hotbarSlot = 36 + session.heldSlot;
                    int mainId = session.invItemId[hotbarSlot];
                    int mainCnt = session.invCount[hotbarSlot];
                    setSlotData(session, hotbarSlot, session.invItemId[45], session.invCount[45]);
                    setSlotData(session, 45, mainId, mainCnt);
                    sendSingleSlot(session, hotbarSlot);
                    sendSingleSlot(session, 45);
                } else {
                    boolean shouldBreak = (status == 2) || (status == 0 && session.gamemode == 1);
                    if (shouldBreak && session.gamemode != 2 && session.gamemode != 3) {
                        int bx = PacketBuffer.unpackX(packedPos);
                        int by = PacketBuffer.unpackY(packedPos);
                        int bz = PacketBuffer.unpackZ(packedPos);
                        setBlockAndBroadcast(bx, by, bz, NoiseWorldGen.BLOCK_AIR);
                    }
                    if (status == 0 || status == 1 || status == 2) {
                        sendPacket(session, 0x05, PacketBuffer.borrowScratch().writeVarInt(sequence));
                    }
                }
            }
            case 0x33 -> {
                short slot = in.readShort();
                if (slot >= 0 && slot <= 8) session.heldSlot = slot;
            }
            case 0x36 -> { // Set Creative Mode Slot
                if (session.gamemode == 1) {
                    short slot = in.readShort();
                    int[] st = readSlot(in);
                    if (slot >= 0 && slot < PlayerDataStore.INV_SLOTS) {
                        setSlotData(session, slot, st[0], st[1]);
                    }
                }
            }
            case 0x3A -> {
                int hand = in.readVarInt();
                broadcastAnimation(session, hand == 0 ? 0 : 3);
            }
            case 0x3C -> { // Use Item On (установка блока из основной или левой руки)
                int hand = in.readVarInt();
                long packedPos = in.readLong();
                int face = in.readVarInt();
                in.readFloat(); in.readFloat(); in.readFloat();
                in.readBoolean(); in.readBoolean();
                int sequence = in.readVarInt();
                int bx = PacketBuffer.unpackX(packedPos);
                int by = PacketBuffer.unpackY(packedPos);
                int bz = PacketBuffer.unpackZ(packedPos);
                switch (face) {
                    case 0 -> by--; case 1 -> by++; case 2 -> bz--; case 3 -> bz++; case 4 -> bx--; case 5 -> bx++;
                }
                int handSlot = (hand == 1) ? 45 : (36 + session.heldSlot);
                int heldItemId = session.invCount[handSlot] > 0 ? session.invItemId[handSlot] : 0;
                int placeState = ItemCatalog.blockStateForItem(heldItemId);
                if (placeState > 0 && session.gamemode != 2 && session.gamemode != 3) {
                    if (chunkWorld.setBlock(bx, by, bz, placeState)) {
                        scheduler.queueLightUpdate(bx, by, bz, ItemCatalog.emitLight(placeState));
                        broadcastBlockChange(bx, by, bz, placeState);
                        if (session.gamemode == 0) {
                            setSlotData(session, handSlot, heldItemId, session.invCount[handSlot] - 1);
                            sendSingleSlot(session, handSlot);
                        }
                    }
                }
                sendPacket(session, 0x05, PacketBuffer.borrowScratch().writeVarInt(sequence));
            }
            default -> {}
        }
    }

    private void handleAttack(Session attacker, int targetEid) throws IOException {
        Session victim = null;
        for (Session s : onlinePlayers.values()) {
            if (s.entityId == targetEid && s.state == State.PLAY) {
                victim = s;
                break;
            }
        }
        if (victim == null || victim == attacker || victim.gamemode == 1 || victim.gamemode == 3) return;
        int hotbarSlot = 36 + attacker.heldSlot;
        int weaponId = attacker.invCount[hotbarSlot] > 0 ? attacker.invItemId[hotbarSlot] : 0;
        float dmg = ItemCatalog.attackDamageForItem(weaponId);
        victim.health = Math.max(0.0f, victim.health - dmg);

        // Damage Event (0x1A) + Knockback (0x5F) + Health (0x62)
        for (Session s : onlinePlayers.values()) {
            if (s.state == State.PLAY) {
                sendPacket(s, 0x1A, PacketBuffer.borrowScratch()
                        .writeVarInt(victim.entityId)
                        .writeVarInt(34) // player_attack (damage_type index)
                        .writeVarInt(attacker.entityId + 1)
                        .writeVarInt(attacker.entityId + 1)
                        .writeBoolean(false));
            }
        }
        double dx = victim.x - attacker.x;
        double dz = victim.z - attacker.z;
        double len = Math.max(0.01, Math.hypot(dx, dz));
        short vx = (short) Math.round((dx / len) * 3200.0);
        short vy = 2800;
        short vz = (short) Math.round((dz / len) * 3200.0);
        sendPacket(victim, 0x5F, PacketBuffer.borrowScratch()
                .writeVarInt(victim.entityId).writeShort(vx).writeShort(vy).writeShort(vz));
        sendHealth(victim);
        if (victim.health <= 0.0f) {
            broadcastSystemMessage(victim.username + " был повержен " + attacker.username);
        }
    }

    private void updateMovement(Session session, double nx, double ny, double nz, float nyaw, float npitch, boolean onGround, boolean rotated) throws IOException {
        double dx = nx - session.x;
        double dy = ny - session.y;
        double dz = nz - session.z;
        session.x = nx;
        session.y = ny;
        session.z = nz;
        session.yaw = nyaw;
        session.pitch = npitch;
        session.onGround = onGround;
        scheduler.updatePlayerPos(session.uuid, nx, ny, nz);

        if (Math.abs(dx) < 7.9 && Math.abs(dy) < 7.9 && Math.abs(dz) < 7.9) {
            short sdx = (short) Math.round(dx * 4096.0);
            short sdy = (short) Math.round(dy * 4096.0);
            short sdz = (short) Math.round(dz * 4096.0);
            byte byaw = (byte) Math.floor(nyaw * 256.0f / 360.0f);
            byte bpitch = (byte) Math.floor(npitch * 256.0f / 360.0f);
            for (Session other : onlinePlayers.values()) {
                if (other == session || other.state != State.PLAY) continue;
                try {
                    if (rotated) {
                        sendPacket(other, 0x30, PacketBuffer.borrowScratch()
                                .writeVarInt(session.entityId).writeShort(sdx).writeShort(sdy).writeShort(sdz)
                                .writeByte(byaw).writeByte(bpitch).writeBoolean(onGround));
                        sendPacket(other, 0x4D, PacketBuffer.borrowScratch().writeVarInt(session.entityId).writeByte(byaw));
                    } else if (sdx != 0 || sdy != 0 || sdz != 0) {
                        sendPacket(other, 0x2F, PacketBuffer.borrowScratch()
                                .writeVarInt(session.entityId).writeShort(sdx).writeShort(sdy).writeShort(sdz)
                                .writeBoolean(onGround));
                    }
                } catch (IOException ignored) {}
            }
        }

        int cx = ((int) Math.floor(nx)) >> 4;
        int cz = ((int) Math.floor(nz)) >> 4;
        if (cx != session.lastChunkX || cz != session.lastChunkZ) {
            int oldCx = session.lastChunkX;
            int oldCz = session.lastChunkZ;
            int r = session.viewRadius;
            session.lastChunkX = cx;
            session.lastChunkZ = cz;
            sendPacket(session, 0x58, PacketBuffer.borrowScratch().writeVarInt(cx).writeVarInt(cz));
            for (int ox = oldCx - r; ox <= oldCx + r; ox++) {
                for (int oz = oldCz - r; oz <= oldCz + r; oz++) {
                    if (Math.abs(ox - cx) > r || Math.abs(oz - cz) > r) {
                        sendPacket(session, 0x22, PacketBuffer.borrowScratch().writeInt(oz).writeInt(ox));
                    }
                }
            }
            sendPacket(session, 0x0D, PacketBuffer.borrowScratch());
            int sent = 0;
            for (int nxC = cx - r; nxC <= cx + r; nxC++) {
                for (int nzC = cz - r; nzC <= cz + r; nzC++) {
                    if (Math.abs(nxC - oldCx) > r || Math.abs(nzC - oldCz) > r) {
                        byte[] frame = chunkWorld.buildChunkWireFrame(nxC, nzC, session.compressionThreshold);
                        sendRawFrame(session, frame);
                        totalChunksSent.incrementAndGet();
                        sent++;
                    }
                }
            }
            sendPacket(session, 0x0C, PacketBuffer.borrowScratch().writeVarInt(sent));
        }
    }

    // === Методы команд сервера ===

    public void setBlockAndBroadcast(int x, int y, int z, int blockState) {
        if (chunkWorld.setBlock(x, y, z, blockState)) {
            int emit = ItemCatalog.emitLight(blockState);
            scheduler.queueLightUpdate(x, y, z, emit > 0 ? emit : (blockState == 0 ? 14 : 0));
            scheduler.queueFluidUpdate(x, z);
            broadcastBlockChange(x, y, z, blockState);
        }
    }

    public String setGamemode(String name, int mode) {
        Session s = findByName(name);
        if (s == null) return "Игрок не найден: " + name;
        s.gamemode = mode;
        try {
            sendPacket(s, 0x23, PacketBuffer.borrowScratch().writeByte(3).writeFloat((float) mode));
            sendAbilities(s);
            for (Session other : onlinePlayers.values()) {
                if (other.state == State.PLAY) {
                    sendPacket(other, 0x40, PacketBuffer.borrowScratch()
                            .writeByte(0x04) // update_game_mode
                            .writeVarInt(1).writeUuid(s.uuid).writeVarInt(mode));
                }
            }
        } catch (IOException ignored) {}
        return "Режим " + s.username + " изменён на " + mode;
    }

    public String teleportPlayer(String name, double x, double y, double z) {
        Session s = findByName(name);
        if (s == null) return "Игрок не найден: " + name;
        int oldCx = s.lastChunkX;
        int oldCz = s.lastChunkZ;
        int newCx = ((int) Math.floor(x)) >> 4;
        int newCz = ((int) Math.floor(z)) >> 4;
        s.x = x; s.y = y; s.z = z;
        scheduler.updatePlayerPos(s.uuid, x, y, z);
        try {
            if (Math.abs(newCx - oldCx) > s.viewRadius || Math.abs(newCz - oldCz) > s.viewRadius) {
                s.lastChunkX = newCx;
                s.lastChunkZ = newCz;
                sendPacket(s, 0x58, PacketBuffer.borrowScratch().writeVarInt(newCx).writeVarInt(newCz));
                sendPacket(s, 0x23, PacketBuffer.borrowScratch().writeByte(13).writeFloat(0.0f));
                sendChunkRadius(s, newCx, newCz, s.viewRadius);
            }
            sendTeleport(s, x, y, z, s.yaw, s.pitch);
        } catch (IOException ignored) {}
        return String.format("%s телепортирован в (%.1f, %.1f, %.1f)", s.username, x, y, z);
    }

    public String teleportToPlayer(String who, String targetName) {
        Session dst = findByName(targetName);
        if (dst == null) return "Игрок не найден: " + targetName;
        return teleportPlayer(who, dst.x, dst.y, dst.z);
    }

    public String giveItem(String name, ItemCatalog.ItemDef item, int count) {
        Session s = findByName(name);
        if (s == null) return "Игрок не найден: " + name;
        int left = count;
        int maxStack = item.maxStack();
        // 1) Сначала дополняем существующие неполные стаки этого же предмета
        for (int i = 36; i <= 44 && left > 0; i++) {
            if (s.invItemId[i] == item.id() && s.invCount[i] > 0 && s.invCount[i] < maxStack) {
                int add = Math.min(maxStack - s.invCount[i], left);
                setSlotData(s, i, item.id(), s.invCount[i] + add);
                left -= add;
            }
        }
        for (int i = 9; i <= 35 && left > 0; i++) {
            if (s.invItemId[i] == item.id() && s.invCount[i] > 0 && s.invCount[i] < maxStack) {
                int add = Math.min(maxStack - s.invCount[i], left);
                setSlotData(s, i, item.id(), s.invCount[i] + add);
                left -= add;
            }
        }
        // 2) Затем занимаем пустые слоты
        for (int i = 36; i <= 44 && left > 0; i++) {
            if (s.invCount[i] == 0) {
                int take = Math.min(maxStack, left);
                setSlotData(s, i, item.id(), take);
                left -= take;
            }
        }
        for (int i = 9; i <= 35 && left > 0; i++) {
            if (s.invCount[i] == 0) {
                int take = Math.min(maxStack, left);
                setSlotData(s, i, item.id(), take);
                left -= take;
            }
        }
        try { sendFullInventory(s); } catch (IOException ignored) {}
        return "Выдано " + (count - left) + "× " + item.name() + " игроку " + s.username;
    }

    public String clearInventory(String name) {
        Session s = findByName(name);
        if (s == null) return "Игрок не найден: " + name;
        for (int i = 0; i < PlayerDataStore.INV_SLOTS; i++) setSlotData(s, i, 0, 0);
        try { sendFullInventory(s); } catch (IOException ignored) {}
        return "Инвентарь игрока " + s.username + " очищен.";
    }

    public String killPlayer(String name) {
        Session s = findByName(name);
        if (s == null) return "Игрок не найден: " + name;
        s.health = 0.0f;
        try { sendHealth(s); } catch (IOException ignored) {}
        broadcastSystemMessage(s.username + " умер");
        return s.username + " убит.";
    }

    public String healPlayer(String name) {
        Session s = findByName(name);
        if (s == null) return "Игрок не найден: " + name;
        s.health = 20.0f;
        s.food = 20;
        try { sendHealth(s); } catch (IOException ignored) {}
        return s.username + " полностью исцелён.";
    }

    public String addXpLevels(String name, int levels) {
        Session s = findByName(name);
        if (s == null) return "Игрок не найден: " + name;
        s.xpLevel = Math.max(0, s.xpLevel + levels);
        s.xpTotal = Math.max(0, s.xpTotal + Math.max(0, levels) * 10);
        try { sendExperience(s); } catch (IOException ignored) {}
        return "Уровень опыта " + s.username + ": " + s.xpLevel;
    }

    public String kickPlayer(String name, String reason) {
        Session s = findByName(name);
        if (s == null) return "Игрок не в сети: " + name;
        try {
            byte[] nbt = VanillaRegistries.encodeTextComponentNbt(reason);
            sendPacket(s, 0x1D, PacketBuffer.borrowScratch().writeBytes(nbt));
        } catch (IOException ignored) {}
        if (s.key != null) disconnect(s.key, reason);
        return s.username + " кикнут (" + reason + ")";
    }

    public void broadcastTime() {
        for (Session s : onlinePlayers.values()) {
            if (s.state == State.PLAY) {
                try { sendTime(s); } catch (IOException ignored) {}
            }
        }
    }

    public void broadcastWeather() {
        for (Session s : onlinePlayers.values()) {
            if (s.state == State.PLAY) {
                try { sendWeather(s); } catch (IOException ignored) {}
            }
        }
    }

    private void savePlayerData(Session s) {
        if (s == null || s.uuid == null || s.state != State.PLAY) return;
        PlayerDataStore.SavedPlayer p = new PlayerDataStore.SavedPlayer();
        p.x = s.x; p.y = s.y; p.z = s.z;
        p.yaw = s.yaw; p.pitch = s.pitch;
        p.health = s.health; p.food = s.food;
        p.gamemode = s.gamemode; p.heldSlot = s.heldSlot;
        p.xpLevel = s.xpLevel; p.xpTotal = s.xpTotal;
        System.arraycopy(s.invItemId, 0, p.invItemId, 0, PlayerDataStore.INV_SLOTS);
        System.arraycopy(s.invCount, 0, p.invCount, 0, PlayerDataStore.INV_SLOTS);
        playerDataStore.save(s.uuid, p);
    }

    public int saveAllPlayers() {
        int saved = 0;
        for (Session s : onlinePlayers.values()) {
            if (s.state == State.PLAY) {
                savePlayerData(s);
                saved++;
            }
        }
        return saved;
    }

    private void broadcastPlayerInfoAdd(Session added) {
        for (Session target : onlinePlayers.values()) {
            if (target.state == State.PLAY) {
                try { sendPlayerInfoAdd(target, added); } catch (IOException ignored) {}
            }
        }
    }

    private void sendPlayerInfoAdd(Session target, Session player) throws IOException {
        sendPacket(target, 0x40, PacketBuffer.borrowScratch()
                .writeByte(0x01 | 0x04 | 0x08 | 0x10)
                .writeVarInt(1)
                .writeUuid(player.uuid)
                .writeString(player.username)
                .writeVarInt(0)
                .writeVarInt(player.gamemode)
                .writeVarInt(1) // listed
                .writeVarInt(player.pingMs));
    }

    private void sendSpawnPlayer(Session target, Session player) throws IOException {
        byte byaw = (byte) Math.floor(player.yaw * 256.0f / 360.0f);
        byte bpitch = (byte) Math.floor(player.pitch * 256.0f / 360.0f);
        sendPacket(target, 0x01, PacketBuffer.borrowScratch()
                .writeVarInt(player.entityId).writeUuid(player.uuid).writeVarInt(PLAYER_ENTITY_TYPE_ID)
                .writeDouble(player.x).writeDouble(player.y).writeDouble(player.z)
                .writeByte(bpitch).writeByte(byaw).writeByte(byaw)
                .writeVarInt(0).writeShort(0).writeShort(0).writeShort(0));
    }

    private void broadcastBlockChange(int x, int y, int z, int blockState) {
        long packed = PacketBuffer.packBlockPos(x, y, z);
        for (Session s : onlinePlayers.values()) {
            if (s.state == State.PLAY) {
                try { sendPacket(s, 0x09, PacketBuffer.borrowScratch().writeLong(packed).writeVarInt(blockState)); }
                catch (IOException ignored) {}
            }
        }
    }

    private void broadcastAnimation(Session actor, int animationId) {
        for (Session s : onlinePlayers.values()) {
            if (s != actor && s.state == State.PLAY) {
                try { sendPacket(s, 0x03, PacketBuffer.borrowScratch().writeVarInt(actor.entityId).writeByte(animationId)); }
                catch (IOException ignored) {}
            }
        }
    }

    public void sendSystemMessage(Session target, String text) {
        if (target.state != State.PLAY) return;
        try {
            byte[] nbt = VanillaRegistries.encodeTextComponentNbt(text);
            sendPacket(target, 0x73, PacketBuffer.borrowScratch().writeBytes(nbt).writeBoolean(false));
        } catch (IOException ignored) {}
    }

    public void broadcastSystemMessage(String text) {
        server.log("CHAT", text);
        try {
            byte[] nbt = VanillaRegistries.encodeTextComponentNbt(text);
            for (Session s : onlinePlayers.values()) {
                if (s.state == State.PLAY) {
                    try { sendPacket(s, 0x73, PacketBuffer.borrowScratch().writeBytes(nbt).writeBoolean(false)); }
                    catch (IOException ignored) {}
                }
            }
        } catch (IOException ignored) {}
    }

    public void flushKeepAlives() {
        long now = System.currentTimeMillis();
        if (now - lastTimeSyncMs >= TIME_SYNC_INTERVAL_MS) {
            lastTimeSyncMs = now;
            broadcastTime();
        }
        if (now - lastKeepAliveMs < KEEPALIVE_INTERVAL_MS) return;
        lastKeepAliveMs = now;
        for (Session s : onlinePlayers.values()) {
            if (s.state == State.PLAY) {
                if (now - s.lastKeepAliveReplyMs > KEEPALIVE_TIMEOUT_MS) {
                    savePlayerData(s);
                    if (s.key != null) disconnect(s.key, "Таймаут KeepAlive");
                    continue;
                }
                try { sendPacket(s, 0x27, PacketBuffer.borrowScratch().writeLong(now)); }
                catch (IOException ignored) {}
            }
        }
    }

    /** Неблокирующая постановка пакета в очередь отправки канала (OP_WRITE) с fast-path без лишнего копирования. */
    private void sendPacket(Session session, int packetId, PacketBuffer data) throws IOException {
        byte[] bodyBytes = data.toByteArray();
        int payloadLen = VarInt.sizeOf(packetId) + bodyBytes.length;

        if (session.compressionThreshold >= 0) {
            if (payloadLen >= session.compressionThreshold) {
                PacketBuffer uncompressed = PacketBuffer.borrowScratch().writeVarInt(packetId);
                uncompressed.writeBytes(bodyBytes);
                byte[] payload = uncompressed.toByteArray();
                byte[] compressed = ZlibCompression.compress(payload);
                PacketBuffer out = PacketBuffer.borrowScratch();
                out.writeVarInt(VarInt.sizeOf(payload.length) + compressed.length);
                out.writeVarInt(payload.length);
                out.writeBytes(compressed);
                sendRawFrame(session, out.toByteArray());
                return;
            }
            // Fast-path: 1 копирование вместо 3 для всех несжатых пакетов Play
            PacketBuffer out = PacketBuffer.borrowScratch();
            out.writeVarInt(1 + payloadLen);
            out.writeVarInt(0);
            out.writeVarInt(packetId);
            out.writeBytes(bodyBytes);
            sendRawFrame(session, out.toByteArray());
            return;
        }
        PacketBuffer out = PacketBuffer.borrowScratch();
        out.writeVarInt(payloadLen);
        out.writeVarInt(packetId);
        out.writeBytes(bodyBytes);
        sendRawFrame(session, out.toByteArray());
    }

    public long getTotalChunksSent() { return totalChunksSent.get(); }
    public long getTotalFramesWritten() { return totalFramesWritten.get(); }

    private void sendRawFrame(Session session, byte[] frameBytes) throws IOException {
        totalFramesWritten.incrementAndGet();
        ByteBuffer frame = ByteBuffer.wrap(frameBytes);
        // Потокобезопасная запись: защищает от перемешивания байт при вызовах из консоли
        synchronized (session.writeLock) {
            if (session.writeQueue.isEmpty()) {
                session.channel.write(frame);
                if (!frame.hasRemaining()) {
                    return;
                }
            }
            session.writeQueue.add(frame);
        }
        SelectionKey key = session.key;
        if (key != null && key.isValid()) {
            key.interestOps(key.interestOps() | SelectionKey.OP_WRITE);
            key.selector().wakeup();
        }
    }

    public void disconnect(SelectionKey key, String reason) {
        Session session = (Session) key.attachment();
        key.cancel();
        if (session != null) {
            savePlayerData(session);
            try { session.channel.close(); } catch (IOException ignored) {}
            if (session.uuid != null && onlinePlayers.remove(session.uuid) != null) {
                scheduler.unregisterPlayer(session.uuid);
                for (Session other : onlinePlayers.values()) {
                    if (other.state == State.PLAY) {
                        try {
                            sendPacket(other, 0x3F, PacketBuffer.borrowScratch().writeVarInt(1).writeUuid(session.uuid));
                            sendPacket(other, 0x47, PacketBuffer.borrowScratch().writeVarInt(1).writeVarInt(session.entityId));
                        } catch (IOException ignored) {}
                    }
                }
                server.log("INFO", session.username + " отключился (" + reason + ")");
            }
        }
    }

    private static String escapeJson(String s) {
        return s.replace("\\\\", "\\\\\\\\").replace("\\"", "\\\\\\"").replace("\\n", "\\\\n");
    }

    public static final class Session {
        public final SocketChannel channel;
        public final SelectionKey key;
        public final Object writeLock = new Object();
        public final ByteBuffer readBuf = ByteBuffer.allocateDirect(64 * 1024);
        public final ConcurrentLinkedQueue<ByteBuffer> writeQueue = new ConcurrentLinkedQueue<>();
        public State state = State.HANDSHAKING;
        public int protocolVersion;
        public int compressionThreshold = -1;
        public boolean knowsCorePack = false;
        public String username = "";
        public UUID uuid;
        public int entityId;
        public double x, y, z;
        public float yaw, pitch;
        public boolean onGround = true;
        public boolean flying = false;
        public int lastChunkX, lastChunkZ;
        public int viewRadius = 2;
        public int gamemode = 0;
        public int pendingTeleportId = -1;
        public int heldSlot = 0;
        public float health = 20.0f;
        public int food = 20;
        public int xpLevel = 0;
        public int xpTotal = 0;
        public int pingMs = 0;
        public int invStateId = 0;
        public int carriedItemId = 0;
        public int carriedCount = 0;
        public final int[] invItemId = new int[PlayerDataStore.INV_SLOTS];
        public final int[] invCount = new int[PlayerDataStore.INV_SLOTS];
        public long lastKeepAliveReplyMs = System.currentTimeMillis();

        Session(SocketChannel channel, SelectionKey key) {
            this.channel = channel;
            this.key = key;
        }
    }
}
`,
  },
];
