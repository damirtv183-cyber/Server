import type { JavaSourceFile } from './javaCoreSourcesA';

export const JAVA_SOURCES_PART_B: JavaSourceFile[] = [
  {
    id: 'paletted-chunk',
    path: 'src/main/java/dev/kvant/world/PalettedChunk.java',
    name: 'PalettedChunk.java',
    category: 'world',
    language: 'java',
    summary: 'Компактная секция чанка 16×16×16 с битовой упаковкой long[] и fast-path для однородных блоков.',
    content: `package dev.kvant.world;

import java.util.Arrays;

/**
 * Палитрная секция чанка (16x16x16 = 4096 блоков).
 * Режимы: single-value (~24 Б), indirect (4..8 бит, до 256 состояний) и direct (15 бит, глобальная палитра 1.21.4).
 */
public final class PalettedChunk {
    public static final int SECTION_VOLUME = 4096;
    public static final int MAX_INDIRECT_BITS = 8;
    public static final int DIRECT_BITS_PER_ENTRY = 15;

    private int singleValue;
    private boolean isSingleValue = true;
    private boolean isDirect = false;
    private int[] palette;
    private int paletteSize;
    private int bitsPerEntry;
    private long[] data;
    private int nonAirCount;

    public PalettedChunk(int initialBlockState) {
        this.singleValue = initialBlockState;
        this.nonAirCount = (initialBlockState == 0) ? 0 : SECTION_VOLUME;
    }

    /** Восстанавливает секцию из сохранённых данных NBT (single, indirect или direct). */
    public static PalettedChunk fromSerialized(int mode, int singleValue, int bitsPerEntry, int[] palette, long[] data) {
        if (mode == 0) {
            return new PalettedChunk(singleValue);
        }
        PalettedChunk sec = new PalettedChunk(0);
        sec.isSingleValue = false;
        if (mode == 2) {
            sec.isDirect = true;
            sec.bitsPerEntry = DIRECT_BITS_PER_ENTRY;
            sec.palette = null;
            sec.paletteSize = 0;
            sec.data = data != null ? data.clone() : new long[(SECTION_VOLUME + (64 / DIRECT_BITS_PER_ENTRY) - 1) / (64 / DIRECT_BITS_PER_ENTRY)];
        } else {
            sec.isDirect = false;
            sec.bitsPerEntry = Math.max(4, Math.min(MAX_INDIRECT_BITS, bitsPerEntry));
            sec.palette = palette != null ? palette.clone() : new int[]{0};
            sec.paletteSize = sec.palette.length;
            sec.data = data != null ? data.clone() : new long[(SECTION_VOLUME + (64 / sec.bitsPerEntry) - 1) / (64 / sec.bitsPerEntry)];
        }
        int nonAir = 0;
        int epl = 64 / sec.bitsPerEntry;
        long mask = (1L << sec.bitsPerEntry) - 1L;
        for (int i = 0; i < SECTION_VOLUME; i++) {
            int raw = (int) ((sec.data[i / epl] >>> ((i % epl) * sec.bitsPerEntry)) & mask);
            int state = sec.isDirect ? raw : (raw < sec.paletteSize ? sec.palette[raw] : 0);
            if (state != 0) nonAir++;
        }
        sec.nonAirCount = nonAir;
        return sec;
    }

    public int get(int x, int y, int z) {
        if (isSingleValue) {
            return singleValue;
        }
        int index = ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);
        int entriesPerLong = 64 / bitsPerEntry;
        int longIndex = index / entriesPerLong;
        int bitOffset = (index % entriesPerLong) * bitsPerEntry;
        long mask = (1L << bitsPerEntry) - 1L;
        int val = (int) ((data[longIndex] >>> bitOffset) & mask);
        return isDirect ? val : palette[val];
    }

    public void set(int x, int y, int z, int blockState) {
        int prev = get(x, y, z);
        if (prev == blockState) {
            return;
        }
        if (isSingleValue) {
            promoteToIndirect(blockState);
        }
        int encodedVal;
        if (isDirect) {
            encodedVal = blockState & ((1 << DIRECT_BITS_PER_ENTRY) - 1);
        } else {
            encodedVal = findOrAddPalette(blockState);
            if (isDirect) {
                encodedVal = blockState & ((1 << DIRECT_BITS_PER_ENTRY) - 1);
            }
        }
        int index = ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);
        int entriesPerLong = 64 / bitsPerEntry;
        int longIndex = index / entriesPerLong;
        int bitOffset = (index % entriesPerLong) * bitsPerEntry;
        long mask = (1L << bitsPerEntry) - 1L;
        data[longIndex] = (data[longIndex] & ~(mask << bitOffset)) | ((long) encodedVal << bitOffset);

        if (prev == 0 && blockState != 0) nonAirCount++;
        else if (prev != 0 && blockState == 0) nonAirCount--;
    }

    private void promoteToIndirect(int newValue) {
        this.isSingleValue = false;
        this.isDirect = false;
        this.bitsPerEntry = 4;
        this.palette = new int[16];
        this.palette[0] = singleValue;
        this.palette[1] = newValue;
        this.paletteSize = 2;
        int entriesPerLong = 64 / bitsPerEntry;
        this.data = new long[(SECTION_VOLUME + entriesPerLong - 1) / entriesPerLong];
    }

    private int findOrAddPalette(int blockState) {
        for (int i = 0; i < paletteSize; i++) {
            if (palette[i] == blockState) {
                return i;
            }
        }
        if (paletteSize == palette.length) {
            if (bitsPerEntry >= MAX_INDIRECT_BITS) {
                promoteToDirect();
                return blockState & ((1 << DIRECT_BITS_PER_ENTRY) - 1);
            }
            resize(bitsPerEntry + 1);
        }
        int idx = paletteSize++;
        palette[idx] = blockState;
        return idx;
    }

    private void promoteToDirect() {
        int oldBits = this.bitsPerEntry;
        long[] oldData = this.data;
        int[] oldPalette = this.palette;
        int oldEntriesPerLong = 64 / oldBits;
        long oldMask = (1L << oldBits) - 1L;

        int newBits = DIRECT_BITS_PER_ENTRY;
        int newEntriesPerLong = 64 / newBits;
        long newMask = (1L << newBits) - 1L;
        long[] newData = new long[(SECTION_VOLUME + newEntriesPerLong - 1) / newEntriesPerLong];
        for (int i = 0; i < SECTION_VOLUME; i++) {
            int pIdx = (int) ((oldData[i / oldEntriesPerLong] >>> ((i % oldEntriesPerLong) * oldBits)) & oldMask);
            long globalId = oldPalette[pIdx] & newMask;
            int targetIdx = i / newEntriesPerLong;
            int targetShift = (i % newEntriesPerLong) * newBits;
            newData[targetIdx] |= (globalId << targetShift);
        }
        this.isDirect = true;
        this.bitsPerEntry = newBits;
        this.palette = null;
        this.paletteSize = 0;
        this.data = newData;
    }

    private void resize(int newBits) {
        int oldBits = this.bitsPerEntry;
        long[] oldData = this.data;
        int oldEntriesPerLong = 64 / oldBits;
        long oldMask = (1L << oldBits) - 1L;

        int newEntriesPerLong = 64 / newBits;
        long[] newData = new long[(SECTION_VOLUME + newEntriesPerLong - 1) / newEntriesPerLong];
        for (int i = 0; i < SECTION_VOLUME; i++) {
            int val = (int) ((oldData[i / oldEntriesPerLong] >>> ((i % oldEntriesPerLong) * oldBits)) & oldMask);
            int targetIdx = i / newEntriesPerLong;
            int targetShift = (i % newEntriesPerLong) * newBits;
            newData[targetIdx] |= ((long) val << targetShift);
        }
        this.bitsPerEntry = newBits;
        this.palette = Arrays.copyOf(this.palette, 1 << newBits);
        this.data = newData;
    }

    public int estimateBytes() {
        if (isSingleValue) return 24;
        if (isDirect) return 24 + (data.length * 8);
        return 32 + (palette.length * 4) + (data.length * 8);
    }

    public int getNonAirCount() {
        return nonAirCount;
    }

    public boolean isSingleValue() {
        return isSingleValue;
    }

    public boolean isDirect() {
        return isDirect;
    }

    public int getSingleValue() {
        return singleValue;
    }

    public int getBitsPerEntry() {
        return bitsPerEntry;
    }

    public int getPaletteSize() {
        return paletteSize;
    }

    public int getPaletteAt(int idx) {
        return palette[idx];
    }

    public long[] getDataLongs() {
        return data;
    }
}
`,
  },
  {
    id: 'noise-world-gen',
    path: 'src/main/java/dev/kvant/world/NoiseWorldGen.java',
    name: 'NoiseWorldGen.java',
    category: 'world',
    language: 'java',
    summary: 'Детерминированный генератор террейна (равнины, холмы, вода, слои камня и земли) вне тик-потока.',
    content: `package dev.kvant.world;

/**
 * Сверхлёгкий процедурный генератор рельефа для KvantCore.
 * Работает полностью без блокировок в фоновом пуле потоков.
 */
public final class NoiseWorldGen {
    public static final int BLOCK_AIR = 0;
    public static final int BLOCK_STONE = 1;
    public static final int BLOCK_DEEPSLATE = 25918;
    public static final int BLOCK_GRASS = 9;
    public static final int BLOCK_DIRT = 10;
    public static final int BLOCK_COBBLESTONE = 14;
    public static final int BLOCK_OAK_PLANKS = 15;
    public static final int BLOCK_OAK_LOG = 137;
    public static final int BLOCK_OAK_LEAVES = 279;
    public static final int BLOCK_BEDROCK = 85; // 1.21.4 exact defaultState
    public static final int BLOCK_WATER = 86;   // 1.21.4 exact defaultState
    public static final int BLOCK_SAND = 118;
    public static final int BLOCK_COAL_ORE = 133;
    public static final int BLOCK_IRON_ORE = 131;
    public static final int BLOCK_GOLD_ORE = 129;
    public static final int BLOCK_DIAMOND_ORE = 4329;
    public static final int BLOCK_DEEPSLATE_IRON_ORE = 132;
    public static final int BLOCK_DEEPSLATE_DIAMOND_ORE = 4330;
    public static final int BLOCK_SHORT_GRASS = 2048;
    public static final int BLOCK_DANDELION = 2118;
    public static final int BLOCK_POPPY = 2120;
    public static final int SEA_LEVEL = 62;

    private final long seed;

    public NoiseWorldGen(long seed) {
        this.seed = seed;
    }

    public int sampleHeight(int worldX, int worldZ) {
        double n1 = valueNoise(worldX * 0.015, worldZ * 0.015);
        double n2 = valueNoise(worldX * 0.045, worldZ * 0.045) * 0.45;
        double n3 = valueNoise(worldX * 0.11, worldZ * 0.11) * 0.15;
        return (int) Math.round(66 + (n1 + n2 + n3) * 14.0);
    }

    public PalettedChunk generateSection(int chunkX, int sectionY, int chunkZ) {
        int baseY = sectionY * 16;
        if (baseY >= 112) {
            return new PalettedChunk(BLOCK_AIR);
        }
        PalettedChunk section = new PalettedChunk(BLOCK_AIR);
        for (int lx = 0; lx < 16; lx++) {
            for (int lz = 0; lz < 16; lz++) {
                int wx = (chunkX << 4) + lx;
                int wz = (chunkZ << 4) + lz;
                int topY = sampleHeight(wx, wz);
                boolean sandy = topY <= SEA_LEVEL + 1;
                double decRoll = hash01(wx * 3 + 7, wz * 5 - 11);

                for (int ly = 0; ly < 16; ly++) {
                    int wy = baseY + ly;
                    if (wy == -64) {
                        section.set(lx, ly, lz, BLOCK_BEDROCK);
                    } else if (wy < topY - 3) {
                        section.set(lx, ly, lz, pickStoneOrOre(wx, wy, wz));
                    } else if (wy < topY) {
                        section.set(lx, ly, lz, sandy ? BLOCK_SAND : BLOCK_DIRT);
                    } else if (wy == topY) {
                        if (topY < SEA_LEVEL) section.set(lx, ly, lz, BLOCK_SAND);
                        else if (sandy) section.set(lx, ly, lz, BLOCK_SAND);
                        else section.set(lx, ly, lz, BLOCK_GRASS);
                    } else if (wy <= SEA_LEVEL) {
                        section.set(lx, ly, lz, BLOCK_WATER);
                    } else if (wy == topY + 1 && topY > SEA_LEVEL + 1) {
                        if (decRoll > 0.96) section.set(lx, ly, lz, BLOCK_POPPY);
                        else if (decRoll > 0.92) section.set(lx, ly, lz, BLOCK_DANDELION);
                        else if (decRoll > 0.78) section.set(lx, ly, lz, BLOCK_SHORT_GRASS);
                    }
                }
            }
        }
        // Дубовые деревья (ствол + крона в пределах чанка, без пересечения границ)
        if (baseY >= 48 && baseY <= 96) {
            for (int tx = 2; tx <= 13; tx += 6) {
                for (int tz = 2; tz <= 13; tz += 6) {
                    int wx = (chunkX << 4) + tx;
                    int wz = (chunkZ << 4) + tz;
                    if (hash01(wx * 13 + 31, wz * 17 - 19) < 0.72) continue;
                    int topY = sampleHeight(wx, wz);
                    if (topY <= SEA_LEVEL + 1) continue;
                    int trunkH = 5;
                    for (int h = 1; h <= trunkH; h++) {
                        int wy = topY + h;
                        if (wy >= baseY && wy < baseY + 16) section.set(tx, wy - baseY, tz, BLOCK_OAK_LOG);
                    }
                    for (int dy = trunkH - 2; dy <= trunkH + 1; dy++) {
                        int wy = topY + dy;
                        if (wy < baseY || wy >= baseY + 16) continue;
                        int rad = (dy >= trunkH) ? 1 : 2;
                        for (int ox = -rad; ox <= rad; ox++) {
                            for (int oz = -rad; oz <= rad; oz++) {
                                if (ox == 0 && oz == 0 && dy < trunkH) continue;
                                if (Math.abs(ox) == rad && Math.abs(oz) == rad && dy >= trunkH + 1) continue;
                                section.set(tx + ox, wy - baseY, tz + oz, BLOCK_OAK_LEAVES);
                            }
                        }
                    }
                }
            }
        }
        return section;
    }

    private int pickStoneOrOre(int wx, int wy, int wz) {
        long h = seed ^ (wx * 73428767L) ^ (wy * 912931L) ^ (wz * 15485863L);
        h = (h ^ (h >>> 30)) * 0xbf58476d1ce4e5b9L;
        int roll = (int) ((h >>> 24) & 0x3FF); // 0..1023
        if (wy < 0) {
            if (roll < 3 && wy < -16) return BLOCK_DEEPSLATE_DIAMOND_ORE;
            if (roll < 14) return BLOCK_DEEPSLATE_IRON_ORE;
            return BLOCK_DEEPSLATE;
        }
        if (roll < 2 && wy < 16) return BLOCK_DIAMOND_ORE;
        if (roll < 8 && wy < 32) return BLOCK_GOLD_ORE;
        if (roll < 24 && wy < 56) return BLOCK_IRON_ORE;
        if (roll < 42) return BLOCK_COAL_ORE;
        return BLOCK_STONE;
    }

    private double hash01(int x, int z) {
        return (hash(x, z) + 1.0) * 0.5;
    }

    private double valueNoise(double x, double z) {
        int xi = (int) Math.floor(x);
        int zi = (int) Math.floor(z);
        double xf = x - xi;
        double zf = z - zi;
        double u = xf * xf * (3 - 2 * xf);
        double v = zf * zf * (3 - 2 * zf);

        double aa = hash(xi, zi);
        double ba = hash(xi + 1, zi);
        double ab = hash(xi, zi + 1);
        double bb = hash(xi + 1, zi + 1);

        double x1 = aa + u * (ba - aa);
        double x2 = ab + u * (bb - ab);
        return x1 + v * (x2 - x1);
    }

    private double hash(int x, int z) {
        long h = seed ^ (x * 341873128712L) ^ (z * 132897987541L);
        h = (h ^ (h >>> 30)) * 0xbf58476d1ce4e5b9L;
        h = (h ^ (h >>> 27)) * 0x94d049bb133111ebL;
        h = h ^ (h >>> 31);
        return ((h & 0xFFFFFFL) / (double) 0x7FFFFFL) - 1.0;
    }
}
`,
  },
  {
    id: 'region-file-store',
    path: 'src/main/java/dev/kvant/world/RegionFileStore.java',
    name: 'RegionFileStore.java',
    category: 'world',
    language: 'java',
    summary: 'Асинхронное Anvil-совместимое хранилище .mca с таблицей 4 КБ секторов и очередью грязных чанков.',
    content: `package dev.kvant.world;

import dev.kvant.protocol.ZlibCompression;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.zip.DataFormatException;
import java.util.zip.Inflater;

/**
 * Хранилище регионов формата Anvil (.mca) с чтением, записью и переиспользованием 4 КБ секторов.
 */
public final class RegionFileStore {
    private static final int SECTOR_BYTES = 4096;
    private final Path regionDir;
    private final Map<Long, byte[]> dirtyChunks = new ConcurrentHashMap<>();

    public RegionFileStore(Path regionDir) {
        this.regionDir = regionDir;
    }

    public static long packChunkKey(int chunkX, int chunkZ) {
        return (((long) chunkX) << 32) | (chunkZ & 0xFFFFFFFFL);
    }

    public void markDirty(int chunkX, int chunkZ, byte[] rawNbt) {
        dirtyChunks.put(packChunkKey(chunkX, chunkZ), rawNbt);
    }

    /** Читает сохранённый NBT-буфер чанка из памяти (если грязный) или из файла r.X.Z.mca. */
    public byte[] readChunk(int chunkX, int chunkZ) {
        long key = packChunkKey(chunkX, chunkZ);
        byte[] pending = dirtyChunks.get(key);
        if (pending != null) {
            return pending;
        }
        int regionX = chunkX >> 5;
        int regionZ = chunkZ >> 5;
        Path file = regionDir.resolve("r." + regionX + "." + regionZ + ".mca");
        if (!Files.exists(file)) {
            return null;
        }
        try {
            return readChunkRecord(file, chunkX & 31, chunkZ & 31);
        } catch (IOException | DataFormatException ex) {
            return null;
        }
    }

    private byte[] readChunkRecord(Path file, int localX, int localZ) throws IOException, DataFormatException {
        try (RandomAccessFile raf = new RandomAccessFile(file.toFile(), "r")) {
            if (raf.length() < SECTOR_BYTES * 2L) {
                return null;
            }
            int headerIndex = (localX + localZ * 32) * 4;
            raf.seek(headerIndex);
            int entry = raf.readInt();
            int startSector = entry >>> 8;
            int sectorCount = entry & 0xFF;
            if (startSector < 2 || sectorCount == 0) {
                return null;
            }
            long offset = (long) startSector * SECTOR_BYTES;
            if (offset + 5 > raf.length()) {
                return null;
            }
            raf.seek(offset);
            int storedLen = raf.readInt();
            if (storedLen <= 1 || offset + 4L + storedLen > raf.length()) {
                return null;
            }
            byte compressionType = raf.readByte();
            byte[] payload = new byte[storedLen - 1];
            raf.readFully(payload);
            if (compressionType == 2) {
                return inflateZlib(payload);
            }
            if (compressionType == 3) {
                return payload;
            }
            return null;
        }
    }

    private static byte[] inflateZlib(byte[] compressed) throws DataFormatException {
        Inflater inflater = new Inflater();
        try {
            inflater.setInput(compressed);
            ByteArrayOutputStream out = new ByteArrayOutputStream(Math.max(256, compressed.length * 3));
            byte[] buf = new byte[4096];
            while (!inflater.finished()) {
                int read = inflater.inflate(buf);
                if (read == 0) {
                    if (inflater.needsInput() || inflater.needsDictionary()) break;
                } else {
                    out.write(buf, 0, read);
                }
            }
            return out.toByteArray();
        } finally {
            inflater.end();
        }
    }

    public int flushAllSync() {
        if (dirtyChunks.isEmpty()) {
            return 0;
        }
        try {
            Files.createDirectories(regionDir);
        } catch (IOException ignored) {
            return 0;
        }
        int saved = 0;
        for (Map.Entry<Long, byte[]> entry : dirtyChunks.entrySet()) {
            long key = entry.getKey();
            int chunkX = (int) (key >> 32);
            int chunkZ = (int) key;
            int regionX = chunkX >> 5;
            int regionZ = chunkZ >> 5;
            Path file = regionDir.resolve("r." + regionX + "." + regionZ + ".mca");
            try {
                writeChunkRecord(file, chunkX & 31, chunkZ & 31, entry.getValue());
                dirtyChunks.remove(key, entry.getValue());
                saved++;
            } catch (IOException ignored) {
                // Повторная попытка при следующем сохранении
            }
        }
        return saved;
    }

    private synchronized void writeChunkRecord(Path file, int localX, int localZ, byte[] rawNbt) throws IOException {
        byte[] compressed = ZlibCompression.compress(rawNbt);
        int recordLen = compressed.length + 5;
        int sectorsNeeded = (recordLen + SECTOR_BYTES - 1) / SECTOR_BYTES;

        try (RandomAccessFile raf = new RandomAccessFile(file.toFile(), "rw")) {
            if (raf.length() < SECTOR_BYTES * 2L) {
                raf.setLength(SECTOR_BYTES * 2L);
            }
            int headerIndex = (localX + localZ * 32) * 4;
            raf.seek(headerIndex);
            int existingEntry = raf.readInt();
            int existingStart = existingEntry >>> 8;
            int existingCount = existingEntry & 0xFF;

            int startSector;
            if (existingStart >= 2 && existingCount >= sectorsNeeded) {
                startSector = existingStart;
            } else {
                long appendPos = raf.length();
                startSector = (int) ((appendPos + SECTOR_BYTES - 1) / SECTOR_BYTES);
            }

            raf.seek((long) startSector * SECTOR_BYTES);
            raf.writeInt(compressed.length + 1);
            raf.writeByte(2); // Zlib compression type (Anvil spec)
            raf.write(compressed);

            int pad = (sectorsNeeded * SECTOR_BYTES) - recordLen;
            if (pad > 0) {
                raf.write(new byte[pad]);
            }

            raf.seek(headerIndex);
            raf.writeInt((startSector << 8) | (sectorsNeeded & 0xFF));
            raf.seek(SECTOR_BYTES + headerIndex);
            raf.writeInt((int) (System.currentTimeMillis() / 1000L));
        }
    }
}
`,
  },
  {
    id: 'region-scheduler',
    path: 'src/main/java/dev/kvant/engine/RegionScheduler.java',
    name: 'RegionScheduler.java',
    category: 'engine',
    language: 'java',
    summary: 'Многопоточный lock-free планировщик тиков регионов с расчётом TPS, MSPT и Virtual Threads.',
    content: `package dev.kvant.engine;

import dev.kvant.config.ServerConfig;
import dev.kvant.mechanics.BitsetHopperGraph;
import dev.kvant.protocol.DeltaEntityTracker;
import dev.kvant.world.ChunkWorld;
import dev.kvant.world.RegionFileStore;
import dev.kvant.world.WavefrontLight3D;

import java.nio.ByteBuffer;
import java.util.Arrays;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Регион-многопоточный планировщик тиков (Folia+ архитектура):
 * - Work-stealing ForkJoinPool (asyncMode=true): простаивающие ядра автоматически помогают горячим регионам
 * - Настоящая миграция игроков и сущностей между регионами (исправлен баг утечки playerCount)
 * - Lock-free почтовые ящики (ConcurrentLinkedQueue<Runnable>) на каждый регион (0 блокировок Netty-потока)
 * - Независимый бюджет тика, per-region rolling TPS/MSPT, minRegionTPS и p95RegionMSPT
 */
public final class RegionScheduler {
    private final ServerConfig config;
    private final RegionFileStore store;
    private final ChunkWorld chunkWorld;
    private final ForkJoinPool workers;
    private final ScheduledExecutorService metronome;
    private final Map<Long, RegionState> regions = new ConcurrentHashMap<>();
    private final Map<UUID, EntityPos> players = new ConcurrentHashMap<>();
    private final SpatialHashGrid spatialGrid = new SpatialHashGrid(16);
    private final AtomicBoolean running = new AtomicBoolean(false);
    private final AtomicLong totalTicks = new AtomicLong();
    private final AtomicLong entitiesStepped = new AtomicLong();
    private final AtomicLong collisionPairsChecked = new AtomicLong();
    private final AtomicLong hopperTransfers = new AtomicLong();
    private final AtomicLong lightUpdatesProcessed = new AtomicLong();
    private final AtomicLong fluidUpdatesProcessed = new AtomicLong();
    private final AtomicLong deltaBytesEncoded = new AtomicLong();
    private final AtomicLong autoSavedChunks = new AtomicLong();
    private final AtomicLong regionMigrations = new AtomicLong();
    private final AtomicLong mailboxTasksExecuted = new AtomicLong();
    private final AtomicLong worldAge = new AtomicLong(0);
    private final AtomicLong dayTime = new AtomicLong(6000); // полдень
    private final AtomicLong unloadedRegions = new AtomicLong();
    private volatile boolean raining = false;
    private volatile boolean thundering = false;
    private volatile boolean timeTicking = true;

    private volatile double avgMspt = 0.0;
    private volatile double peakMspt = 0.0;
    private volatile double p95RegionMspt = 0.0;
    private double[] msptSamples = new double[16];
    private volatile double currentTps = 20.0;
    private volatile double minRegionTps = 20.0;

    public RegionScheduler(ServerConfig config, RegionFileStore store) {
        this(config, store, null);
    }

    public RegionScheduler(ServerConfig config, RegionFileStore store, ChunkWorld chunkWorld) {
        this.config = config;
        this.store = store;
        this.chunkWorld = chunkWorld;
        int parallelism = Math.max(1, config.regionThreads);
        // FIFO asyncMode=true: справедливое планирование без голодания дальних регионов
        this.workers = new ForkJoinPool(
                parallelism,
                pool -> {
                    ForkJoinWorkerThread t = ForkJoinPool.defaultForkJoinWorkerThreadFactory.newThread(pool);
                    t.setName("Kvant-Region-" + t.getPoolIndex());
                    return t;
                },
                null,
                true
        );
        this.metronome = Executors.newSingleThreadScheduledExecutor(Thread.ofPlatform().name("Kvant-Clock").factory());
    }

    public void start() {
        if (!running.compareAndSet(false, true)) return;
        metronome.scheduleAtFixedRate(this::runTickWave, 0, config.tickBudgetMs, TimeUnit.MILLISECONDS);
    }

    /** Выполняет произвольную задачу строго в потоке владеющего региона (аналог Folia RegionScheduler.execute). */
    public void scheduleAtRegion(double x, double z, Runnable task) {
        if (task == null) return;
        long key = regionKeyFor(x, z);
        while (true) {
            RegionState state = regions.computeIfAbsent(key, RegionState::new);
            state.mailbox.add(task);
            if (!state.unloaded) {
                state.lastActiveMs = System.currentTimeMillis();
                return;
            }
            // Регион успел выгрузиться — повторяем для нового экземпляра
            regions.remove(key, state);
        }
    }

    public void registerPlayer(UUID id, String name, double x, double y, double z) {
        long regionKey = regionKeyFor(x, z);
        EntityPos pos = new EntityPos(id, name, x, y, z, regionKey);
        players.put(id, pos);
        spatialGrid.insert(id, x, z);
        scheduleAtRegion(x, z, () -> {
            RegionState state = regions.get(regionKey);
            if (state == null || state.unloaded) return;
            state.playerCount++;
            int eid = state.nextEntityId++;
            state.playerSoaIds.put(id, eid);
            state.soaWorld.spawn(eid, x, y, z, 0.0, 0.0, 0.0, 20.0f);
        });
    }

    public void updatePlayerPos(UUID id, double x, double y, double z) {
        EntityPos prev = players.get(id);
        long newRegionKey = regionKeyFor(x, z);
        if (prev != null) {
            spatialGrid.remove(id, prev.x, prev.z);
        }
        String name = prev != null ? prev.name : "";
        players.put(id, new EntityPos(id, name, x, y, z, newRegionKey));
        spatialGrid.insert(id, x, z);
        int deltaSlot = id.hashCode() & 127;

        // Настоящая миграция игрока между регионами (освобождает SoA-слот в старом регионе)
        if (prev != null && prev.regionKey != newRegionKey) {
            RegionState oldState = regions.get(prev.regionKey);
            if (oldState != null && !oldState.unloaded) {
                oldState.mailbox.add(() -> {
                    if (oldState.playerCount > 0) oldState.playerCount--;
                    Integer oldEid = oldState.playerSoaIds.remove(id);
                    if (oldEid != null) oldState.soaWorld.removeById(oldEid);
                });
            }
            scheduleAtRegion(x, z, () -> {
                RegionState newState = regions.get(newRegionKey);
                if (newState == null || newState.unloaded) return;
                newState.playerCount++;
                Integer existingEid = newState.playerSoaIds.get(id);
                if (existingEid == null) {
                    int eid = newState.nextEntityId++;
                    newState.playerSoaIds.put(id, eid);
                    newState.soaWorld.spawn(eid, x, y, z, 0.0, 0.0, 0.0, 20.0f);
                }
                newState.deltaTracker.updatePos(deltaSlot, (float) x, (float) y, (float) z);
            });
            regionMigrations.incrementAndGet();
            return;
        }

        scheduleAtRegion(x, z, () -> {
            RegionState state = regions.get(newRegionKey);
            if (state != null && !state.unloaded) {
                state.deltaTracker.updatePos(deltaSlot, (float) x, (float) y, (float) z);
            }
        });
    }

    public void unregisterPlayer(UUID id) {
        EntityPos removed = players.remove(id);
        if (removed != null) {
            spatialGrid.remove(id, removed.x, removed.z);
            RegionState state = regions.get(removed.regionKey);
            if (state != null && !state.unloaded) {
                state.mailbox.add(() -> {
                    if (state.playerCount > 0) state.playerCount--;
                    Integer oldEid = state.playerSoaIds.remove(id);
                    if (oldEid != null) state.soaWorld.removeById(oldEid);
                });
            }
        }
    }

    public void queueLightUpdate(double x, double y, double z, int level) {
        int lx = ((int) Math.floor(x)) & 15;
        int ly = ((int) Math.floor(y)) & 15;
        int lz = ((int) Math.floor(z)) & 15;
        int clamped = Math.max(0, Math.min(15, level));
        scheduleAtRegion(x, z, () -> {
            RegionState state = regions.get(regionKeyFor(x, z));
            if (state != null) {
                state.pendingLightX = lx;
                state.pendingLightY = ly;
                state.pendingLightZ = lz;
                state.pendingLightLevel = clamped;
                state.lightDirty = true;
            }
        });
    }

    public void queueFluidUpdate(double x, double z) {
        scheduleAtRegion(x, z, () -> {
            RegionState state = regions.get(regionKeyFor(x, z));
            if (state != null) {
                state.fluidDirty = true;
            }
        });
    }

    private void runTickWave() {
        if (!running.get()) return;
        long startNs = System.nanoTime();
        long budgetNs = Math.max(10L, config.tickBudgetMs) * 1_000_000L;

        // Work-stealing запуск каждого готового региона независимо, без общего CountDownLatch
        for (RegionState region : regions.values()) {
            if (startNs < region.nextTickDeadlineNs) continue;
            if (region.ticking.compareAndSet(false, true)) {
                workers.execute(() -> {
                    try {
                        tickRegion(region, budgetNs);
                    } finally {
                        region.ticking.set(false);
                    }
                });
            }
        }

        long ticks = totalTicks.incrementAndGet();
        worldAge.incrementAndGet();
        if (timeTicking) {
            dayTime.updateAndGet(t -> (t + 1L) % 24_000L);
        }

        // Периодическая выгрузка неактивных чанков (каждые 200 тиков = 10 с)
        if (ticks % 200L == 0L && chunkWorld != null) {
            int r = Math.max(2, config.viewDistance) + 1;
            int side = r * 2 + 1;
            int expected = Math.max(16, players.size() * side * side);
            java.util.Set<Long> keep = new java.util.HashSet<>(expected * 2);
            for (EntityPos p : players.values()) {
                int pcx = ((int) Math.floor(p.x)) >> 4;
                int pcz = ((int) Math.floor(p.z)) >> 4;
                for (int dx = -r; dx <= r; dx++) {
                    for (int dz = -r; dz <= r; dz++) {
                        keep.add(ChunkWorld.packKey(pcx + dx, pcz + dz));
                    }
                }
            }
            if (!players.isEmpty()) {
                chunkWorld.unloadInactiveChunks(keep);
            }
            long nowMs = System.currentTimeMillis();
            regions.entrySet().removeIf(e -> {
                RegionState rs = e.getValue();
                if (rs.playerCount == 0 && rs.mailbox.isEmpty() && !rs.ticking.get() && (nowMs - rs.lastActiveMs) > 30_000L) {
                    rs.unloaded = true;
                    if (!rs.mailbox.isEmpty() || rs.ticking.get() || rs.playerCount > 0) {
                        rs.unloaded = false;
                        return false;
                    }
                    unloadedRegions.incrementAndGet();
                    return true;
                }
                return false;
            });
        }

        // Периодический сброс грязных чанков в Anvil .mca (каждые 600 тиков = 30 с)
        if (ticks % 600L == 0L) {
            int flushed = chunkWorld != null ? chunkWorld.flushDirtyChunks() : store.flushAllSync();
            if (flushed > 0) autoSavedChunks.addAndGet(flushed);
        }

        // Точный расчёт global / max / p95 MSPT без выделения массива на каждый тик
        int count = regions.size();
        double maxRegionMs = 0.0;
        double worstTps = 20.0;
        double p95 = 0.0;
        if (count > 0) {
            if (msptSamples.length < count) {
                msptSamples = new double[Math.max(count, msptSamples.length * 2)];
            }
            int n = 0;
            for (RegionState region : regions.values()) {
                double rms = region.lastDurationNs / 1_000_000.0;
                msptSamples[n++] = rms;
                if (rms > maxRegionMs) maxRegionMs = rms;
                if (region.rollingTps < worstTps) worstTps = region.rollingTps;
            }
            Arrays.sort(msptSamples, 0, n);
            p95 = msptSamples[Math.min(n - 1, Math.max(0, (int) Math.ceil(n * 0.95) - 1))];
        }
        long elapsedNs = System.nanoTime() - startNs;
        double mspt = Math.max(elapsedNs / 1_000_000.0, maxRegionMs);
        avgMspt = avgMspt == 0.0 ? mspt : (avgMspt * 0.90 + mspt * 0.10);
        peakMspt = Math.max(peakMspt * 0.98, mspt);
        p95RegionMspt = p95RegionMspt == 0.0 ? p95 : (p95RegionMspt * 0.85 + p95 * 0.15);
        minRegionTps = Math.min(20.0, worstTps);
        currentTps = Math.min(20.0, mspt <= 50.0 ? 20.0 : 1000.0 / mspt);
    }

    public long getWorldAge() { return worldAge.get(); }
    public long getDayTime() { return dayTime.get(); }
    public void setDayTime(long ticks) { dayTime.set(Math.floorMod(ticks, 24_000L)); }
    public boolean isRaining() { return raining; }
    public boolean isThundering() { return thundering; }
    public boolean isTimeTicking() { return timeTicking; }
    public void setWeather(boolean rain, boolean thunder) { this.raining = rain; this.thundering = thunder; }

    private void tickRegion(RegionState region, long budgetNs) {
        long t0 = System.nanoTime();
        region.ticks++;

        // 0. Lock-free разбор почтового ящика задач региона (выполняется строго на потоке владельце!)
        int drained = 0;
        Runnable task;
        while (drained < 512 && (task = region.mailbox.poll()) != null) {
            try {
                task.run();
            } catch (Throwable ignored) {
                // Изоляция ошибок внутри отдельной задачи региона
            }
            drained++;
        }
        if (drained > 0) {
            mailboxTasksExecuted.addAndGet(drained);
        }

        // 1. Физика сущностей в плоских массивах SoAEntityWorld
        if (region.soaWorld.size() > 0) {
            region.soaWorld.stepPhysics(0.08, 0.98, 62.0);
            entitiesStepped.addAndGet(region.soaWorld.size());
        }

        // 2. Коллизии broadphase (SweepAndPruneCollider)
        if (region.playerCount > 1) {
            collisionPairsChecked.addAndGet(region.collider.findPairs());
        }

        // 3. Дельта-кодирование изменений сущностей (DeltaEntityTracker)
        region.deltaScratch.clear();
        int written = region.deltaTracker.encodeSharedDelta(region.deltaScratch);
        if (written > 0) {
            deltaBytesEncoded.addAndGet(written);
        }

        // 4. Воронки на 64-битной маске слотов (BitsetHopperGraph) каждые 8 тиков
        if ((region.ticks & 7L) == 0L && region.hopperSrc.transferOneToBitset(region.hopperDst)) {
            hopperTransfers.incrementAndGet();
        }

        // 5. Очередь 3D-света (WavefrontLight3D)
        if (region.lightDirty) {
            region.lightDirty = false;
            lightUpdatesProcessed.addAndGet(region.light3D.solveZeroAlloc(
                    region.pendingLightX, region.pendingLightY, region.pendingLightZ, region.pendingLightLevel));
        }

        // 6. Плоская сетка жидкостей (FlatFluidAndBusEngine)
        if (region.fluidDirty) {
            region.fluidDirty = false;
            fluidUpdatesProcessed.addAndGet(FlatFluidAndBusEngine.runFlatFluid(16, region.fluidSolid, region.fluidLevel, 8, 8));
        }

        // 7. Обновление снимка ИИ/POI каждые 20 тиков (AsyncPoiAiEngine, double buffering)
        if ((region.ticks % 20L) == 0L && region.poiEngine != null) {
            region.poiEngine.recomputeBackBuffer(region.npcX, region.npcY, region.npcZ, region.npcX.length);
        }

        long durNs = System.nanoTime() - t0;
        double durMs = durNs / 1_000_000.0;
        region.lastDurationNs = durNs;
        region.lastActiveMs = System.currentTimeMillis();
        double instTps = Math.min(20.0, durMs <= 50.0 ? 20.0 : 1000.0 / durMs);
        region.rollingTps = region.rollingTps * 0.85 + instTps * 0.15;
        // Защита от лавины catch-up тиков при временной перегрузке региона
        region.nextTickDeadlineNs = Math.max(t0 + budgetNs, System.nanoTime() - budgetNs);
    }

    public static long regionKeyFor(double x, double z) {
        int rx = ((int) Math.floor(x)) >> 7;
        int rz = ((int) Math.floor(z)) >> 7;
        return (((long) rx) << 32) | (rz & 0xFFFFFFFFL);
    }

    public String formatRegionSummary() {
        int loadedChunks = chunkWorld != null ? chunkWorld.getLoadedChunkCount() : 0;
        long unloaded = chunkWorld != null ? chunkWorld.getUnloadedChunks() : 0;
        return String.format(
                "Регионов: %d (выгружено: %d) | Потоков FJP: %d | Игроков: %d | Миграций: %d | Задач: %d | minTPS: %.2f | p95: %.2f мс | Чанков: %d (выгр.: %d) | Время: %d | Свет 3D: %d | Сохранено: %d",
                regions.size(), unloadedRegions.get(), workers.getParallelism(), players.size(),
                regionMigrations.get(), mailboxTasksExecuted.get(), minRegionTps, p95RegionMspt,
                loadedChunks, unloaded, dayTime.get(), lightUpdatesProcessed.get(), autoSavedChunks.get()
        );
    }

    public double getTps() { return currentTps; }
    public double getMinRegionTps() { return minRegionTps; }
    public double getAverageMspt() { return avgMspt; }
    public double getP95RegionMspt() { return p95RegionMspt; }
    public double getPeakMspt() { return peakMspt; }
    public long getTotalTicks() { return totalTicks.get(); }
    public long getEntitiesStepped() { return entitiesStepped.get(); }
    public long getCollisionPairsChecked() { return collisionPairsChecked.get(); }
    public long getLightUpdatesProcessed() { return lightUpdatesProcessed.get(); }
    public long getRegionMigrations() { return regionMigrations.get(); }
    public long getMailboxTasksExecuted() { return mailboxTasksExecuted.get(); }
    public int getActiveRegionCount() { return regions.size(); }

    public void shutdown() {
        running.set(false);
        metronome.shutdownNow();
        workers.shutdownNow();
        if (chunkWorld != null) {
            chunkWorld.flushDirtyChunks();
        } else {
            store.flushAllSync();
        }
    }

    private static final class RegionState {
        final long key;
        final AtomicBoolean ticking = new AtomicBoolean(false);
        final ConcurrentLinkedQueue<Runnable> mailbox = new ConcurrentLinkedQueue<>();
        volatile long lastActiveMs = System.currentTimeMillis();
        volatile long nextTickDeadlineNs = 0L;
        volatile long lastDurationNs;
        volatile double rollingTps = 20.0;
        volatile boolean unloaded = false;
        long ticks;
        volatile int playerCount;
        int nextEntityId = 1;
        final Map<UUID, Integer> playerSoaIds = new java.util.HashMap<>();

        final SoAEntityWorld soaWorld = new SoAEntityWorld(64);
        final SweepAndPruneCollider collider = new SweepAndPruneCollider(16);
        final DeltaEntityTracker deltaTracker = new DeltaEntityTracker(128);
        final ByteBuffer deltaScratch = ByteBuffer.allocate(4096);
        final BitsetHopperGraph hopperSrc = new BitsetHopperGraph(54);
        final BitsetHopperGraph hopperDst = new BitsetHopperGraph(54);
        final WavefrontLight3D light3D = new WavefrontLight3D();
        final byte[] fluidSolid = new byte[256];
        final byte[] fluidLevel = new byte[256];
        final AsyncPoiAiEngine poiEngine = new AsyncPoiAiEngine(2, 4, 4, 4);
        final int[] npcX = { 4, 12 };
        final int[] npcY = { 64, 64 };
        final int[] npcZ = { 4, 12 };

        volatile boolean lightDirty = false;
        volatile int pendingLightX, pendingLightY, pendingLightZ, pendingLightLevel;
        volatile boolean fluidDirty = false;

        RegionState(long key) {
            this.key = key;
            this.poiEngine.buildIndex(new int[]{ 2, 10, 6, 14 }, new int[]{ 64, 64, 64, 64 }, new int[]{ 2, 10, 12, 4 }, 4);
            for (int i = 0; i < 4; i++) {
                this.collider.setBox(i, i * 2.0, 64.0, 0.0, 0.3, 1.8);
            }
        }
    }

    private record EntityPos(UUID id, String name, double x, double y, double z, long regionKey) {}
}
`,
  },
  {
    id: 'spatial-hash-grid',
    path: 'src/main/java/dev/kvant/engine/SpatialHashGrid.java',
    name: 'SpatialHashGrid.java',
    category: 'engine',
    language: 'java',
    summary: 'O(1) пространственная хеш-сетка для отслеживания видимости игроков и коллизий без сканирования O(n²).',
    content: `package dev.kvant.engine;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Пространственная хеш-сетка O(1) для поиска ближайших сущностей в радиусе.
 */
public final class SpatialHashGrid {
    private final int cellSize;
    private final Map<Long, Set<UUID>> cells = new ConcurrentHashMap<>();

    public SpatialHashGrid(int cellSize) {
        this.cellSize = cellSize;
    }

    private long cellKey(double x, double z) {
        int cx = (int) Math.floor(x / cellSize);
        int cz = (int) Math.floor(z / cellSize);
        return (((long) cx) << 32) | (cz & 0xFFFFFFFFL);
    }

    public void insert(UUID id, double x, double z) {
        cells.computeIfAbsent(cellKey(x, z), k -> ConcurrentHashMap.newKeySet()).add(id);
    }

    public void remove(UUID id, double x, double z) {
        long key = cellKey(x, z);
        Set<UUID> set = cells.get(key);
        if (set != null) {
            set.remove(id);
            if (set.isEmpty()) {
                cells.remove(key, set);
            }
        }
    }

    public List<UUID> queryNearby(double x, double z, double radius) {
        int minCx = (int) Math.floor((x - radius) / cellSize);
        int maxCx = (int) Math.floor((x + radius) / cellSize);
        int minCz = (int) Math.floor((z - radius) / cellSize);
        int maxCz = (int) Math.floor((z + radius) / cellSize);

        List<UUID> out = new ArrayList<>();
        for (int cx = minCx; cx <= maxCx; cx++) {
            for (int cz = minCz; cz <= maxCz; cz++) {
                long key = (((long) cx) << 32) | (cz & 0xFFFFFFFFL);
                Set<UUID> set = cells.get(key);
                if (set != null) {
                    out.addAll(set);
                }
            }
        }
        return out;
    }
}
`,
  },
  {
    id: 'nbt-tag',
    path: 'src/main/java/dev/kvant/nbt/NbtTag.java',
    name: 'NbtTag.java',
    category: 'nbt',
    language: 'java',
    summary: 'Бинарный кодек NBT (Compound, List, Int, Long, Double, String, ByteArray, IntArray).',
    content: `package dev.kvant.nbt;

import java.io.ByteArrayOutputStream;
import java.io.DataInput;
import java.io.DataOutput;
import java.io.DataOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Компактная реализация формата Named Binary Tag (NBT) спецификации Minecraft 1.21.4.
 * Поддерживает network anonymous NBT (без корневого имени) для пакетов протокола 769.
 */
public sealed interface NbtTag permits
        NbtTag.ByteTag, NbtTag.ShortTag, NbtTag.IntTag, NbtTag.LongTag,
        NbtTag.FloatTag, NbtTag.DoubleTag, NbtTag.StringTag, NbtTag.ByteArrayTag,
        NbtTag.ListTag, NbtTag.LongArrayTag, NbtTag.CompoundTag {

    byte TAG_END = 0;
    byte TAG_BYTE = 1;
    byte TAG_SHORT = 2;
    byte TAG_INT = 3;
    byte TAG_LONG = 4;
    byte TAG_FLOAT = 5;
    byte TAG_DOUBLE = 6;
    byte TAG_BYTE_ARRAY = 7;
    byte TAG_STRING = 8;
    byte TAG_LIST = 9;
    byte TAG_COMPOUND = 10;
    byte TAG_LONG_ARRAY = 12;

    byte typeId();
    void writePayload(DataOutput out) throws IOException;

    record ByteTag(byte value) implements NbtTag {
        public byte typeId() { return TAG_BYTE; }
        public void writePayload(DataOutput out) throws IOException { out.writeByte(value); }
    }
    record ShortTag(short value) implements NbtTag {
        public byte typeId() { return TAG_SHORT; }
        public void writePayload(DataOutput out) throws IOException { out.writeShort(value); }
    }
    record IntTag(int value) implements NbtTag {
        public byte typeId() { return TAG_INT; }
        public void writePayload(DataOutput out) throws IOException { out.writeInt(value); }
    }
    record LongTag(long value) implements NbtTag {
        public byte typeId() { return TAG_LONG; }
        public void writePayload(DataOutput out) throws IOException { out.writeLong(value); }
    }
    record FloatTag(float value) implements NbtTag {
        public byte typeId() { return TAG_FLOAT; }
        public void writePayload(DataOutput out) throws IOException { out.writeFloat(value); }
    }
    record DoubleTag(double value) implements NbtTag {
        public byte typeId() { return TAG_DOUBLE; }
        public void writePayload(DataOutput out) throws IOException { out.writeDouble(value); }
    }
    record StringTag(String value) implements NbtTag {
        public byte typeId() { return TAG_STRING; }
        public void writePayload(DataOutput out) throws IOException { out.writeUTF(value); }
    }
    record ByteArrayTag(byte[] value) implements NbtTag {
        public byte typeId() { return TAG_BYTE_ARRAY; }
        public void writePayload(DataOutput out) throws IOException {
            out.writeInt(value.length);
            out.write(value);
        }
    }
    record LongArrayTag(long[] value) implements NbtTag {
        public byte typeId() { return TAG_LONG_ARRAY; }
        public void writePayload(DataOutput out) throws IOException {
            out.writeInt(value.length);
            for (long v : value) out.writeLong(v);
        }
    }

    final class ListTag implements NbtTag {
        public final byte elementType;
        public final List<NbtTag> items = new ArrayList<>();

        public ListTag(byte elementType) {
            this.elementType = elementType;
        }

        public ListTag add(NbtTag tag) {
            items.add(tag);
            return this;
        }

        public byte typeId() { return TAG_LIST; }

        public void writePayload(DataOutput out) throws IOException {
            out.writeByte(elementType);
            out.writeInt(items.size());
            for (NbtTag item : items) {
                item.writePayload(out);
            }
        }
    }

    final class CompoundTag implements NbtTag {
        public final Map<String, NbtTag> entries = new LinkedHashMap<>();

        public byte typeId() { return TAG_COMPOUND; }

        public CompoundTag put(String key, NbtTag tag) {
            entries.put(key, tag);
            return this;
        }

        public void writePayload(DataOutput out) throws IOException {
            for (Map.Entry<String, NbtTag> e : entries.entrySet()) {
                out.writeByte(e.getValue().typeId());
                out.writeUTF(e.getKey());
                e.getValue().writePayload(out);
            }
            out.writeByte(TAG_END);
        }

        /** Network Anonymous NBT (1.20.2+ / 1.21.4): байт TAG_COMPOUND без корневой строки имени. */
        public byte[] toAnonymousBytes() throws IOException {
            ByteArrayOutputStream baos = new ByteArrayOutputStream(128);
            DataOutputStream dos = new DataOutputStream(baos);
            dos.writeByte(TAG_COMPOUND);
            writePayload(dos);
            return baos.toByteArray();
        }

        public static CompoundTag readAnonymousBytes(byte[] bytes) throws IOException {
            java.io.DataInputStream dis = new java.io.DataInputStream(new java.io.ByteArrayInputStream(bytes));
            byte rootType = dis.readByte();
            if (rootType != TAG_COMPOUND) {
                throw new IOException("Ожидался TAG_COMPOUND, получен: " + rootType);
            }
            return readPayload(dis);
        }

        private static final int MAX_NBT_DEPTH = 128;
        private static final int MAX_NBT_COLLECTION = 4_194_304;

        public static CompoundTag readPayload(DataInput in) throws IOException {
            return readPayload(in, 0);
        }

        private static CompoundTag readPayload(DataInput in, int depth) throws IOException {
            if (depth > MAX_NBT_DEPTH) {
                throw new IOException("Превышена максимальная глубина вложенности NBT: " + depth);
            }
            CompoundTag compound = new CompoundTag();
            while (true) {
                byte type = in.readByte();
                if (type == TAG_END) return compound;
                String name = in.readUTF();
                NbtTag tag = readValue(in, type, depth + 1);
                compound.put(name, tag);
            }
        }

        private static NbtTag readValue(DataInput in, byte type, int depth) throws IOException {
            if (depth > MAX_NBT_DEPTH) {
                throw new IOException("Превышена максимальная глубина вложенности NBT: " + depth);
            }
            return switch (type) {
                case TAG_BYTE -> new ByteTag(in.readByte());
                case TAG_SHORT -> new ShortTag(in.readShort());
                case TAG_INT -> new IntTag(in.readInt());
                case TAG_LONG -> new LongTag(in.readLong());
                case TAG_FLOAT -> new FloatTag(in.readFloat());
                case TAG_DOUBLE -> new DoubleTag(in.readDouble());
                case TAG_STRING -> new StringTag(in.readUTF());
                case TAG_BYTE_ARRAY -> {
                    int len = in.readInt();
                    if (len < 0 || len > MAX_NBT_COLLECTION) {
                        throw new IOException("Некорректная длина TAG_BYTE_ARRAY: " + len);
                    }
                    byte[] arr = new byte[len];
                    in.readFully(arr);
                    yield new ByteArrayTag(arr);
                }
                case TAG_LIST -> {
                    byte elType = in.readByte();
                    int len = in.readInt();
                    if (len < 0 || len > MAX_NBT_COLLECTION) {
                        throw new IOException("Некорректная длина TAG_LIST: " + len);
                    }
                    ListTag list = new ListTag(elType);
                    for (int i = 0; i < len; i++) list.add(readValue(in, elType, depth + 1));
                    yield list;
                }
                case TAG_LONG_ARRAY -> {
                    int len = in.readInt();
                    if (len < 0 || len > MAX_NBT_COLLECTION) {
                        throw new IOException("Некорректная длина TAG_LONG_ARRAY: " + len);
                    }
                    long[] arr = new long[len];
                    for (int i = 0; i < len; i++) arr[i] = in.readLong();
                    yield new LongArrayTag(arr);
                }
                case TAG_COMPOUND -> readPayload(in, depth + 1);
                default -> throw new IOException("Неизвестный NBT тип: " + type);
            };
        }
    }
}
`,
  },
  {
    id: 'kvant-plugin',
    path: 'src/main/java/dev/kvant/plugin/KvantPlugin.java',
    name: 'KvantPlugin.java',
    category: 'plugin',
    language: 'java',
    summary: 'Базовый интерфейс API плагинов KvantCore с событиями входа и чата.',
    content: `package dev.kvant.plugin;

import dev.kvant.KvantServer;

import java.util.UUID;

/**
 * Базовый класс плагина KvantCore.
 * Размещайте скомпилированные .jar в папке plugins/.
 */
public interface KvantPlugin {
    String name();

    default void onEnable(KvantServer server) {}

    default void onDisable() {}

    default void onPlayerJoin(UUID uuid, String username) {}

    /**
     * @return true, чтобы пропустить сообщение в общий чат, false — отменить.
     */
    default boolean onPlayerChat(UUID uuid, String username, String message) {
        return true;
    }

    default String onCommand(String sender, String command, String[] args) {
        return null;
    }
}
`,
  },
  {
    id: 'plugin-manager',
    path: 'src/main/java/dev/kvant/plugin/PluginManager.java',
    name: 'PluginManager.java',
    category: 'plugin',
    language: 'java',
    summary: 'Загрузчик JAR-плагинов через ServiceLoader / URLClassLoader и диспетчер событий.',
    content: `package dev.kvant.plugin;

import dev.kvant.KvantServer;

import java.io.IOException;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Загрузчик и шина событий для плагинов KvantCore.
 */
public final class PluginManager {
    private final KvantServer server;
    private final Path pluginDir;
    private final List<KvantPlugin> plugins = new CopyOnWriteArrayList<>();
    private final List<URLClassLoader> loaders = new ArrayList<>();

    public PluginManager(KvantServer server, Path pluginDir) {
        this.server = server;
        this.pluginDir = pluginDir;
    }

    public void loadAll() {
        try {
            Files.createDirectories(pluginDir);
            try (DirectoryStream<Path> stream = Files.newDirectoryStream(pluginDir, "*.jar")) {
                for (Path jar : stream) {
                    loadJar(jar);
                }
            }
        } catch (IOException ex) {
            server.log("WARN", "Не удалось просканировать папку плагинов: " + ex.getMessage());
        }
        server.log("INFO", "Загружено плагинов: " + plugins.size());
    }

    private void loadJar(Path jar) {
        try {
            URLClassLoader cl = new URLClassLoader(new URL[]{jar.toUri().toURL()}, getClass().getClassLoader());
            loaders.add(cl);
            ServiceLoader<KvantPlugin> sl = ServiceLoader.load(KvantPlugin.class, cl);
            for (KvantPlugin plugin : sl) {
                plugin.onEnable(server);
                plugins.add(plugin);
                server.log("INFO", "Включён плагин: " + plugin.name());
            }
        } catch (Exception ex) {
            server.log("WARN", "Ошибка загрузки плагина " + jar.getFileName() + ": " + ex.getMessage());
        }
    }

    public void firePlayerJoin(UUID uuid, String username) {
        for (KvantPlugin p : plugins) {
            p.onPlayerJoin(uuid, username);
        }
    }

    public boolean firePlayerChat(UUID uuid, String username, String message) {
        for (KvantPlugin p : plugins) {
            if (!p.onPlayerChat(uuid, username, message)) {
                return false;
            }
        }
        return true;
    }

    public String dispatchCommand(String sender, String cmd, String[] args) {
        for (KvantPlugin p : plugins) {
            String result = p.onCommand(sender, cmd, args);
            if (result != null) return result;
        }
        return null;
    }

    public void disableAll() {
        for (KvantPlugin p : plugins) {
            try { p.onDisable(); } catch (Exception ignored) {}
        }
        plugins.clear();
        for (URLClassLoader cl : loaders) {
            try { cl.close(); } catch (IOException ignored) {}
        }
        loaders.clear();
    }
}
`,
  },
];
