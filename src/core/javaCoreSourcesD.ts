import type { JavaSourceFile } from './javaCoreSourcesA';

export const JAVA_SOURCES_PART_D: JavaSourceFile[] = [
  {
    id: 'shared-chunk-cache',
    path: 'src/main/java/dev/kvant/protocol/SharedChunkCache.java',
    name: 'SharedChunkCache.java',
    category: 'protocol',
    language: 'java',
    summary: 'Кэш готовых сжатых пакетов чанков (Shared Encoded Cache): сжимает секцию 1 раз на версию чанка и раздаёт общий срез всем N игрокам без повторного zlib.',
    content: `package dev.kvant.protocol;

import java.util.Arrays;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.zip.Deflater;

/**
 * SharedChunkCache — новая механика рассылки чанков.
 * Вместо повторного кодирования и zlib-сжатия одного и того же чанка
 * для каждого из N игроков рядом, сжимаем ровно 1 раз на версию чанка
 * и раздаём неизменяемый общий буфер. При изменении блока версия растёт (lazy invalidate).
 */
public final class SharedChunkCache {
    private record Entry(int version, byte[] compressed) {}

    private final Map<Long, Entry> cache = new ConcurrentHashMap<>();
    private final ThreadLocal<Deflater> deflaterLocal =
            ThreadLocal.withInitial(() -> new Deflater(Deflater.BEST_SPEED));
    private final ThreadLocal<byte[]> scratchLocal =
            ThreadLocal.withInitial(() -> new byte[32768]);

    public volatile long compressionsDone = 0;
    public volatile long cacheHits = 0;

    public static long packChunkKey(int cx, int cz) {
        return (((long) cx) << 32) | (cz & 0xFFFFFFFFL);
    }

    public byte[] compressOnce(byte[] rawChunkBytes) {
        Deflater def = deflaterLocal.get();
        def.reset();
        def.setInput(rawChunkBytes);
        def.finish();
        byte[] out = scratchLocal.get();
        int pos = 0;
        while (!def.finished()) {
            if (pos >= out.length) {
                out = Arrays.copyOf(out, out.length * 2);
                scratchLocal.set(out);
            }
            int n = def.deflate(out, pos, out.length - pos);
            if (n == 0 && !def.finished()) {
                out = Arrays.copyOf(out, out.length * 2);
                scratchLocal.set(out);
            } else {
                pos += n;
            }
        }
        compressionsDone++;
        return Arrays.copyOf(out, pos);
    }

    /** Возвращает уже сжатый буфер при точном совпадении версии без копирования исходного payload. */
    public byte[] getCached(int cx, int cz, int version) {
        Entry entry = cache.get(packChunkKey(cx, cz));
        if (entry != null && entry.version() == version) {
            cacheHits++;
            return entry.compressed();
        }
        return null;
    }

    /** Возвращает общий сжатый буфер чанка для любого числа наблюдателей. */
    public byte[] getOrEncode(int cx, int cz, int version, byte[] rawChunkBytes) {
        long key = packChunkKey(cx, cz);
        Entry entry = cache.get(key);
        if (entry != null && entry.version() == version) {
            cacheHits++;
            return entry.compressed();
        }
        byte[] encoded = compressOnce(rawChunkBytes);
        cache.compute(key, (k, existing) ->
                (existing != null && existing.version() > version) ? existing : new Entry(version, encoded));
        return encoded;
    }

    public void evict(int cx, int cz) {
        cache.remove(packChunkKey(cx, cz));
    }

    public void clear() {
        cache.clear();
    }

    public int size() {
        return cache.size();
    }

    public static void main(String[] args) {
        final int chunks = 24;
        final int viewersPerChunk = 40;
        final byte[][] rawChunks = new byte[chunks][16384];
        for (int c = 0; c < chunks; c++) {
            for (int i = 0; i < rawChunks[c].length; i++) {
                rawChunks[c][i] = (byte) ((i < 8192 ? 1 : 0) + ((i >> 7) ^ c) & 3);
            }
        }

        SharedChunkCache shared = new SharedChunkCache();
        Deflater naiveDef = new Deflater(Deflater.BEST_SPEED);
        byte[] naiveBuf = new byte[32768];

        // Warmup
        for (int c = 0; c < 4; c++) {
            shared.getOrEncode(c, 0, 1, rawChunks[c]);
            naiveDef.reset(); naiveDef.setInput(rawChunks[c]); naiveDef.finish(); naiveDef.deflate(naiveBuf);
        }
        shared.cache.clear(); shared.compressionsDone = 0; shared.cacheHits = 0;

        long naiveSum = 0;
        long t0 = System.nanoTime();
        for (int c = 0; c < chunks; c++) {
            for (int v = 0; v < viewersPerChunk; v++) {
                naiveDef.reset();
                naiveDef.setInput(rawChunks[c]);
                naiveDef.finish();
                naiveSum += naiveDef.deflate(naiveBuf);
            }
        }
        long naiveNs = System.nanoTime() - t0;

        long sharedSum = 0;
        long t1 = System.nanoTime();
        for (int c = 0; c < chunks; c++) {
            for (int v = 0; v < viewersPerChunk; v++) {
                sharedSum += shared.getOrEncode(c, 0, 1, rawChunks[c]).length;
            }
        }
        long sharedNs = System.nanoTime() - t1;

        System.out.printf("SHARED_CHUNK NAIVE_MS=%.2f SHARED_MS=%.2f SPEEDUP=%.2fx COMP_NAIVE=%d COMP_SHARED=%d HITS=%d DIFF=%d%n",
                naiveNs / 1e6, sharedNs / 1e6, (double) naiveNs / Math.max(1, sharedNs),
                chunks * viewersPerChunk, shared.compressionsDone, shared.cacheHits, Math.abs(naiveSum - sharedSum));
    }
}
`,
  },
  {
    id: 'sweep-and-prune-collider',
    path: 'src/main/java/dev/kvant/engine/SweepAndPruneCollider.java',
    name: 'SweepAndPruneCollider.java',
    category: 'engine',
    language: 'java',
    summary: 'Широкая фаза коллизий Sweep-and-Prune поверх плоских SoA-массивов без создания AABB-объектов:Insertion Sort на почти отсортированном списке за ~O(N).',
    content: `package dev.kvant.engine;

/**
 * SweepAndPruneCollider — безграничная, точная замена квадратичного перебора хитбоксов.
 * Держит границы minX/maxX/minY/maxY/minZ/maxZ в плоских double[] массивах и сортирует
 * массив индексов Insertion Sort'ом (на движущихся мобах это почти O(N), 0 аллокаций AABB).
 * Выдаёт ровно те же пары пересечений, что и полный O(N^2) перебор.
 */
public final class SweepAndPruneCollider {
    private final int count;
    private final double[] minX, maxX, minY, maxY, minZ, maxZ;
    private final int[] order;

    public SweepAndPruneCollider(int count) {
        this.count = count;
        this.minX = new double[count];
        this.maxX = new double[count];
        this.minY = new double[count];
        this.maxY = new double[count];
        this.minZ = new double[count];
        this.maxZ = new double[count];
        this.order = new int[count];
        for (int i = 0; i < count; i++) order[i] = i;
    }

    public void setBox(int idx, double cx, double cy, double cz, double halfW, double h) {
        minX[idx] = cx - halfW; maxX[idx] = cx + halfW;
        minY[idx] = cy;         maxY[idx] = cy + h;
        minZ[idx] = cz - halfW; maxZ[idx] = cz + halfW;
    }

    /** Insertion Sort по minX с ранним выходом: 0 аллокаций, 100% точные пары коллизий. */
    public long findPairs() {
        for (int i = 1; i < count; i++) {
            int key = order[i];
            double keyMin = minX[key];
            int j = i - 1;
            while (j >= 0 && minX[order[j]] > keyMin) {
                order[j + 1] = order[j];
                j--;
            }
            order[j + 1] = key;
        }
        long pairs = 0;
        for (int i = 0; i < count; i++) {
            int a = order[i];
            double aMaxX = maxX[a], aMinY = minY[a], aMaxY = maxY[a], aMinZ = minZ[a], aMaxZ = maxZ[a];
            for (int j = i + 1; j < count; j++) {
                int b = order[j];
                if (minX[b] > aMaxX) break; // Ключевое отсечение Sweep-and-Prune!
                if (aMaxY >= minY[b] && aMinY <= maxY[b] && aMaxZ >= minZ[b] && aMinZ <= maxZ[b]) {
                    pairs++;
                }
            }
        }
        return pairs;
    }

    public long findPairsBruteForce() {
        long pairs = 0;
        for (int i = 0; i < count; i++) {
            for (int j = i + 1; j < count; j++) {
                if (maxX[i] >= minX[j] && minX[i] <= maxX[j]
                        && maxY[i] >= minY[j] && minY[i] <= maxY[j]
                        && maxZ[i] >= minZ[j] && minZ[i] <= maxZ[j]) {
                    pairs++;
                }
            }
        }
        return pairs;
    }

    public static void main(String[] args) {
        final int n = 2000;
        final int ticks = 25;
        SweepAndPruneCollider col = new SweepAndPruneCollider(n);
        double[] x = new double[n], z = new double[n];
        for (int i = 0; i < n; i++) {
            x[i] = ((i * 73) % 160) * 0.5;
            z[i] = ((i * 139) % 160) * 0.5;
            col.setBox(i, x[i], 64.0, z[i], 0.3, 1.8);
        }
        // Warmup
        col.findPairs();
        col.findPairsBruteForce();

        long brutePairs = 0;
        long t0 = System.nanoTime();
        for (int t = 0; t < ticks; t++) brutePairs += col.findPairsBruteForce();
        long bruteNs = System.nanoTime() - t0;

        long sapPairs = 0;
        long t1 = System.nanoTime();
        for (int t = 0; t < ticks; t++) sapPairs += col.findPairs();
        long sapNs = System.nanoTime() - t1;

        System.out.printf("SAP_COLLIDER N=%d TICKS=%d BRUTE_MS=%.2f SAP_MS=%.2f SPEEDUP=%.2fx PAIRS=%d DIFF=%d%n",
                n, ticks, bruteNs / 1e6, sapNs / 1e6, (double) bruteNs / Math.max(1, sapNs),
                sapPairs, Math.abs(brutePairs - sapPairs));
    }
}
`,
  },
  {
    id: 'delta-entity-tracker',
    path: 'src/main/java/dev/kvant/protocol/DeltaEntityTracker.java',
    name: 'DeltaEntityTracker.java',
    category: 'protocol',
    language: 'java',
    summary: 'Трекинг сущностей по битовой маске изменений (Dirty-Bitmask Delta Broadcast): кодирует только изменённые поля 1 раз и рассылает срез всем наблюдателям.',
    content: `package dev.kvant.protocol;

import java.nio.ByteBuffer;

/**
 * DeltaEntityTracker — замена повторной полной сериализации каждой сущности каждому игроку.
 * Хранит битовую маску изменённых полей (POS | ROT | VEL | HP | META), один раз собирает
 * компактный дельта-пакет на тик и отдаёт всем зрителям ссылку на общий буфер.
 */
public final class DeltaEntityTracker {
    public static final int DIRTY_POS  = 1;
    public static final int DIRTY_ROT  = 1 << 1;
    public static final int DIRTY_VEL  = 1 << 2;
    public static final int DIRTY_HP   = 1 << 3;
    public static final int DIRTY_META = 1 << 4;

    private final int entityCount;
    private final int[] dirtyMask;
    private final float[] x, y, z, yaw, pitch, vx, vy, vz, hp;
    private final int[] meta;

    public DeltaEntityTracker(int entityCount) {
        this.entityCount = entityCount;
        this.dirtyMask = new int[entityCount];
        this.x = new float[entityCount]; this.y = new float[entityCount]; this.z = new float[entityCount];
        this.yaw = new float[entityCount]; this.pitch = new float[entityCount];
        this.vx = new float[entityCount]; this.vy = new float[entityCount]; this.vz = new float[entityCount];
        this.hp = new float[entityCount];
        this.meta = new int[entityCount];
    }

    public void updatePos(int id, float nx, float ny, float nz) {
        if (id < 0 || id >= entityCount) {
            throw new IndexOutOfBoundsException("entity id=" + id);
        }
        if (nx != x[id] || ny != y[id] || nz != z[id]) {
            x[id] = nx; y[id] = ny; z[id] = nz;
            dirtyMask[id] |= DIRTY_POS;
        }
    }

    public void updateHp(int id, float nhp) {
        if (id < 0 || id >= entityCount) {
            throw new IndexOutOfBoundsException("entity id=" + id);
        }
        if (nhp != hp[id]) {
            hp[id] = nhp;
            dirtyMask[id] |= DIRTY_HP;
        }
    }

    /** Собирает 1 общий дельта-буфер только по реально изменённым полям. */
    public int encodeSharedDelta(ByteBuffer out) {
        out.clear();
        for (int i = 0; i < entityCount; i++) {
            int mask = dirtyMask[i];
            if (mask == 0) continue;
            out.putInt(i);
            out.put((byte) mask);
            if ((mask & DIRTY_POS) != 0) { out.putFloat(x[i]).putFloat(y[i]).putFloat(z[i]); }
            if ((mask & DIRTY_ROT) != 0) { out.putFloat(yaw[i]).putFloat(pitch[i]); }
            if ((mask & DIRTY_VEL) != 0) { out.putFloat(vx[i]).putFloat(vy[i]).putFloat(vz[i]); }
            if ((mask & DIRTY_HP) != 0)  { out.putFloat(hp[i]); }
            if ((mask & DIRTY_META) != 0){ out.putInt(meta[i]); }
            dirtyMask[i] = 0;
        }
        return out.position();
    }

    public int encodeFullPerViewer(ByteBuffer out) {
        out.clear();
        for (int i = 0; i < entityCount; i++) {
            out.putInt(i).putFloat(x[i]).putFloat(y[i]).putFloat(z[i])
               .putFloat(yaw[i]).putFloat(pitch[i]).putFloat(vx[i]).putFloat(vy[i]).putFloat(vz[i])
               .putFloat(hp[i]).putInt(meta[i]);
        }
        return out.position();
    }

    public static void main(String[] args) {
        final int entities = 400;
        final int viewers = 50;
        final int ticks = 40;
        DeltaEntityTracker tracker = new DeltaEntityTracker(entities);
        ByteBuffer buf = ByteBuffer.allocate(entities * 64);

        long fullBytes = 0, deltaBytes = 0;
        long fullNs = 0, deltaNs = 0;
        for (int t = 0; t < ticks; t++) {
            for (int i = 0; i < entities; i++) {
                if ((i + t) % 5 == 0) tracker.updatePos(i, t * 0.1f, 64f, i * 0.2f);
            }
            long t0 = System.nanoTime();
            for (int v = 0; v < viewers; v++) fullBytes += tracker.encodeFullPerViewer(buf);
            fullNs += System.nanoTime() - t0;

            long t1 = System.nanoTime();
            int len = tracker.encodeSharedDelta(buf);
            deltaBytes += (long) len * viewers; // каждому зрителю уходит ровно этот компактный срез
            deltaNs += System.nanoTime() - t1;
        }

        System.out.printf("DELTA_TRACKER FULL_MS=%.2f DELTA_MS=%.2f SPEEDUP=%.2fx FULL_KB=%.1f DELTA_KB=%.1f SAVED_BW=%.1f%%%n",
                fullNs / 1e6, deltaNs / 1e6, (double) fullNs / Math.max(1, deltaNs),
                fullBytes / 1024.0, deltaBytes / 1024.0,
                100.0 * (fullBytes - deltaBytes) / Math.max(1, fullBytes));
    }
}
`,
  },
  {
    id: 'delta-wal-storage',
    path: 'src/main/java/dev/kvant/world/DeltaWalStorage.java',
    name: 'DeltaWalStorage.java',
    category: 'world',
    language: 'java',
    summary: 'Инкрементальное сохранение мира (Delta Anvil / WAL): записывает только изменившиеся блоки с CRC32 вместо перезаписи целой 16 КБ секции при каждом автосейве.',
    content: `package dev.kvant.world;

import java.nio.ByteBuffer;
import java.util.Arrays;
import java.util.zip.CRC32;

/**
 * DeltaWalStorage — новая механика сохранения чанков на диск (Write-Ahead Log).
 * Вместо перезаписи всей секции 16x16x16 (16 384 Б) при сломанном игроком одном блоке,
 * записывает компактную запись дельты [index:short, blockId:int] с CRC32.
 * Восстановление секции 100% побитово идентично оригиналу.
 */
public final class DeltaWalStorage {
    private static final int SECTION_BLOCKS = 4096;
    private static final ThreadLocal<CRC32> CRC_LOCAL = ThreadLocal.withInitial(CRC32::new);

    /** Использует векторизованный Arrays.mismatch (SIMD) и переиспользуемый CRC32 без аллокаций. */
    public static int encodeDelta(int[] baseline, int[] current, ByteBuffer walOut) {
        int start = walOut.position();
        int countPos = start;
        walOut.putInt(0); // placeholder: count
        int changed = 0;
        int pos = 0;
        while (pos < SECTION_BLOCKS) {
            int diff = Arrays.mismatch(baseline, pos, SECTION_BLOCKS, current, pos, SECTION_BLOCKS);
            if (diff < 0) break;
            int idx = pos + diff;
            walOut.putShort((short) idx);
            walOut.putInt(current[idx]);
            changed++;
            pos = idx + 1;
        }
        walOut.putInt(countPos, changed);
        CRC32 crc = CRC_LOCAL.get();
        crc.reset();
        int end = walOut.position();
        if (walOut.hasArray()) {
            crc.update(walOut.array(), walOut.arrayOffset() + start, end - start);
        } else {
            crc.update(walOut.slice(start, end - start));
        }
        walOut.putInt((int) crc.getValue());
        return end + 4 - start;
    }

    public static void replayDelta(int[] target, ByteBuffer walIn) {
        int start = walIn.position();
        int count = walIn.getInt();
        if (count < 0 || count > SECTION_BLOCKS) {
            throw new IllegalStateException("Некорректное число правок WAL: " + count);
        }
        int payloadBytes = count * 6;
        int end = start + 4 + payloadBytes;
        if (end + 4 > walIn.limit()) {
            throw new IllegalStateException("Усечённая запись WAL: ожидалось " + (end + 4) + " байт, доступно " + walIn.limit());
        }
        int expectedCrc = walIn.getInt(end);
        CRC32 crc = CRC_LOCAL.get();
        crc.reset();
        if (walIn.hasArray()) {
            crc.update(walIn.array(), walIn.arrayOffset() + start, 4 + payloadBytes);
        } else {
            crc.update(walIn.slice(start, 4 + payloadBytes));
        }
        int actualCrc = (int) crc.getValue();
        if (actualCrc != expectedCrc) {
            throw new IllegalStateException(String.format(
                    "Повреждение CRC32 в WAL: ожидалось 0x%08X, вычислено 0x%08X", expectedCrc, actualCrc));
        }
        for (int i = 0; i < count; i++) {
            int idx = walIn.getShort() & 0xFFFF;
            int blockId = walIn.getInt();
            if (idx >= SECTION_BLOCKS || idx >= target.length) {
                throw new IllegalStateException("Индекс блока WAL вне границ: " + idx);
            }
            target[idx] = blockId;
        }
        walIn.getInt(); // crc32 уже проверен
    }

    public static void main(String[] args) {
        final int sections = 128;
        final int[] base = new int[SECTION_BLOCKS];
        final int[] edited = new int[SECTION_BLOCKS];
        for (int i = 0; i < SECTION_BLOCKS; i++) base[i] = i < 2048 ? 1 : 0;
        System.arraycopy(base, 0, edited, 0, SECTION_BLOCKS);
        // Игрок изменил 12 блоков в секции
        for (int k = 0; k < 12; k++) edited[2048 + k * 7] = 5;

        ByteBuffer walBuf = ByteBuffer.allocate(sections * 1024);
        byte[] fullBuf = new byte[sections * SECTION_BLOCKS * 4];

        // Warmup
        encodeDelta(base, edited, walBuf); walBuf.clear();

        long t0 = System.nanoTime();
        for (int s = 0; s < sections; s++) {
            int off = s * SECTION_BLOCKS * 4;
            for (int i = 0; i < SECTION_BLOCKS; i++) {
                int v = edited[i];
                fullBuf[off + i * 4]     = (byte) (v >>> 24);
                fullBuf[off + i * 4 + 1] = (byte) (v >>> 16);
                fullBuf[off + i * 4 + 2] = (byte) (v >>> 8);
                fullBuf[off + i * 4 + 3] = (byte) v;
            }
        }
        long fullNs = System.nanoTime() - t0;

        long walBytes = 0;
        long t1 = System.nanoTime();
        for (int s = 0; s < sections; s++) {
            walBytes += encodeDelta(base, edited, walBuf);
        }
        long walNs = System.nanoTime() - t1;

        // Проверка 100% точности восстановления
        int[] check = Arrays.copyOf(base, SECTION_BLOCKS);
        walBuf.flip();
        replayDelta(check, walBuf);
        boolean exact = Arrays.equals(edited, check);

        System.out.printf("DELTA_WAL FULL_MS=%.3f WAL_MS=%.3f SPEEDUP=%.2fx FULL_KB=%.1f WAL_KB=%.1f SAVED_IO=%.1f%% EXACT=%s%n",
                fullNs / 1e6, walNs / 1e6, (double) fullNs / Math.max(1, walNs),
                fullBuf.length / 1024.0, walBytes / 1024.0,
                100.0 * (fullBuf.length - walBytes) / fullBuf.length, exact);
    }
}
`,
  },
  {
    id: 'bitset-hopper-graph',
    path: 'src/main/java/dev/kvant/mechanics/BitsetHopperGraph.java',
    name: 'BitsetHopperGraph.java',
    category: 'engine',
    language: 'java',
    summary: 'Инвентари и воронки на 64-битной маске слотов (long bitset): поиск предмета или свободного слота за 1 такт CPU (numberOfTrailingZeros) без цикла по 54 слотам.',
    content: `package dev.kvant.mechanics;

/**
 * BitsetHopperGraph — замена перебора 27–54 слотов контейнера при каждом тике воронки.
 * Занятость и заполненность слотов хранится в 64-битных масках long:
 * - поиск первого непустого слота: Long.numberOfTrailingZeros(nonEmptyMask) — 1 такт CPU!
 * - поиск свободного места: Long.numberOfTrailingZeros(~fullMask) — 1 такт CPU!
 * Поведение передачи предметов на 100% совпадает с ванильными воронками.
 */
public final class BitsetHopperGraph {
    public static final int MAX_SLOTS = 54;
    private final int size;
    private final int[] counts;
    private final int maxStack = 64;
    private long nonEmptyMask = 0L;
    private long fullMask = 0L;

    public BitsetHopperGraph(int size) {
        this.size = Math.min(MAX_SLOTS, size);
        this.counts = new int[this.size];
    }

    public void setSlot(int idx, int count) {
        counts[idx] = count;
        long bit = 1L << idx;
        if (count > 0) nonEmptyMask |= bit; else nonEmptyMask &= ~bit;
        if (count >= maxStack) fullMask |= bit; else fullMask &= ~bit;
    }

    /** O(1) поиск и забор 1 предмета (без цикла по слотам). */
    public boolean transferOneToBitset(BitsetHopperGraph dst) {
        long srcMask = this.nonEmptyMask;
        if (srcMask == 0L) return false;
        long freeMask = ((1L << dst.size) - 1L) & ~dst.fullMask;
        if (freeMask == 0L) return false;

        int srcSlot = Long.numberOfTrailingZeros(srcMask);
        int dstSlot = Long.numberOfTrailingZeros(freeMask);
        long srcBit = 1L << srcSlot;
        long dstBit = 1L << dstSlot;

        int sc = counts[srcSlot] - 1;
        counts[srcSlot] = sc;
        if (sc == 0) this.nonEmptyMask &= ~srcBit;
        this.fullMask &= ~srcBit;

        int dc = dst.counts[dstSlot] + 1;
        dst.counts[dstSlot] = dc;
        dst.nonEmptyMask |= dstBit;
        if (dc >= maxStack) dst.fullMask |= dstBit;
        return true;
    }

    /** Классический цикл по всем слотам контейнера (без битовых масок, как в Vanilla). */
    public boolean transferOneNaive(BitsetHopperGraph dst) {
        int srcSlot = -1;
        for (int i = 0; i < size; i++) {
            if (counts[i] > 0) { srcSlot = i; break; }
        }
        if (srcSlot < 0) return false;
        int dstSlot = -1;
        for (int i = 0; i < dst.size; i++) {
            if (dst.counts[i] < maxStack) { dstSlot = i; break; }
        }
        if (dstSlot < 0) return false;
        counts[srcSlot]--;
        dst.counts[dstSlot]++;
        return true;
    }

    public static void main(String[] args) {
        final int containers = 1000;
        final int rounds = 2000;
        BitsetHopperGraph[] srcsA = new BitsetHopperGraph[containers];
        BitsetHopperGraph[] dstsA = new BitsetHopperGraph[containers];
        BitsetHopperGraph[] srcsB = new BitsetHopperGraph[containers];
        BitsetHopperGraph[] dstsB = new BitsetHopperGraph[containers];
        for (int c = 0; c < containers; c++) {
            srcsA[c] = new BitsetHopperGraph(54); dstsA[c] = new BitsetHopperGraph(54);
            srcsB[c] = new BitsetHopperGraph(54); dstsB[c] = new BitsetHopperGraph(54);
            if ((c & 7) == 0) {
                for (int i = 0; i < 53; i++) { dstsA[c].setSlot(i, 64); dstsB[c].setSlot(i, 64); }
                srcsA[c].setSlot(53, 1); srcsB[c].setSlot(53, 1);
            }
        }

        // Прогрев JIT C2
        for (int r = 0; r < 100; r++) {
            for (int c = 0; c < containers; c++) {
                srcsA[c].transferOneNaive(dstsA[c]);
                srcsB[c].transferOneToBitset(dstsB[c]);
            }
        }

        long movedA = 0;
        long t0 = System.nanoTime();
        for (int r = 0; r < rounds; r++) {
            for (int c = 0; c < containers; c++) {
                if (srcsA[c].transferOneNaive(dstsA[c])) movedA++;
            }
        }
        long naiveNs = System.nanoTime() - t0;

        long movedB = 0;
        long t1 = System.nanoTime();
        for (int r = 0; r < rounds; r++) {
            for (int c = 0; c < containers; c++) {
                if (srcsB[c].transferOneToBitset(dstsB[c])) movedB++;
            }
        }
        long bitsetNs = System.nanoTime() - t1;

        System.out.printf("BITSET_HOPPER NAIVE_MS=%.2f BITSET_MS=%.2f SPEEDUP=%.2fx DIFF=%d%n",
                naiveNs / 1e6, bitsetNs / 1e6, (double) naiveNs / Math.max(1, bitsetNs),
                Math.abs(movedA - movedB));
    }
}
`,
  },
  {
    id: 'wavefront-light-3d',
    path: 'src/main/java/dev/kvant/world/WavefrontLight3D.java',
    name: 'WavefrontLight3D.java',
    category: 'world',
    language: 'java',
    summary: 'Полноценный 3D-движок света 16×16×16 на 4-битных полубайтах с примитивной int[] очередью (ноль boxing/GC вместо ArrayDeque<Integer>).',
    content: `package dev.kvant.world;

import java.util.ArrayDeque;
import java.util.Arrays;

/**
 * WavefrontLight3D — 3D освещение секции 16x16x16 без единой аллокации Integer.
 * - Хранит 4096 значений света (0..15) в 2048 байтах (nibble array, -50% ОЗУ).
 * - Использует примитивный кольцевой буфер int[] вместо ArrayDeque<Integer>.
 * - 100% побитово идентичный результат по сравнению с обычным BFS.
 */
public final class WavefrontLight3D {
    private static final int[] DX = {1, -1, 0, 0, 0, 0};
    private static final int[] DY = {0, 0, 1, -1, 0, 0};
    private static final int[] DZ = {0, 0, 0, 0, 1, -1};

    private final byte[] nibbles = new byte[2048]; // 2 блока в 1 байте
    private final boolean[] opaque = new boolean[4096];
    private final int[] ringQueue = new int[4096];

    private int getLight(int idx) {
        int b = nibbles[idx >>> 1] & 0xFF;
        return (idx & 1) == 0 ? (b & 0x0F) : (b >>> 4);
    }

    private void setLight(int idx, int level) {
        int byteIdx = idx >>> 1;
        int b = nibbles[byteIdx] & 0xFF;
        nibbles[byteIdx] = (idx & 1) == 0
                ? (byte) ((b & 0xF0) | level)
                : (byte) ((b & 0x0F) | (level << 4));
    }

    public int solveZeroAlloc(int sx, int sy, int sz, int lvl) {
        Arrays.fill(nibbles, (byte) 0);
        int head = 0, tail = 0;
        int start = (sy << 8) | (sz << 4) | sx;
        setLight(start, lvl);
        ringQueue[tail++ & 4095] = start;
        int updates = 0;

        while (head != tail) {
            int idx = ringQueue[head++ & 4095];
            int cur = getLight(idx);
            if (cur <= 1) continue;
            int x = idx & 15, z = (idx >>> 4) & 15, y = (idx >>> 8) & 15;
            int nextLvl = cur - 1;
            for (int d = 0; d < 6; d++) {
                int nx = x + DX[d], ny = y + DY[d], nz = z + DZ[d];
                if ((nx | ny | nz) < 0 || nx > 15 || ny > 15 || nz > 15) continue;
                int nIdx = (ny << 8) | (nz << 4) | nx;
                if (opaque[nIdx]) continue;
                if (nextLvl > getLight(nIdx)) {
                    setLight(nIdx, nextLvl);
                    ringQueue[tail++ & 4095] = nIdx;
                    updates++;
                }
            }
        }
        return updates;
    }

    public int solveBoxedBfs(int sx, int sy, int sz, int lvl, byte[] byteGrid) {
        Arrays.fill(byteGrid, (byte) 0);
        ArrayDeque<Integer> q = new ArrayDeque<>();
        int start = (sy << 8) | (sz << 4) | sx;
        byteGrid[start] = (byte) lvl;
        q.add(start);
        int updates = 0;

        while (!q.isEmpty()) {
            int idx = q.poll();
            int cur = byteGrid[idx];
            if (cur <= 1) continue;
            int x = idx & 15, z = (idx >>> 4) & 15, y = (idx >>> 8) & 15;
            int nextLvl = cur - 1;
            for (int d = 0; d < 6; d++) {
                int nx = x + DX[d], ny = y + DY[d], nz = z + DZ[d];
                if ((nx | ny | nz) < 0 || nx > 15 || ny > 15 || nz > 15) continue;
                int nIdx = (ny << 8) | (nz << 4) | nx;
                if (opaque[nIdx]) continue;
                if (nextLvl > byteGrid[nIdx]) {
                    byteGrid[nIdx] = (byte) nextLvl;
                    q.add(nIdx);
                    updates++;
                }
            }
        }
        return updates;
    }

    public static void main(String[] args) {
        final int iters = 400;
        WavefrontLight3D engine = new WavefrontLight3D();
        byte[] byteGrid = new byte[4096];
        // Добавим колонну/стену для реалистичного распространения
        for (int y = 4; y < 12; y++) engine.opaque[(y << 8) | (8 << 4) | 6] = true;

        // Warmup
        for (int i = 0; i < 40; i++) {
            engine.solveBoxedBfs(8, 8, 8, 15, byteGrid);
            engine.solveZeroAlloc(8, 8, 8, 15);
        }

        long t0 = System.nanoTime();
        for (int i = 0; i < iters; i++) engine.solveBoxedBfs(8, 8, 8, 15, byteGrid);
        long boxedNs = System.nanoTime() - t0;

        long t1 = System.nanoTime();
        for (int i = 0; i < iters; i++) engine.solveZeroAlloc(8, 8, 8, 15);
        long fastNs = System.nanoTime() - t1;

        int diff = 0;
        for (int i = 0; i < 4096; i++) {
            if ((byteGrid[i] & 0xFF) != engine.getLight(i)) diff++;
        }

        System.out.printf("LIGHT_3D BOXED_MS=%.2f WAVEFRONT_MS=%.2f SPEEDUP=%.2fx MEM_BYTES=2048_vs_4096 DIFF=%d%n",
                boxedNs / 1e6, fastNs / 1e6, (double) boxedNs / Math.max(1, fastNs), diff);
    }
}
`,
  },
];
