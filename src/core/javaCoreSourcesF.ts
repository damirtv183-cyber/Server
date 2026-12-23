import type { JavaSourceFile } from './javaCoreSourcesA';

export const JAVA_SOURCES_PART_F: JavaSourceFile[] = [
  {
    id: 'vanilla-registries',
    path: 'src/main/java/dev/kvant/protocol/VanillaRegistries.java',
    name: 'VanillaRegistries.java',
    category: 'protocol',
    language: 'java',
    summary: 'Все 12 обязательных синхронизируемых реестров Minecraft 1.21.4 (769), Select Known Packs, Update Tags, дерево команд Brigadier и anonymous NBT чат.',
    content: `package dev.kvant.protocol;

import dev.kvant.nbt.NbtTag;

import java.io.IOException;

/**
 * Точные реестры Minecraft: Java Edition 1.21.4 (протокол 769) из официального пакета minecraft:core:1.21.4.
 *
 * В фазе CONFIGURATION сервер:
 *  1) шлёт Select Known Packs (0x0E) с minecraft:core:1.21.4,
 *  2) после ответа клиента (0x07) шлёт все 12 Registry Data (0x07) пакетов,
 *  3) шлёт Update Tags (0x0D),
 *  4) шлёт Finish Configuration (0x03).
 *
 * Когда клиент подтверждает known pack minecraft:core:1.21.4, NBT-полезная нагрузка
 * передаётся с флагом present=false — клиент берёт эталонные ванильные определения сам.
 */
public final class VanillaRegistries {
    public static final String PACK_NAMESPACE = "minecraft";
    public static final String PACK_ID = "core";
    public static final String PACK_VERSION = "1.21.4";

    public static final int DIM_OVERWORLD_INDEX = 0;
    public static final int BIOME_OCEAN_INDEX = 35;
    public static final int BIOME_PLAINS_INDEX = 40;

    public record RegistryDef(String id, String[] entries) {}

    public static final RegistryDef[] SYNC_REGISTRIES = new RegistryDef[] {
        new RegistryDef("minecraft:dimension_type", new String[]{ "overworld", "overworld_caves", "the_end", "the_nether" }),
        new RegistryDef("minecraft:worldgen/biome", new String[]{ "badlands", "bamboo_jungle", "basalt_deltas", "beach", "birch_forest", "cherry_grove", "cold_ocean", "crimson_forest", "dark_forest", "deep_cold_ocean", "deep_dark", "deep_frozen_ocean", "deep_lukewarm_ocean", "deep_ocean", "desert", "dripstone_caves", "end_barrens", "end_highlands", "end_midlands", "eroded_badlands", "flower_forest", "forest", "frozen_ocean", "frozen_peaks", "frozen_river", "grove", "ice_spikes", "jagged_peaks", "jungle", "lukewarm_ocean", "lush_caves", "mangrove_swamp", "meadow", "mushroom_fields", "nether_wastes", "ocean", "old_growth_birch_forest", "old_growth_pine_taiga", "old_growth_spruce_taiga", "pale_garden", "plains", "river", "savanna", "savanna_plateau", "small_end_islands", "snowy_beach", "snowy_plains", "snowy_slopes", "snowy_taiga", "soul_sand_valley", "sparse_jungle", "stony_peaks", "stony_shore", "sunflower_plains", "swamp", "taiga", "the_end", "the_void", "warm_ocean", "warped_forest", "windswept_forest", "windswept_gravelly_hills", "windswept_hills", "windswept_savanna", "wooded_badlands" }),
        new RegistryDef("minecraft:damage_type", new String[]{ "arrow", "bad_respawn_point", "cactus", "campfire", "cramming", "dragon_breath", "drown", "dry_out", "ender_pearl", "explosion", "fall", "falling_anvil", "falling_block", "falling_stalactite", "fireball", "fireworks", "fly_into_wall", "freeze", "generic", "generic_kill", "hot_floor", "in_fire", "in_wall", "indirect_magic", "lava", "lightning_bolt", "mace_smash", "magic", "mob_attack", "mob_attack_no_aggro", "mob_projectile", "on_fire", "out_of_world", "outside_border", "player_attack", "player_explosion", "sonic_boom", "spit", "stalagmite", "starve", "sting", "sweet_berry_bush", "thorns", "thrown", "trident", "unattributed_fireball", "wind_charge", "wither", "wither_skull" }),
        new RegistryDef("minecraft:chat_type", new String[]{ "chat", "emote_command", "msg_command_incoming", "msg_command_outgoing", "say_command", "team_msg_command_incoming", "team_msg_command_outgoing" }),
        new RegistryDef("minecraft:wolf_variant", new String[]{ "ashen", "black", "chestnut", "pale", "rusty", "snowy", "spotted", "striped", "woods" }),
        new RegistryDef("minecraft:painting_variant", new String[]{ "alban", "aztec", "aztec2", "backyard", "baroque", "bomb", "bouquet", "burning_skull", "bust", "cavebird", "changing", "cotan", "courbet", "creebet", "donkey_kong", "earth", "endboss", "fern", "fighters", "finding", "fire", "graham", "humble", "kebab", "lowmist", "match", "meditative", "orb", "owlemons", "passage", "pigscene", "plant", "pointer", "pond", "pool", "prairie_ride", "sea", "skeleton", "skull_and_roses", "stage", "sunflowers", "sunset", "tides", "unpacked", "void", "wanderer", "wasteland", "water", "wind", "wither" }),
        new RegistryDef("minecraft:banner_pattern", new String[]{ "base", "border", "bricks", "circle", "creeper", "cross", "curly_border", "diagonal_left", "diagonal_right", "diagonal_up_left", "diagonal_up_right", "flow", "flower", "globe", "gradient", "gradient_up", "guster", "half_horizontal", "half_horizontal_bottom", "half_vertical", "half_vertical_right", "mojang", "piglin", "rhombus", "skull", "small_stripes", "square_bottom_left", "square_bottom_right", "square_top_left", "square_top_right", "straight_cross", "stripe_bottom", "stripe_center", "stripe_downleft", "stripe_downright", "stripe_left", "stripe_middle", "stripe_right", "stripe_top", "triangle_bottom", "triangle_top", "triangles_bottom", "triangles_top" }),
        new RegistryDef("minecraft:enchantment", new String[]{ "aqua_affinity", "bane_of_arthropods", "binding_curse", "blast_protection", "breach", "channeling", "density", "depth_strider", "efficiency", "feather_falling", "fire_aspect", "fire_protection", "flame", "fortune", "frost_walker", "impaling", "infinity", "knockback", "looting", "loyalty", "luck_of_the_sea", "lure", "mending", "multishot", "piercing", "power", "projectile_protection", "protection", "punch", "quick_charge", "respiration", "riptide", "sharpness", "silk_touch", "smite", "soul_speed", "sweeping_edge", "swift_sneak", "thorns", "unbreaking", "vanishing_curse", "wind_burst" }),
        new RegistryDef("minecraft:instrument", new String[]{ "admire_goat_horn", "call_goat_horn", "dream_goat_horn", "feel_goat_horn", "ponder_goat_horn", "seek_goat_horn", "sing_goat_horn", "yearn_goat_horn" }),
        new RegistryDef("minecraft:jukebox_song", new String[]{ "11", "13", "5", "blocks", "cat", "chirp", "creator", "creator_music_box", "far", "mall", "mellohi", "otherside", "pigstep", "precipice", "relic", "stal", "strad", "wait", "ward" }),
        new RegistryDef("minecraft:trim_material", new String[]{ "amethyst", "copper", "diamond", "emerald", "gold", "iron", "lapis", "netherite", "quartz", "redstone", "resin" }),
        new RegistryDef("minecraft:trim_pattern", new String[]{ "bolt", "coast", "dune", "eye", "flow", "host", "raiser", "rib", "sentry", "shaper", "silence", "snout", "spire", "tide", "vex", "ward", "wayfinder", "wild" })
    };

    private VanillaRegistries() {}

    /** Пакет 0x0E (CONFIGURATION clientbound): Select Known Packs. */
    public static PacketBuffer buildSelectKnownPacks() {
        PacketBuffer buf = PacketBuffer.borrowScratch();
        buf.writeVarInt(1); // 1 known pack
        buf.writeString(PACK_NAMESPACE);
        buf.writeString(PACK_ID);
        buf.writeString(PACK_VERSION);
        return buf;
    }

    /** Пакет 0x07 (CONFIGURATION clientbound): Registry Data для одного реестра. */
    public static PacketBuffer buildRegistryData(RegistryDef def, boolean clientKnowsCorePack) throws IOException {
        PacketBuffer buf = PacketBuffer.borrowScratch();
        buf.writeString(def.id());
        buf.writeVarInt(def.entries().length);
        for (String entry : def.entries()) {
            buf.writeString("minecraft:" + entry);
            if (clientKnowsCorePack) {
                buf.writeBoolean(false); // клиент использует встроенный minecraft:core:1.21.4
            } else {
                buf.writeBoolean(true);
                byte[] nbt = buildFallbackEntryNbt(def.id(), entry);
                buf.writeBytes(nbt);
            }
        }
        return buf;
    }

    private static byte[] buildFallbackEntryNbt(String registryId, String entry) throws IOException {
        NbtTag.CompoundTag tag = new NbtTag.CompoundTag();
        if ("minecraft:dimension_type".equals(registryId)) {
            tag.put("ultrawarm", new NbtTag.ByteTag((byte) 0))
               .put("natural", new NbtTag.ByteTag((byte) 1))
               .put("coordinate_scale", new NbtTag.DoubleTag(1.0))
               .put("has_skylight", new NbtTag.ByteTag((byte) 1))
               .put("has_ceiling", new NbtTag.ByteTag((byte) 0))
               .put("ambient_light", new NbtTag.FloatTag(0.0f))
               .put("piglin_safe", new NbtTag.ByteTag((byte) 0))
               .put("bed_works", new NbtTag.ByteTag((byte) 1))
               .put("respawn_anchor_works", new NbtTag.ByteTag((byte) 0))
               .put("has_raids", new NbtTag.ByteTag((byte) 1))
               .put("min_y", new NbtTag.IntTag(-64))
               .put("height", new NbtTag.IntTag(384))
               .put("logical_height", new NbtTag.IntTag(384))
               .put("infiniburn", new NbtTag.StringTag("#minecraft:infiniburn_overworld"))
               .put("effects", new NbtTag.StringTag("minecraft:overworld"))
               .put("monster_spawn_block_light_limit", new NbtTag.IntTag(0))
               .put("monster_spawn_light_level", new NbtTag.IntTag(7));
        } else if ("minecraft:damage_type".equals(registryId)) {
            tag.put("message_id", new NbtTag.StringTag(entry))
               .put("scaling", new NbtTag.StringTag("when_caused_by_living_non_player"))
               .put("exhaustion", new NbtTag.FloatTag(0.1f));
        } else if ("minecraft:chat_type".equals(registryId)) {
            NbtTag.ListTag params = new NbtTag.ListTag(NbtTag.TAG_STRING);
            params.add(new NbtTag.StringTag("sender")).add(new NbtTag.StringTag("content"));
            NbtTag.CompoundTag chat = new NbtTag.CompoundTag()
                    .put("translation_key", new NbtTag.StringTag("chat.type.text"))
                    .put("parameters", params);
            NbtTag.CompoundTag narr = new NbtTag.CompoundTag()
                    .put("translation_key", new NbtTag.StringTag("chat.type.text.narrate"))
                    .put("parameters", params);
            tag.put("chat", chat).put("narration", narr);
        }
        return tag.toAnonymousBytes();
    }

    /** Пакет 0x0D (CONFIGURATION clientbound): Update Tags (пустой валидный набор). */
    public static PacketBuffer buildUpdateTags() {
        return PacketBuffer.borrowScratch().writeVarInt(0);
    }

    /** Network anonymous NBT компонент текста для System Chat (0x73) и Disconnect (1.21.4). */
    public static byte[] encodeTextComponentNbt(String text) throws IOException {
        NbtTag.CompoundTag root = new NbtTag.CompoundTag()
                .put("text", new NbtTag.StringTag(text));
        return root.toAnonymousBytes();
    }

    /** Пакет 0x11 (PLAY clientbound): дерево команд Brigadier с аргументами для автодополнения Tab. */
    public static PacketBuffer buildDeclareCommands(String[] commands) {
        PacketBuffer buf = PacketBuffer.borrowScratch();
        // Node 0: root
        // Nodes 1..N: literals
        // Nodes N+1..2N: greedy string argument node ("args") for each command
        int n = commands.length;
        buf.writeVarInt(1 + n * 2);

        // Node 0: root
        buf.writeByte(0x00);
        buf.writeVarInt(n);
        for (int i = 1; i <= n; i++) {
            buf.writeVarInt(i);
        }

        // Literal nodes 1..N (executable=0x04 | LITERAL=0x01 => 0x05)
        for (int i = 0; i < n; i++) {
            buf.writeByte(0x05);
            buf.writeVarInt(1); // child: argument node
            buf.writeVarInt(1 + n + i);
            buf.writeString(commands[i]);
        }

        // Argument nodes N+1..2N (executable=0x04 | ARGUMENT=0x02 => 0x06), parser: brigadier:string (5), behavior=2 (greedy)
        for (int i = 0; i < n; i++) {
            buf.writeByte(0x06);
            buf.writeVarInt(0);
            buf.writeString("args");
            buf.writeVarInt(5); // brigadier:string parser ID (1.21.4)
            buf.writeByte(2);   // GREEDY_PHRASE
        }

        buf.writeVarInt(0); // rootIndex
        return buf;
    }
}
`,
  },
  {
    id: 'chunk-world',
    path: 'src/main/java/dev/kvant/world/ChunkWorld.java',
    name: 'ChunkWorld.java',
    category: 'world',
    language: 'java',
    summary: 'Полноценный 3D-мир (Y=-64..319): связывает PalettedChunk, NoiseWorldGen, SharedChunkCache, WavefrontLight3D, RegionFileStore и кодирует настоящий Chunk Data and Update Light (0x28) формата 1.21.4.',
    content: `package dev.kvant.world;

import dev.kvant.nbt.NbtTag;
import dev.kvant.protocol.PacketBuffer;
import dev.kvant.protocol.SharedChunkCache;
import dev.kvant.protocol.VanillaRegistries;
import dev.kvant.protocol.VarInt;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.util.Arrays;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * ChunkWorld — живой 3D-мир Minecraft 1.21.4 (протокол 769).
 * Связывает воедино:
 *  - NoiseWorldGen (генерация рельефа с верными ID блоков 1.21.4),
 *  - PalettedChunk[24] (секции Y = -64..319 с битовой упаковкой long[]),
 *  - SharedChunkCache (кэш готовых пакетов на версию чанка),
 *  - WavefrontLight3D (4-битный свет для освещения при изменении блоков),
 *  - RegionFileStore (сохранение грязных чанков в Anvil .mca).
 */
public final class ChunkWorld {
    public static final int MIN_Y = -64;
    public static final int HEIGHT = 384;
    public static final int SECTION_COUNT = 24; // -4..19
    public static final int MIN_SECTION_Y = -4;

    private static final byte[] FULL_SKY_LIGHT = new byte[2048];
    private static final byte[] EMPTY_LIGHT = new byte[2048];

    static {
        Arrays.fill(FULL_SKY_LIGHT, (byte) 0xFF);
    }

    private final NoiseWorldGen generator;
    private final RegionFileStore regionStore;
    private final SharedChunkCache encodedCache = new SharedChunkCache();
    private final ThreadLocal<WavefrontLight3D> lightSolver = ThreadLocal.withInitial(WavefrontLight3D::new);
    private final Map<Long, WorldChunk> chunks = new ConcurrentHashMap<>();
    private final AtomicLong lightUpdates = new AtomicLong();
    private final AtomicLong blockEdits = new AtomicLong();
    private final AtomicLong loadedFromDisk = new AtomicLong();
    private final AtomicLong unloadedChunks = new AtomicLong();

    public ChunkWorld(long seed, RegionFileStore regionStore) {
        this.generator = new NoiseWorldGen(seed);
        this.regionStore = regionStore;
    }

    public static long packKey(int cx, int cz) {
        return (((long) cx) << 32) | (cz & 0xFFFFFFFFL);
    }

    public int sampleSpawnY(int wx, int wz) {
        int top = generator.sampleHeight(wx, wz);
        return Math.max(NoiseWorldGen.SEA_LEVEL + 1, top + 1);
    }

    public WorldChunk getOrLoadChunk(int cx, int cz) {
        long key = packKey(cx, cz);
        WorldChunk existing = chunks.get(key);
        if (existing != null) return existing;

        WorldChunk created = null;
        byte[] saved = regionStore.readChunk(cx, cz);
        if (saved != null && saved.length > 0) {
            created = deserializeChunkNbtBytes(cx, cz, saved);
            if (created != null) {
                loadedFromDisk.incrementAndGet();
            }
        }
        if (created == null) {
            created = new WorldChunk(cx, cz);
            for (int i = 0; i < SECTION_COUNT; i++) {
                created.sections[i] = generator.generateSection(cx, MIN_SECTION_Y + i, cz);
            }
            created.recomputeHeightmap();
        }
        WorldChunk prev = chunks.putIfAbsent(key, created);
        return prev != null ? prev : created;
    }

    public int getBlock(int wx, int wy, int wz) {
        if (wy < MIN_Y || wy >= MIN_Y + HEIGHT) return 0;
        WorldChunk chunk = getOrLoadChunk(wx >> 4, wz >> 4);
        int sIdx = (wy - MIN_Y) >> 4;
        return chunk.sections[sIdx].get(wx & 15, wy & 15, wz & 15);
    }

    public boolean setBlock(int wx, int wy, int wz, int blockState) {
        if (wy < MIN_Y || wy >= MIN_Y + HEIGHT) return false;
        int cx = wx >> 4;
        int cz = wz >> 4;
        WorldChunk chunk = getOrLoadChunk(cx, cz);
        int lx = wx & 15;
        int ly = wy & 15;
        int lz = wz & 15;
        int sIdx = (wy - MIN_Y) >> 4;
        synchronized (chunk) {
            int prev = chunk.sections[sIdx].get(lx, ly, lz);
            if (prev == blockState) return false;
            chunk.sections[sIdx].set(lx, ly, lz, blockState);
            chunk.version++;
            chunk.dirty = true;
            chunk.cachedWirePacket = null;
            chunk.recomputeHeightmapColumn(lx, lz);
        }
        encodedCache.evict(cx, cz);
        // Пересчёт локального 3D-света через потокобезопасный ThreadLocal WavefrontLight3D
        int emit = ItemCatalog.emitLight(blockState);
        int lvl = emit > 0 ? emit : (blockState == NoiseWorldGen.BLOCK_AIR ? 14 : 0);
        lightUpdates.addAndGet(lightSolver.get().solveZeroAlloc(lx, ly, lz, lvl));
        blockEdits.incrementAndGet();
        return true;
    }

    /** Кодирует полный пакет Chunk Data and Update Light (0x28) в точном формате Minecraft 1.21.4 (769). */
    public byte[] buildChunkPacketBody(int cx, int cz) throws IOException {
        WorldChunk chunk = getOrLoadChunk(cx, cz);
        byte[] cached = chunk.cachedWirePacket;
        if (cached != null) return cached;

        synchronized (chunk) {
            if (chunk.cachedWirePacket != null) return chunk.cachedWirePacket;

            PacketBuffer out = PacketBuffer.borrowScratch();
            out.writeInt(cx);
            out.writeInt(cz);

            // Heightmaps (network anonymous NBT compound)
            NbtTag.CompoundTag heightmaps = new NbtTag.CompoundTag()
                    .put("MOTION_BLOCKING", new NbtTag.LongArrayTag(chunk.motionBlocking));
            out.writeBytes(heightmaps.toAnonymousBytes());

            // Chunk sections data buffer (VarInt byte length + 24 sections)
            PacketBuffer sectionsBuf = new PacketBuffer(ByteBuffer.allocate(64 * 1024));
            for (int i = 0; i < SECTION_COUNT; i++) {
                writeSection(sectionsBuf, chunk.sections[i], cx, cz);
            }
            byte[] sectionsBytes = sectionsBuf.toByteArray();
            out.writeVarInt(sectionsBytes.length);
            out.writeBytes(sectionsBytes);

            // Block entities (count = 0)
            out.writeVarInt(0);

            // Реальный расчёт 3D sky light (прозрачность блоков) и block light (факелы/лампа/лава)
            byte[][] skyArrays = computeSkyLightArrays(chunk);
            byte[][] blockArrays = computeBlockLightArrays(chunk);

            long skyMask = 0L;
            long emptySkyMask = 0L;
            int skyCount = 0;
            for (int i = 0; i < SECTION_COUNT + 2; i++) {
                if (skyArrays[i] != null) {
                    skyMask |= (1L << i);
                    skyCount++;
                } else {
                    emptySkyMask |= (1L << i);
                }
            }

            long blockMask = 0L;
            long emptyBlockMask = 0L;
            int blockCount = 0;
            for (int i = 0; i < SECTION_COUNT + 2; i++) {
                if (blockArrays[i] != null) {
                    blockMask |= (1L << i);
                    blockCount++;
                } else {
                    emptyBlockMask |= (1L << i);
                }
            }

            writeSingleLongBitSet(out, skyMask);
            writeSingleLongBitSet(out, blockMask);
            writeSingleLongBitSet(out, emptySkyMask);
            writeSingleLongBitSet(out, emptyBlockMask);

            out.writeVarInt(skyCount);
            for (int i = 0; i < SECTION_COUNT + 2; i++) {
                if (skyArrays[i] != null) {
                    out.writeVarInt(2048);
                    out.writeBytes(skyArrays[i]);
                }
            }

            out.writeVarInt(blockCount);
            for (int i = 0; i < SECTION_COUNT + 2; i++) {
                if (blockArrays[i] != null) {
                    out.writeVarInt(2048);
                    out.writeBytes(blockArrays[i]);
                }
            }

            byte[] packetBody = out.toByteArray();
            chunk.cachedWirePacket = packetBody;
            return packetBody;
        }
    }

    /**
     * Возвращает готовый сетевой кадр пакета Chunk Data and Update Light (0x28),
     * сжатый ровно 1 раз на версию чанка через SharedChunkCache для всех зрителей.
     */
    public byte[] buildChunkWireFrame(int cx, int cz, int compressionThreshold) throws IOException {
        WorldChunk chunk = getOrLoadChunk(cx, cz);
        int version;
        byte[] body;
        synchronized (chunk) {
            if (chunk.cachedWirePacket == null) {
                buildChunkPacketBody(cx, cz);
            }
            version = chunk.version;
            body = chunk.cachedWirePacket;
        }
        if (compressionThreshold < 0) {
            int payloadLen = VarInt.sizeOf(0x28) + body.length;
            PacketBuffer frame = PacketBuffer.borrowScratch();
            frame.writeVarInt(payloadLen).writeVarInt(0x28).writeBytes(body);
            return frame.toByteArray();
        }
        int uncompressedLen = VarInt.sizeOf(0x28) + body.length;
        if (uncompressedLen < compressionThreshold) {
            PacketBuffer frame = PacketBuffer.borrowScratch();
            frame.writeVarInt(1 + uncompressedLen).writeVarInt(0).writeVarInt(0x28).writeBytes(body);
            return frame.toByteArray();
        }
        // Сжатый payload (0x28 + body) не зависит от порога сжатия, ключуем по монотонной версии чанка
        byte[] compressed = encodedCache.getCached(cx, cz, version);
        if (compressed == null) {
            compressed = encodedCache.getOrEncode(cx, cz, version, buildChunkPayload(body));
        }
        PacketBuffer frame = PacketBuffer.borrowScratch();
        frame.writeVarInt(VarInt.sizeOf(uncompressedLen) + compressed.length);
        frame.writeVarInt(uncompressedLen);
        frame.writeBytes(compressed);
        return frame.toByteArray();
    }

    private static byte[] buildChunkPayload(byte[] body) {
        PacketBuffer payload = PacketBuffer.borrowScratch();
        payload.writeVarInt(0x28).writeBytes(body);
        return payload.toByteArray();
    }

    private static void writeSingleLongBitSet(PacketBuffer out, long mask) {
        if (mask == 0L) {
            out.writeVarInt(0);
        } else {
            out.writeVarInt(1);
            out.writeLong(mask);
        }
    }

    private static final class BlockLightScratch {
        final int[] qx = new int[4096];
        final int[] qy = new int[4096];
        final int[] qz = new int[4096];
        final int[] ql = new int[4096];
    }

    private static final ThreadLocal<BlockLightScratch> BLOCK_LIGHT_SCRATCH =
            ThreadLocal.withInitial(BlockLightScratch::new);

    /** Вычисляет реальный column-based Sky Light (15 под открытым небом, 0 глубоко под землёй) с ранним выходом при sky == 0. */
    private static byte[][] computeSkyLightArrays(WorldChunk chunk) {
        byte[][] out = new byte[SECTION_COUNT + 2][];
        out[SECTION_COUNT + 1] = FULL_SKY_LIGHT; // секция над миром всегда светлая
        for (int lz = 0; lz < 16; lz++) {
            for (int lx = 0; lx < 16; lx++) {
                int sky = 15;
                for (int sIdx = SECTION_COUNT - 1; sIdx >= 0 && sky > 0; sIdx--) {
                    PalettedChunk sec = chunk.sections[sIdx];
                    if (sec.isSingleValue()) {
                        if (ItemCatalog.isTransparent(sec.getSingleValue())) {
                            byte[] arr = out[sIdx + 1];
                            if (arr == null) { arr = new byte[2048]; out[sIdx + 1] = arr; }
                            for (int ly = 15; ly >= 0; ly--) setNibble(arr, lx, ly, lz, sky);
                        } else {
                            // Непрозрачная однородная секция мгновенно гасит весь остаток солнечного света
                            int steps = Math.min(16, (sky + 4) / 5);
                            for (int ly = 15; ly > 15 - steps && sky > 0; ly--) {
                                sky = Math.max(0, sky - 5);
                                if (sky > 0) {
                                    byte[] arr = out[sIdx + 1];
                                    if (arr == null) { arr = new byte[2048]; out[sIdx + 1] = arr; }
                                    setNibble(arr, lx, ly, lz, sky);
                                }
                            }
                            sky = 0;
                        }
                        continue;
                    }
                    for (int ly = 15; ly >= 0 && sky > 0; ly--) {
                        int state = sec.get(lx, ly, lz);
                        if (!ItemCatalog.isTransparent(state)) {
                            sky = Math.max(0, sky - 5);
                        }
                        if (sky > 0) {
                            byte[] arr = out[sIdx + 1];
                            if (arr == null) { arr = new byte[2048]; out[sIdx + 1] = arr; }
                            setNibble(arr, lx, ly, lz, sky);
                        }
                    }
                }
            }
        }
        return out;
    }

    /** Проверяет за O(paletteSize) наличие излучающих блоков в секции вместо скана всех 4096 блоков. */
    private static boolean mayEmitLight(PalettedChunk sec) {
        if (sec.isSingleValue()) {
            return ItemCatalog.emitLight(sec.getSingleValue()) > 0;
        }
        if (sec.isDirect()) {
            return true;
        }
        int pSize = sec.getPaletteSize();
        for (int i = 0; i < pSize; i++) {
            if (ItemCatalog.emitLight(sec.getPaletteAt(i)) > 0) {
                return true;
            }
        }
        return false;
    }

    /** Вычисляет реальный 3D Block Light BFS для факелов, ламп, светящегося камня и лавы (ThreadLocal, O(paletteSize) fast-skip). */
    private static byte[][] computeBlockLightArrays(WorldChunk chunk) {
        byte[][] out = new byte[SECTION_COUNT + 2][];
        BlockLightScratch scratch = BLOCK_LIGHT_SCRATCH.get();
        int[] qx = scratch.qx;
        int[] qy = scratch.qy;
        int[] qz = scratch.qz;
        int[] ql = scratch.ql;

        for (int sIdx = 0; sIdx < SECTION_COUNT; sIdx++) {
            PalettedChunk sec = chunk.sections[sIdx];
            if (!mayEmitLight(sec)) continue;
            int head = 0, tail = 0;
            byte[] arr = null;
            for (int ly = 0; ly < 16; ly++) {
                for (int lz = 0; lz < 16; lz++) {
                    for (int lx = 0; lx < 16; lx++) {
                        int emit = ItemCatalog.emitLight(sec.get(lx, ly, lz));
                        if (emit > 0) {
                            if (arr == null) arr = new byte[2048];
                            if (emit > getNibble(arr, lx, ly, lz)) {
                                setNibble(arr, lx, ly, lz, emit);
                                if (tail < qx.length) {
                                    qx[tail] = lx; qy[tail] = ly; qz[tail] = lz; ql[tail] = emit;
                                    tail++;
                                }
                            }
                        }
                    }
                }
            }
            if (arr == null) continue;
            while (head < tail) {
                int x = qx[head], y = qy[head], z = qz[head], lvl = ql[head];
                head++;
                if (lvl <= 1) continue;
                int next = lvl - 1;
                if (x > 0 && next > getNibble(arr, x - 1, y, z) && ItemCatalog.isTransparent(sec.get(x - 1, y, z))) {
                    setNibble(arr, x - 1, y, z, next);
                    if (tail < qx.length) { qx[tail] = x - 1; qy[tail] = y; qz[tail] = z; ql[tail] = next; tail++; }
                }
                if (x < 15 && next > getNibble(arr, x + 1, y, z) && ItemCatalog.isTransparent(sec.get(x + 1, y, z))) {
                    setNibble(arr, x + 1, y, z, next);
                    if (tail < qx.length) { qx[tail] = x + 1; qy[tail] = y; qz[tail] = z; ql[tail] = next; tail++; }
                }
                if (y > 0 && next > getNibble(arr, x, y - 1, z) && ItemCatalog.isTransparent(sec.get(x, y - 1, z))) {
                    setNibble(arr, x, y - 1, z, next);
                    if (tail < qx.length) { qx[tail] = x; qy[tail] = y - 1; qz[tail] = z; ql[tail] = next; tail++; }
                }
                if (y < 15 && next > getNibble(arr, x, y + 1, z) && ItemCatalog.isTransparent(sec.get(x, y + 1, z))) {
                    setNibble(arr, x, y + 1, z, next);
                    if (tail < qx.length) { qx[tail] = x; qy[tail] = y + 1; qz[tail] = z; ql[tail] = next; tail++; }
                }
                if (z > 0 && next > getNibble(arr, x, y, z - 1) && ItemCatalog.isTransparent(sec.get(x, y, z - 1))) {
                    setNibble(arr, x, y, z - 1, next);
                    if (tail < qx.length) { qx[tail] = x; qy[tail] = y; qz[tail] = z - 1; ql[tail] = next; tail++; }
                }
                if (z < 15 && next > getNibble(arr, x, y, z + 1) && ItemCatalog.isTransparent(sec.get(x, y, z + 1))) {
                    setNibble(arr, x, y, z + 1, next);
                    if (tail < qx.length) { qx[tail] = x; qy[tail] = y; qz[tail] = z + 1; ql[tail] = next; tail++; }
                }
            }
            out[sIdx + 1] = arr;
        }
        return out;
    }

    private static int getNibble(byte[] arr, int x, int y, int z) {
        int idx = ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);
        int b = arr[idx >> 1] & 0xFF;
        return ((idx & 1) == 0) ? (b & 0x0F) : ((b >>> 4) & 0x0F);
    }

    private static void setNibble(byte[] arr, int x, int y, int z, int val) {
        int idx = ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);
        int byteIdx = idx >> 1;
        int cur = arr[byteIdx] & 0xFF;
        if ((idx & 1) == 0) {
            arr[byteIdx] = (byte) ((cur & 0xF0) | (val & 0x0F));
        } else {
            arr[byteIdx] = (byte) ((cur & 0x0F) | ((val & 0x0F) << 4));
        }
    }

    private static void writeSection(PacketBuffer out, PalettedChunk sec, int cx, int cz) {
        out.writeShort(sec.getNonAirCount());

        // Block states PalettedContainer (single / indirect / direct 15-bit)
        if (sec.isSingleValue()) {
            out.writeByte(0); // bits per entry = 0 (single value)
            out.writeVarInt(sec.getSingleValue());
            out.writeVarInt(0); // data array length = 0
        } else if (sec.isDirect()) {
            out.writeByte(PalettedChunk.DIRECT_BITS_PER_ENTRY); // 15 bits = global palette (no palette list on wire)
            long[] data = sec.getDataLongs();
            out.writeVarInt(data.length);
            for (long v : data) {
                out.writeLong(v);
            }
        } else {
            int bpe = Math.max(4, sec.getBitsPerEntry());
            int pSize = sec.getPaletteSize();
            out.writeByte(bpe);
            out.writeVarInt(pSize);
            for (int i = 0; i < pSize; i++) {
                out.writeVarInt(sec.getPaletteAt(i));
            }
            long[] data = sec.getDataLongs();
            out.writeVarInt(data.length);
            for (long v : data) {
                out.writeLong(v);
            }
        }

        // Biomes PalettedContainer (single-value: plains=40 or ocean=35)
        int biomeId = ((Math.abs(cx) + Math.abs(cz)) > 24)
                ? VanillaRegistries.BIOME_OCEAN_INDEX
                : VanillaRegistries.BIOME_PLAINS_INDEX;
        out.writeByte(0);
        out.writeVarInt(biomeId);
        out.writeVarInt(0);
    }

    private byte[] serializeChunkNbtBytes(WorldChunk chunk) {
        try {
            NbtTag.ListTag sectionsList = new NbtTag.ListTag(NbtTag.TAG_COMPOUND);
            synchronized (chunk) {
                for (int i = 0; i < SECTION_COUNT; i++) {
                    PalettedChunk sec = chunk.sections[i];
                    NbtTag.CompoundTag secTag = new NbtTag.CompoundTag()
                            .put("Y", new NbtTag.ByteTag((byte) (MIN_SECTION_Y + i)));
                    if (sec.isSingleValue()) {
                        secTag.put("mode", new NbtTag.ByteTag((byte) 0))
                                .put("single", new NbtTag.IntTag(sec.getSingleValue()));
                    } else if (sec.isDirect()) {
                        secTag.put("mode", new NbtTag.ByteTag((byte) 2))
                                .put("bpe", new NbtTag.ByteTag((byte) PalettedChunk.DIRECT_BITS_PER_ENTRY))
                                .put("data", new NbtTag.LongArrayTag(sec.getDataLongs().clone()));
                    } else {
                        NbtTag.ListTag paletteList = new NbtTag.ListTag(NbtTag.TAG_INT);
                        int pSize = sec.getPaletteSize();
                        for (int p = 0; p < pSize; p++) {
                            paletteList.add(new NbtTag.IntTag(sec.getPaletteAt(p)));
                        }
                        secTag.put("mode", new NbtTag.ByteTag((byte) 1))
                                .put("bpe", new NbtTag.ByteTag((byte) sec.getBitsPerEntry()))
                                .put("palette", paletteList)
                                .put("data", new NbtTag.LongArrayTag(sec.getDataLongs().clone()));
                    }
                    sectionsList.add(secTag);
                }
            }
            NbtTag.CompoundTag root = new NbtTag.CompoundTag()
                    .put("DataVersion", new NbtTag.IntTag(4189)) // 1.21.4 DataVersion
                    .put("xPos", new NbtTag.IntTag(chunk.cx))
                    .put("zPos", new NbtTag.IntTag(chunk.cz))
                    .put("yPos", new NbtTag.IntTag(MIN_SECTION_Y))
                    .put("Status", new NbtTag.StringTag("minecraft:full"))
                    .put("Version", new NbtTag.IntTag(chunk.version))
                    .put("sections", sectionsList);
            return root.toAnonymousBytes();
        } catch (IOException ex) {
            return new byte[0];
        }
    }

    private WorldChunk deserializeChunkNbtBytes(int cx, int cz, byte[] rawNbt) {
        try {
            NbtTag.CompoundTag root = NbtTag.CompoundTag.readAnonymousBytes(rawNbt);
            if (!(root.entries.get("sections") instanceof NbtTag.ListTag sectionsList)) {
                return null;
            }
            WorldChunk chunk = new WorldChunk(cx, cz);
            if (root.entries.get("Version") instanceof NbtTag.IntTag verTag) {
                chunk.version = Math.max(1, verTag.value());
            }
            int loadedSections = 0;
            for (NbtTag item : sectionsList.items) {
                if (!(item instanceof NbtTag.CompoundTag secTag)) continue;
                if (!(secTag.entries.get("Y") instanceof NbtTag.ByteTag yTag)) continue;
                int sIdx = yTag.value() - MIN_SECTION_Y;
                if (sIdx < 0 || sIdx >= SECTION_COUNT) continue;
                int mode = (secTag.entries.get("mode") instanceof NbtTag.ByteTag mTag) ? mTag.value() : 0;
                if (mode == 0) {
                    int single = (secTag.entries.get("single") instanceof NbtTag.IntTag sTag) ? sTag.value() : 0;
                    chunk.sections[sIdx] = PalettedChunk.fromSerialized(0, single, 0, null, null);
                } else if (mode == 2) {
                    long[] data = (secTag.entries.get("data") instanceof NbtTag.LongArrayTag dTag) ? dTag.value() : null;
                    chunk.sections[sIdx] = PalettedChunk.fromSerialized(2, 0, PalettedChunk.DIRECT_BITS_PER_ENTRY, null, data);
                } else {
                    int bpe = (secTag.entries.get("bpe") instanceof NbtTag.ByteTag bTag) ? bTag.value() : 4;
                    int[] palette = null;
                    if (secTag.entries.get("palette") instanceof NbtTag.ListTag pList) {
                        palette = new int[pList.items.size()];
                        for (int p = 0; p < pList.items.size(); p++) {
                            if (pList.items.get(p) instanceof NbtTag.IntTag iTag) {
                                palette[p] = iTag.value();
                            }
                        }
                    }
                    long[] data = (secTag.entries.get("data") instanceof NbtTag.LongArrayTag dTag) ? dTag.value() : null;
                    chunk.sections[sIdx] = PalettedChunk.fromSerialized(1, 0, bpe, palette, data);
                }
                loadedSections++;
            }
            if (loadedSections != SECTION_COUNT) {
                return null;
            }
            chunk.recomputeHeightmap();
            return chunk;
        } catch (IOException ex) {
            return null;
        }
    }

    private record ChunkSnapshot(int version, byte[] bytes) {}

    private ChunkSnapshot snapshotChunk(WorldChunk chunk) {
        synchronized (chunk) {
            return new ChunkSnapshot(chunk.version, serializeChunkNbtBytes(chunk));
        }
    }

    public int flushDirtyChunks() {
        for (WorldChunk c : chunks.values()) {
            if (c.dirty) {
                ChunkSnapshot snap = snapshotChunk(c);
                if (snap.bytes().length > 0) {
                    synchronized (c) {
                        if (c.version == snap.version()) {
                            c.dirty = false;
                        }
                    }
                    regionStore.markDirty(c.cx, c.cz, snap.bytes());
                }
            }
        }
        return regionStore.flushAllSync();
    }

    /** Выгружает неактивные чанки из ОЗУ, предварительно сохраняя грязные в .mca без гонки dirty/remove. */
    public int unloadInactiveChunks(java.util.Set<Long> keepKeys) {
        int removed = 0;
        for (Map.Entry<Long, WorldChunk> e : chunks.entrySet()) {
            if (keepKeys.contains(e.getKey())) continue;
            WorldChunk c = e.getValue();
            if (c.dirty) {
                ChunkSnapshot snap = snapshotChunk(c);
                if (snap.bytes().length > 0) {
                    synchronized (c) {
                        if (c.version == snap.version()) {
                            c.dirty = false;
                        }
                    }
                    regionStore.markDirty(c.cx, c.cz, snap.bytes());
                }
            }
            synchronized (c) {
                if (!c.dirty && chunks.remove(e.getKey(), c)) {
                    encodedCache.evict(c.cx, c.cz);
                    removed++;
                }
            }
        }
        if (removed > 0) {
            regionStore.flushAllSync();
            unloadedChunks.addAndGet(removed);
        }
        return removed;
    }

    public int getLoadedChunkCount() { return chunks.size(); }
    public long getCacheHits() { return encodedCache.cacheHits; }
    public long getLightUpdates() { return lightUpdates.get(); }
    public long getBlockEdits() { return blockEdits.get(); }
    public long getLoadedFromDisk() { return loadedFromDisk.get(); }
    public long getUnloadedChunks() { return unloadedChunks.get(); }

    public static final class WorldChunk {
        public final int cx;
        public final int cz;
        public final PalettedChunk[] sections = new PalettedChunk[SECTION_COUNT];
        public final long[] motionBlocking = new long[37]; // 256 cols x 9 bits, 7 per long
        public volatile int version = 1;
        public volatile boolean dirty = false;
        public volatile byte[] cachedWirePacket;

        WorldChunk(int cx, int cz) {
            this.cx = cx;
            this.cz = cz;
        }

        public void recomputeHeightmap() {
            Arrays.fill(motionBlocking, 0L);
            for (int lz = 0; lz < 16; lz++) {
                for (int lx = 0; lx < 16; lx++) {
                    recomputeHeightmapColumn(lx, lz);
                }
            }
        }

        public void recomputeHeightmapColumn(int lx, int lz) {
            int maxHeight = 0;
            outer:
            for (int sIdx = SECTION_COUNT - 1; sIdx >= 0; sIdx--) {
                PalettedChunk sec = sections[sIdx];
                if (sec.getNonAirCount() == 0) continue;
                for (int ly = 15; ly >= 0; ly--) {
                    int b = sec.get(lx, ly, lz);
                    if (b != NoiseWorldGen.BLOCK_AIR) {
                        maxHeight = (sIdx << 4) + ly + 1;
                        break outer;
                    }
                }
            }
            int colIdx = (lz << 4) | lx;
            int longIdx = colIdx / 7;
            int bitOffset = (colIdx % 7) * 9;
            long mask = 0x1FFL << bitOffset;
            motionBlocking[longIdx] = (motionBlocking[longIdx] & ~mask) | (((long) (maxHeight & 0x1FF)) << bitOffset);
        }
    }
}
`,
  },
];
