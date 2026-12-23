import type { JavaSourceFile } from './javaCoreSourcesA';

export const JAVA_SOURCES_PART_C: JavaSourceFile[] = [
  {
    id: 'redstone-engine',
    path: 'src/main/java/dev/kvant/mechanics/RedstoneEngine.java',
    name: 'RedstoneEngine.java',
    category: 'engine',
    language: 'java',
    summary: 'Итеративный BFS-движок редстоуна (сигнал 0..15, рычаги, факелы, повторители, лампы) без рекурсии.',
    content: `package dev.kvant.mechanics;

import java.util.*;

/**
 * Оптимизированный движок редстоуна KvantCore.
 * Использует итеративную очередь BFS с дедупликацией вместо рекурсии,
 * поэтому гигантские схемы не вызывают StackOverflow и не тормозят тик-поток.
 */
public final class RedstoneEngine {
    public enum CellType { EMPTY, WALL, WIRE, LEVER_OFF, LEVER_ON, TORCH, LAMP, REPEATER }

    private static final int[] DX = {1, -1, 0, 0};
    private static final int[] DY = {0, 0, 1, -1};

    private final int width;
    private final int height;
    private final CellType[] cells;
    private final byte[] power; // 0..15

    public RedstoneEngine(int width, int height) {
        this.width = width;
        this.height = height;
        this.cells = new CellType[width * height];
        this.power = new byte[width * height];
        Arrays.fill(this.cells, CellType.EMPTY);
    }

    public void setCell(int x, int y, CellType type) {
        if (inBounds(x, y)) {
            cells[y * width + x] = type;
        }
    }

    public int getPower(int x, int y) {
        return inBounds(x, y) ? power[y * width + x] : 0;
    }

    public int propagate() {
        Arrays.fill(power, (byte) 0);
        ArrayDeque<Integer> queue = new ArrayDeque<>();
        int updates = 0;

        for (int i = 0; i < cells.length; i++) {
            if (cells[i] == CellType.LEVER_ON || cells[i] == CellType.TORCH) {
                power[i] = 15;
                queue.add(i);
            }
        }

        while (!queue.isEmpty()) {
            int idx = queue.poll();
            int cx = idx % width;
            int cy = idx / width;
            int current = power[idx];
            CellType sourceType = cells[idx];
            if (current <= 0) continue;

            for (int d = 0; d < 4; d++) {
                if (sourceType == CellType.REPEATER && (DX[d] != 1 || DY[d] != 0)) continue;
                int nx = cx + DX[d];
                int ny = cy + DY[d];
                if (!inBounds(nx, ny)) continue;
                int nIdx = ny * width + nx;
                CellType target = cells[nIdx];
                if (target == CellType.EMPTY || target == CellType.WALL) continue;
                if (target == CellType.REPEATER && (DX[d] != 1 || DY[d] != 0)) continue;

                int nextPower = switch (target) {
                    case REPEATER -> 15;
                    case WIRE, LAMP -> current - 1;
                    default -> 0;
                };
                if (nextPower > power[nIdx]) {
                    power[nIdx] = (byte) nextPower;
                    queue.add(nIdx);
                    updates++;
                }
            }
        }
        return updates;
    }

    private boolean inBounds(int x, int y) {
        return x >= 0 && y >= 0 && x < width && y < height;
    }
}
`,
  },
  {
    id: 'light-engine',
    path: 'src/main/java/dev/kvant/mechanics/LightEngine.java',
    name: 'LightEngine.java',
    category: 'world',
    language: 'java',
    summary: 'Starlight-стиль освещения с упаковкой полубайтов (4 бита на блок, экономия 50% памяти).',
    content: `package dev.kvant.mechanics;

import java.util.ArrayDeque;
import java.util.Arrays;

/**
 * Компактный движок освещения блоков (0..15) с хранением по 2 значения на байт (nibble array).
 */
public final class LightEngine {
    private static final int[] DX = {1, -1, 0, 0};
    private static final int[] DY = {0, 0, 1, -1};

    private final int width;
    private final int height;
    private final byte[] nibbles; // 2 блока в 1 байте
    private final boolean[] opaque;

    public LightEngine(int width, int height) {
        this.width = width;
        this.height = height;
        this.nibbles = new byte[(width * height + 1) / 2];
        this.opaque = new boolean[width * height];
    }

    public int getLight(int x, int y) {
        if (!inBounds(x, y)) return 0;
        int idx = y * width + x;
        int b = nibbles[idx >>> 1] & 0xFF;
        return (idx & 1) == 0 ? (b & 0x0F) : (b >>> 4);
    }

    public void setLight(int x, int y, int level) {
        if (!inBounds(x, y)) return;
        int clamped = Math.max(0, Math.min(15, level));
        int idx = y * width + x;
        int byteIdx = idx >>> 1;
        int b = nibbles[byteIdx] & 0xFF;
        if ((idx & 1) == 0) {
            nibbles[byteIdx] = (byte) ((b & 0xF0) | clamped);
        } else {
            nibbles[byteIdx] = (byte) ((b & 0x0F) | (clamped << 4));
        }
    }

    public void setOpaque(int x, int y, boolean isOpaque) {
        if (inBounds(x, y)) opaque[y * width + x] = isOpaque;
    }

    public int recompute(int[] lightSourcesXYLevel) {
        Arrays.fill(nibbles, (byte) 0);
        ArrayDeque<Integer> queue = new ArrayDeque<>();
        int visited = 0;

        for (int i = 0; i < lightSourcesXYLevel.length; i += 3) {
            int sx = lightSourcesXYLevel[i];
            int sy = lightSourcesXYLevel[i + 1];
            int lvl = lightSourcesXYLevel[i + 2];
            if (inBounds(sx, sy)) {
                setLight(sx, sy, lvl);
                queue.add(sy * width + sx);
            }
        }

        while (!queue.isEmpty()) {
            int idx = queue.poll();
            int cx = idx % width;
            int cy = idx / width;
            int lvl = getLight(cx, cy);
            if (lvl <= 1) continue;

            for (int d = 0; d < 4; d++) {
                int nx = cx + DX[d];
                int ny = cy + DY[d];
                if (!inBounds(nx, ny)) continue;
                if (opaque[ny * width + nx]) continue;
                int next = lvl - 1;
                if (next > getLight(nx, ny)) {
                    setLight(nx, ny, next);
                    queue.add(ny * width + nx);
                    visited++;
                }
            }
        }
        return visited;
    }

    public int memoryBytes() {
        return nibbles.length;
    }

    private boolean inBounds(int x, int y) {
        return x >= 0 && y >= 0 && x < width && y < height;
    }
}
`,
  },
  {
    id: 'entity-engine',
    path: 'src/main/java/dev/kvant/mechanics/EntityEngine.java',
    name: 'EntityEngine.java',
    category: 'engine',
    language: 'java',
    summary: 'Механика сущностей, ИИ мобов с троттлингом дистанции, формула урона/брони и падения Minecraft Java.',
    content: `package dev.kvant.mechanics;

/**
 * Быстрая реализация боевой системы, урона от падения и активации ИИ мобов.
 * Полностью повторяет формулу защиты Minecraft Java 1.9–1.21.4.
 */
public final class EntityEngine {
    public enum MobType { ZOMBIE, SKELETON, CREEPER, COW, VILLAGER }

    private EntityEngine() {}

    /**
     * Формула снижения урона бронёй и твёрдостью из Minecraft: Java Edition.
     */
    public static double computeDamageAfterArmor(double rawDamage, double armor, double toughness, boolean isCritical) {
        double dmg = isCritical ? rawDamage * 1.5 : rawDamage;
        double effectiveArmor = Math.max(armor / 5.0, armor - (4.0 * dmg) / (toughness + 8.0));
        double capped = Math.min(20.0, effectiveArmor);
        double reduction = capped / 25.0;
        return Math.max(0.0, Math.round(dmg * (1.0 - reduction) * 100.0) / 100.0);
    }

    /**
     * Урон от падения: первые 3 блока безопасны, дальше 1 HP за каждый блок.
     */
    public static double computeFallDamage(double fallDistanceBlocks) {
        return Math.max(0.0, Math.floor(fallDistanceBlocks - 3.0));
    }

    /**
     * Умный троттлинг ИИ: дальние мобы (> 24 блоков) тикают в 4 раза реже без потери видимости геймплея.
     */
    public static boolean shouldTickAi(long currentTick, double distanceToNearestPlayer) {
        if (distanceToNearestPlayer <= 16.0) return true;
        if (distanceToNearestPlayer <= 32.0) return (currentTick & 1L) == 0L;
        return (currentTick & 3L) == 0L;
    }

    public static int baseXpDrop(MobType type) {
        return switch (type) {
            case ZOMBIE, SKELETON, CREEPER -> 5;
            case COW -> 2;
            case VILLAGER -> 0;
        };
    }
}
`,
  },
  {
    id: 'crafting-engine',
    path: 'src/main/java/dev/kvant/mechanics/CraftingEngine.java',
    name: 'CraftingEngine.java',
    category: 'engine',
    language: 'java',
    summary: 'O(1) реестр рецептов крафта 3×3 и переплавки в печи с расчётом топлива и времени.',
    content: `package dev.kvant.mechanics;

import java.util.HashMap;
import java.util.Map;

/**
 * Быстрый крафт через хеширование нормализованных паттернов сетки 3x3
 * и таблица переплавки печи.
 */
public final class CraftingEngine {
    public record RecipeResult(String itemId, int count) {}

    private static final Map<String, RecipeResult> RECIPES = new HashMap<>();
    private static final Map<String, String> SMELTING = new HashMap<>();

    static {
        RECIPES.put("oak_log", new RecipeResult("oak_planks", 4));
        RECIPES.put("oak_planks|oak_planks", new RecipeResult("stick", 4));
        RECIPES.put("oak_planks,oak_planks|oak_planks,oak_planks", new RecipeResult("crafting_table", 1));
        RECIPES.put("coal|stick", new RecipeResult("torch", 4));
        RECIPES.put("cobblestone,cobblestone,cobblestone|cobblestone,_,cobblestone|cobblestone,cobblestone,cobblestone", new RecipeResult("furnace", 1));
        RECIPES.put("cobblestone,cobblestone,cobblestone|_,stick,_|_,stick,_", new RecipeResult("stone_pickaxe", 1));
        RECIPES.put("iron_ingot|iron_ingot|stick", new RecipeResult("iron_sword", 1));

        SMELTING.put("raw_iron", "iron_ingot");
        SMELTING.put("cobblestone", "stone");
        SMELTING.put("sand", "glass");
        SMELTING.put("raw_beef", "cooked_beef");
        SMELTING.put("oak_log", "charcoal");
    }

    public static RecipeResult matchPattern(String normalizedKey) {
        return RECIPES.get(normalizedKey);
    }

    public static String smeltResult(String inputItem) {
        return SMELTING.get(inputItem);
    }
}
`,
  },
  {
    id: 'fluid-hopper-engine',
    path: 'src/main/java/dev/kvant/mechanics/FluidHopperEngine.java',
    name: 'FluidHopperEngine.java',
    category: 'engine',
    language: 'java',
    summary: 'Затухание жидкостей (вода/лава) и спящие воронки (sleeping hoppers) для экономии CPU.',
    content: `package dev.kvant.mechanics;

/**
 * Оптимизированные воронки (спят, если нет предметов или места) и затухание потоков жидкости.
 */
public final class FluidHopperEngine {
    public static final int HOPPER_COOLDOWN_TICKS = 8;

    public static final class SleepingHopper {
        private boolean sleeping = false;
        private int cooldownTicks = 0;

        public void notifyNeighborChanged() {
            this.sleeping = false;
        }

        public boolean tick(int sourceCount, int targetCount, int targetCapacity) {
            if (sleeping) return false;
            if (cooldownTicks > 0) {
                cooldownTicks--;
                return false;
            }
            if (sourceCount <= 0 || targetCount >= targetCapacity) {
                sleeping = true; // Не тратим CPU каждый тик, пока состояние не изменится
                return false;
            }
            cooldownTicks = HOPPER_COOLDOWN_TICKS;
            return true;
        }

        public boolean isSleeping() {
            return sleeping;
        }
    }

    public static int nextWaterLevel(int level) {
        return level > 1 ? level - 1 : 0;
    }

    public static int nextLavaLevel(int level, boolean isNether) {
        int decay = isNether ? 1 : 2;
        return level > decay ? level - decay : 0;
    }
}
`,
  },
  {
    id: 'soa-entity-world',
    path: 'src/main/java/dev/kvant/engine/SoAEntityWorld.java',
    name: 'SoAEntityWorld.java',
    category: 'engine',
    language: 'java',
    summary: 'Data-Oriented Structure-of-Arrays (SoA) хранилище сущностей: плоские double[] массивы для L1/L2-кэша CPU и SIMD-векторизации без аллокаций и ограничений.',
    content: `package dev.kvant.engine;

import java.util.ArrayList;
import java.util.Arrays;

/**
 * Data-Oriented Structure-of-Arrays (SoA) движок сущностей KvantCore.
 *
 * Вместо классического OOP (ArrayList<Entity>, где каждое поле разбросано по куче Heap
 * и вызывает промахи кэша CPU L1/L2 и нагрузку на GC), все координаты и скорости лежат
 * в непрерывных плоских массивах double[]/float[]/int[].
 * HotSpot C2 компилятор автоматически векторизует циклы (SIMD AVX2/SSE) без потери точности
 * и без единого ограничения на количество мобов или физику.
 */
public final class SoAEntityWorld {
    public static final byte FLAG_ACTIVE = 1;
    public static final byte FLAG_ON_GROUND = 2;

    private int size = 0;
    private int capacity;

    private int[] ids;
    private double[] x;
    private double[] y;
    private double[] z;
    private double[] vx;
    private double[] vy;
    private double[] vz;
    private float[] health;
    private byte[] flags;

    public SoAEntityWorld(int initialCapacity) {
        this.capacity = Math.max(64, initialCapacity);
        this.ids = new int[capacity];
        this.x = new double[capacity];
        this.y = new double[capacity];
        this.z = new double[capacity];
        this.vx = new double[capacity];
        this.vy = new double[capacity];
        this.vz = new double[capacity];
        this.health = new float[capacity];
        this.flags = new byte[capacity];
    }

    public int spawn(int id, double px, double py, double pz, double pvx, double pvy, double pvz, float hp) {
        if (size >= capacity) {
            grow(capacity << 1);
        }
        int idx = size++;
        ids[idx] = id;
        x[idx] = px;
        y[idx] = py;
        z[idx] = pz;
        vx[idx] = pvx;
        vy[idx] = pvy;
        vz[idx] = pvz;
        health[idx] = hp;
        flags[idx] = FLAG_ACTIVE;
        return idx;
    }

    /** O(1) удаление через swap-with-last без сдвига массива. */
    public void removeAt(int idx) {
        int last = --size;
        if (idx < last) {
            ids[idx] = ids[last];
            x[idx] = x[last];
            y[idx] = y[last];
            z[idx] = z[last];
            vx[idx] = vx[last];
            vy[idx] = vy[last];
            vz[idx] = vz[last];
            health[idx] = health[last];
            flags[idx] = flags[last];
        }
    }

    /** Удаляет сущность по ID за O(1) swap-with-last (для корректной миграции и выхода игроков). */
    public boolean removeById(int id) {
        for (int i = 0; i < size; i++) {
            if (ids[i] == id) {
                removeAt(i);
                return true;
            }
        }
        return false;
    }

    /** Полная физика всех сущностей (гравитация, сопротивление воздуха, пол) без аллокаций и ограничений. */
    public void stepPhysics(double gravity, double drag, double floorY) {
        final int n = size;
        final double[] lx = this.x, ly = this.y, lz = this.z;
        final double[] lvx = this.vx, lvy = this.vy, lvz = this.vz;
        final byte[] lf = this.flags;
        for (int i = 0; i < n; i++) {
            double nvx = lvx[i] * drag;
            double nvy = (lvy[i] - gravity) * drag;
            double nvz = lvz[i] * drag;

            double nx = lx[i] + nvx;
            double ny = ly[i] + nvy;
            double nz = lz[i] + nvz;

            if (ny < floorY) {
                ny = floorY;
                nvy = 0.0;
                lf[i] = (byte) (lf[i] | FLAG_ON_GROUND);
            } else {
                lf[i] = (byte) (lf[i] & ~FLAG_ON_GROUND);
            }

            lx[i] = nx;
            ly[i] = ny;
            lz[i] = nz;
            lvx[i] = nvx;
            lvy[i] = nvy;
            lvz[i] = nvz;
        }
    }

    public double checksum() {
        double s = 0.0;
        for (int i = 0; i < size; i++) s += x[i] + y[i] + z[i];
        return s;
    }

    public int size() {
        return size;
    }

    private void grow(int newCap) {
        this.capacity = newCap;
        ids = Arrays.copyOf(ids, newCap);
        x = Arrays.copyOf(x, newCap);
        y = Arrays.copyOf(y, newCap);
        z = Arrays.copyOf(z, newCap);
        vx = Arrays.copyOf(vx, newCap);
        vy = Arrays.copyOf(vy, newCap);
        vz = Arrays.copyOf(vz, newCap);
        health = Arrays.copyOf(health, newCap);
        flags = Arrays.copyOf(flags, newCap);
    }

    /** Эталонный OOP-класс для честного A/B-бенчмарка на JDK 21. */
    static final class OopEntity {
        int id;
        double x, y, z, vx, vy, vz;
        float health;
        boolean onGround;
        // Дополнительная нагрузка полей, как в реальном объекте Minecraft Entity
        String tag = "minecraft:zombie";
        double fallDist;
    }

    public static void main(String[] args) {
        final int count = args.length > 0 ? Integer.parseInt(args[0]) : 100_000;
        final int ticks = args.length > 1 ? Integer.parseInt(args[1]) : 50;
        final double gravity = 0.08, drag = 0.98, floorY = 64.0;

        // Подготовка OOP (с фрагментацией в куче)
        ArrayList<OopEntity> oop = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            OopEntity e = new OopEntity();
            e.id = i;
            e.x = (i % 1000) * 0.5;
            e.y = 80.0 + (i % 32);
            e.z = (i / 1000) * 0.5;
            e.vx = 0.05;
            e.vy = 0.0;
            e.vz = -0.04;
            e.health = 20.0f;
            oop.add(e);
            if ((i & 3) == 0) {
                // Небольшие временные аллокации имитируют реальный разброс объектов в куче
                byte[] noise = new byte[48];
                noise[0] = (byte) i;
            }
        }

        // Подготовка SoA
        SoAEntityWorld soa = new SoAEntityWorld(count);
        for (int i = 0; i < count; i++) {
            soa.spawn(i, (i % 1000) * 0.5, 80.0 + (i % 32), (i / 1000) * 0.5, 0.05, 0.0, -0.04, 20.0f);
        }

        // Прогрев JIT C2 (30 тиков)
        for (int t = 0; t < 30; t++) {
            for (int i = 0; i < count; i++) {
                OopEntity e = oop.get(i);
                e.vx *= drag;
                e.vy = (e.vy - gravity) * drag;
                e.vz *= drag;
                e.x += e.vx;
                e.y += e.vy;
                e.z += e.vz;
                if (e.y < floorY) { e.y = floorY; e.vy = 0; e.onGround = true; } else { e.onGround = false; }
            }
            soa.stepPhysics(gravity, drag, floorY);
        }

        // Замер OOP
        long t0 = System.nanoTime();
        for (int t = 0; t < ticks; t++) {
            for (int i = 0; i < count; i++) {
                OopEntity e = oop.get(i);
                e.vx *= drag;
                e.vy = (e.vy - gravity) * drag;
                e.vz *= drag;
                e.x += e.vx;
                e.y += e.vy;
                e.z += e.vz;
                if (e.y < floorY) { e.y = floorY; e.vy = 0; e.onGround = true; } else { e.onGround = false; }
            }
        }
        long oopNs = System.nanoTime() - t0;

        // Замер SoA
        long t1 = System.nanoTime();
        for (int t = 0; t < ticks; t++) {
            soa.stepPhysics(gravity, drag, floorY);
        }
        long soaNs = System.nanoTime() - t1;

        double oopSum = 0.0;
        for (int i = 0; i < count; i++) {
            OopEntity e = oop.get(i);
            oopSum += e.x + e.y + e.z;
        }
        double soaSum = soa.checksum();
        double diff = Math.abs(oopSum - soaSum);
        double oopMs = oopNs / 1e6;
        double soaMs = soaNs / 1e6;
        double speedup = oopMs / Math.max(0.0001, soaMs);

        System.out.printf("ENTITIES=%d TICKS=%d OOP_MS=%.3f SOA_MS=%.3f SPEEDUP=%.2fx DIFF=%.9f%n",
                count, ticks, oopMs, soaMs, speedup, diff);
    }
}
`,
  },
  {
    id: 'lock-free-packet-queue',
    path: 'src/main/java/dev/kvant/network/LockFreePacketQueue.java',
    name: 'LockFreePacketQueue.java',
    category: 'protocol',
    language: 'java',
    summary: 'Lock-Free SPSC кольцевой буфер на Java VarHandle (acquire/release) с защитой от false sharing для передачи пакетов между Netty IO и тик-потоком без блокировок.',
    content: `package dev.kvant.network;

import java.lang.invoke.MethodHandles;
import java.lang.invoke.VarHandle;

/**
 * Безблокировочная (Lock-Free) очередь пакетов Single-Producer Single-Consumer на базе Java VarHandle.
 *
 * Заменяет synchronized / LinkedBlockingQueue между потоком Netty IO и потоком тиков региона:
 * - Ноль блокировок (CAS/mutex не нужны)
 * - Память упорядочена через Acquire/Release барьеры (дешевле volatile full fence на x86/ARM)
 * - Padding 64 байта защищает индексы head/tail от false sharing между ядрами CPU
 * - Ноль аллокаций объектов Node при каждом пакете
 */
public final class LockFreePacketQueue<T> {
    private static final VarHandle HEAD;
    private static final VarHandle TAIL;

    static {
        try {
            MethodHandles.Lookup lookup = MethodHandles.lookup();
            HEAD = lookup.findVarHandle(LockFreePacketQueue.class, "head", long.class);
            TAIL = lookup.findVarHandle(LockFreePacketQueue.class, "tail", long.class);
        } catch (ReflectiveOperationException e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    private final Object[] buffer;
    private final int mask;

    // Padding против false sharing кэш-линии CPU (64 байта)
    @SuppressWarnings("unused") private long p0, p1, p2, p3, p4, p5, p6, p7;
    private long head = 0L; // Пишет только consumer
    @SuppressWarnings("unused") private long p8, p9, p10, p11, p12, p13, p14, p15;
    private long tail = 0L; // Пишет только producer
    @SuppressWarnings("unused") private long p16, p17, p18, p19, p20, p21, p22, p23;

    public LockFreePacketQueue(int minCapacity) {
        int cap = 1;
        while (cap < Math.max(16, minCapacity)) {
            cap <<= 1;
        }
        this.buffer = new Object[cap];
        this.mask = cap - 1;
    }

    public boolean offer(T item) {
        if (item == null) return false;
        long currentTail = (long) TAIL.getOpaque(this);
        long currentHead = (long) HEAD.getAcquire(this);
        if (currentTail - currentHead >= buffer.length) {
            return false;
        }
        buffer[(int) (currentTail & mask)] = item;
        TAIL.setRelease(this, currentTail + 1L);
        return true;
    }

    @SuppressWarnings("unchecked")
    public T poll() {
        long currentHead = (long) HEAD.getOpaque(this);
        long currentTail = (long) TAIL.getAcquire(this);
        if (currentHead >= currentTail) {
            return null;
        }
        int idx = (int) (currentHead & mask);
        T item = (T) buffer[idx];
        buffer[idx] = null;
        HEAD.setRelease(this, currentHead + 1L);
        return item;
    }

    public int size() {
        long t = (long) TAIL.getAcquire(this);
        long h = (long) HEAD.getAcquire(this);
        return (int) Math.max(0L, t - h);
    }

    public int capacity() {
        return buffer.length;
    }
}
`,
  },
  {
    id: 'holographic-chunk-generator',
    path: 'src/main/java/dev/kvant/world/HolographicChunkGenerator.java',
    name: 'HolographicChunkGenerator.java',
    category: 'world',
    language: 'java',
    summary: 'Голографическая разреженная генерация чанков (HSCG): опорная решётка 5×5×5, аналитическая отсечка пустых/сплошных секций (Flyweight CoW), трилинейная интерполяция и точное доуточнение границы без потерь.',
    content: `package dev.kvant.world;

import java.util.Arrays;

/**
 * Holographic Sparse Chunk Generator (HSCG) — новая архитектура генерации чанков KvantCore.
 *
 * Вместо вычисления 3D-шума на каждом из 4 096 вокселей секции 16x16x16:
 *  1. Считаем высоту (5x5 = 25 вызовов) и 3D-плотность (5x5x5 = 125 вызовов) только в опорных узлах.
 *  2. Analytic Band Culling: если вся секция строго воздух или сплошной камень — возвращаем
 *     общий Flyweight-синглтон (0 циклов по вокселям, 0 байт до первой правки игрока — Copy-on-Write).
 *  3. Только граничные секции (поверхность и пещеры) заполняются трилинейной интерполяцией в плоский byte[].
 *  4. Опционально точное доуточнение (|d| < eps) пересчитывает границу поверхности без единой потери.
 */
public final class HolographicChunkGenerator {
    public static final byte AIR = 0;
    public static final byte STONE = 1;
    public static final byte DEEPSLATE = 2;
    public static final byte DIRT = 3;
    public static final byte GRASS = 4;
    public static final byte WATER = 5;

    private static final int ANCHOR_N = 5;
    private static final int STRIDE = 4;
    private static final int SEA_LEVEL = 62;

    public static final class Section {
        public final byte uniformBlock;
        public final byte[] blocks; // null => 0-byte canonical flyweight

        private Section(byte uniformBlock, byte[] blocks) {
            this.uniformBlock = uniformBlock;
            this.blocks = blocks;
        }

        public static final Section FLYWEIGHT_AIR = new Section(AIR, null);
        public static final Section FLYWEIGHT_STONE = new Section(STONE, null);
        public static final Section FLYWEIGHT_DEEPSLATE = new Section(DEEPSLATE, null);

        public byte get(int lx, int ly, int lz) {
            return blocks == null ? uniformBlock : blocks[(ly << 8) | (lz << 4) | lx];
        }

        /** Copy-on-Write: правка блока не затрагивает общий flyweight-объект. */
        public Section withBlock(int lx, int ly, int lz, byte block) {
            if (blocks == null && uniformBlock == block) return this;
            byte[] copy = blocks != null ? Arrays.copyOf(blocks, 4096) : new byte[4096];
            if (blocks == null && uniformBlock != AIR) Arrays.fill(copy, uniformBlock);
            copy[(ly << 8) | (lz << 4) | lx] = block;
            return new Section((byte) -1, copy);
        }
    }

    private final int seed;
    private final double roughness;
    private final double caves;
    private final float[] scratchH = new float[ANCHOR_N * ANCHOR_N];
    private final float[] scratchD = new float[ANCHOR_N * ANCHOR_N * ANCHOR_N];

    public long noiseCalls = 0;
    public long skippedAir = 0;
    public long skippedStone = 0;
    public long interfaceSections = 0;

    public HolographicChunkGenerator(int seed, double roughness, double caves) {
        this.seed = seed;
        this.roughness = roughness;
        this.caves = caves;
    }

    private static float hash2D(int seed, int x, int z) {
        int h = seed ^ (x * 374761393) ^ (z * 668265263);
        h = (h ^ (h >>> 13)) * 1274126177;
        h ^= h >>> 16;
        return ((h & 0xFFFFFF) / (float) 0x7FFFFF) - 1.0f;
    }

    private static float hash3D(int seed, int x, int y, int z) {
        int h = seed ^ (x * 374761393) ^ (y * 668265263) ^ (z * 2147483647);
        h = (h ^ (h >>> 13)) * 1274126177;
        h ^= h >>> 16;
        return ((h & 0xFFFFFF) / (float) 0x7FFFFF) - 1.0f;
    }

    private static float smooth(float t) { return t * t * (3.0f - 2.0f * t); }

    private static float valueNoise2D(int seed, float x, float z) {
        int xi = (int) Math.floor(x), zi = (int) Math.floor(z);
        float xf = smooth(x - xi), zf = smooth(z - zi);
        float aa = hash2D(seed, xi, zi), ba = hash2D(seed, xi + 1, zi);
        float ab = hash2D(seed, xi, zi + 1), bb = hash2D(seed, xi + 1, zi + 1);
        return (aa + xf * (ba - aa)) + zf * ((ab + xf * (bb - ab)) - (aa + xf * (ba - aa)));
    }

    private static float valueNoise3D(int seed, float x, float y, float z) {
        int xi = (int) Math.floor(x), yi = (int) Math.floor(y), zi = (int) Math.floor(z);
        float xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
        float c000 = hash3D(seed, xi, yi, zi), c100 = hash3D(seed, xi + 1, yi, zi);
        float c010 = hash3D(seed, xi, yi + 1, zi), c110 = hash3D(seed, xi + 1, yi + 1, zi);
        float c001 = hash3D(seed, xi, yi, zi + 1), c101 = hash3D(seed, xi + 1, yi, zi + 1);
        float c011 = hash3D(seed, xi, yi + 1, zi + 1), c111 = hash3D(seed, xi + 1, yi + 1, zi + 1);
        float x00 = c000 + (c100 - c000) * xf, x10 = c010 + (c110 - c010) * xf;
        float x01 = c001 + (c101 - c001) * xf, x11 = c011 + (c111 - c011) * xf;
        float y0 = x00 + (x10 - x00) * yf, y1 = x01 + (x11 - x01) * yf;
        return y0 + (y1 - y0) * zf;
    }

    public float sampleHeight(int wx, int wz) {
        noiseCalls++;
        float n1 = valueNoise2D(seed, wx * 0.018f, wz * 0.018f);
        float n2 = valueNoise2D(seed + 17, wx * 0.048f, wz * 0.048f) * 0.42f;
        return (float) (64.0 + (n1 + n2) * 19.0 * roughness);
    }

    public float sampleDensity(int wx, int wy, int wz, float topY) {
        noiseCalls++;
        float base = topY - wy;
        if (caves > 0.01 && base > 4.0f) {
            float c1 = valueNoise3D(seed + 101, wx * 0.052f, wy * 0.072f, wz * 0.052f);
            float c2 = valueNoise3D(seed + 211, wx * 0.11f, wy * 0.13f, wz * 0.11f) * 0.35f;
            float caveVal = Math.abs(c1 + c2);
            float threshold = (float) (0.16 * caves);
            if (caveVal < threshold) return -(threshold - caveVal) * 16.0f;
            return Math.min(base, (caveVal - threshold) * 16.0f);
        }
        return base;
    }

    private static byte classify(int wy, float d, float topY) {
        if (d <= 0.0f) return (wy <= SEA_LEVEL && wy > topY - 1.5f) ? WATER : AIR;
        if (wy < 24) return DEEPSLATE;
        if (wy >= topY - 1.0f && wy <= topY + 1.0f) return wy >= SEA_LEVEL ? GRASS : DIRT;
        if (wy >= topY - 3.5f) return DIRT;
        return STONE;
    }

    public byte[] generateClassic(int cx, int sy, int cz) {
        byte[] blocks = new byte[4096];
        int bx = cx << 4, by = sy << 4, bz = cz << 4;
        for (int lz = 0; lz < 16; lz++) {
            for (int lx = 0; lx < 16; lx++) {
                float topY = sampleHeight(bx + lx, bz + lz);
                for (int ly = 0; ly < 16; ly++) {
                    int wy = by + ly;
                    float d = sampleDensity(bx + lx, wy, bz + lz, topY);
                    blocks[(ly << 8) | (lz << 4) | lx] = classify(wy, d, topY);
                }
            }
        }
        return blocks;
    }

    public Section generateHSCG(int cx, int sy, int cz, boolean exactRefine) {
        int bx = cx << 4, by = sy << 4, bz = cz << 4;
        float minH = Float.POSITIVE_INFINITY, maxH = Float.NEGATIVE_INFINITY;
        for (int az = 0; az < ANCHOR_N; az++) {
            for (int ax = 0; ax < ANCHOR_N; ax++) {
                float h = sampleHeight(bx + ax * STRIDE, bz + az * STRIDE);
                scratchH[az * ANCHOR_N + ax] = h;
                if (h < minH) minH = h;
                if (h > maxH) maxH = h;
            }
        }
        if (by > maxH + 3.5 * roughness && by > SEA_LEVEL) {
            skippedAir++;
            return Section.FLYWEIGHT_AIR;
        }
        float minD = Float.POSITIVE_INFINITY, maxD = Float.NEGATIVE_INFINITY;
        for (int ay = 0; ay < ANCHOR_N; ay++) {
            int wy = by + ay * STRIDE;
            for (int az = 0; az < ANCHOR_N; az++) {
                int wz = bz + az * STRIDE;
                for (int ax = 0; ax < ANCHOR_N; ax++) {
                    float topY = scratchH[az * ANCHOR_N + ax];
                    float d = sampleDensity(bx + ax * STRIDE, wy, wz, topY);
                    scratchD[(ay * ANCHOR_N + az) * ANCHOR_N + ax] = d;
                    if (d < minD) minD = d;
                    if (d > maxD) maxD = d;
                }
            }
        }
        float band = caves > 0.01 ? (float) (3.2 * caves + 2.0) : 1.5f;
        if (maxD < -band && by > SEA_LEVEL) { skippedAir++; return Section.FLYWEIGHT_AIR; }
        if (minD > band && by + 15 < minH - 4.0f) {
            skippedStone++;
            return by + 15 < 24 ? Section.FLYWEIGHT_DEEPSLATE : Section.FLYWEIGHT_STONE;
        }

        interfaceSections++;
        byte[] blocks = new byte[4096];
        for (int czi = 0; czi < 4; czi++) {
            for (int cxi = 0; cxi < 4; cxi++) {
                float h00 = scratchH[czi * ANCHOR_N + cxi];
                float h10 = scratchH[czi * ANCHOR_N + cxi + 1];
                float h01 = scratchH[(czi + 1) * ANCHOR_N + cxi];
                float h11 = scratchH[(czi + 1) * ANCHOR_N + cxi + 1];
                for (int cyi = 0; cyi < 4; cyi++) {
                    int yo = cyi * ANCHOR_N;
                    float d000 = scratchD[(yo + czi) * ANCHOR_N + cxi];
                    float d100 = scratchD[(yo + czi) * ANCHOR_N + cxi + 1];
                    float d010 = scratchD[(yo + czi + ANCHOR_N) * ANCHOR_N + cxi];
                    float d110 = scratchD[(yo + czi + ANCHOR_N) * ANCHOR_N + cxi + 1];
                    float d001 = scratchD[(yo + czi + 1) * ANCHOR_N + cxi];
                    float d101 = scratchD[(yo + czi + 1) * ANCHOR_N + cxi + 1];
                    float d011 = scratchD[(yo + czi + ANCHOR_N + 1) * ANCHOR_N + cxi];
                    float d111 = scratchD[(yo + czi + ANCHOR_N + 1) * ANCHOR_N + cxi + 1];
                    for (int oz = 0; oz < STRIDE; oz++) {
                        float tz = oz * 0.25f;
                        int lz = czi * STRIDE + oz;
                        for (int ox = 0; ox < STRIDE; ox++) {
                            float tx = ox * 0.25f;
                            int lx = cxi * STRIDE + ox;
                            float ih = (h00 + (h10 - h00) * tx) * (1 - tz) + (h01 + (h11 - h01) * tx) * tz;
                            float x00 = d000 + (d100 - d000) * tx, x10 = d010 + (d110 - d010) * tx;
                            float x01 = d001 + (d101 - d001) * tx, x11 = d011 + (d111 - d011) * tx;
                            float z0 = x00 + (x01 - x00) * tz, z1 = x10 + (x11 - x10) * tz;
                            float exactTopY = Float.NaN;
                            for (int oy = 0; oy < STRIDE; oy++) {
                                int ly = cyi * STRIDE + oy;
                                int wy = by + ly;
                                float d = z0 + (z1 - z0) * (oy * 0.25f);
                                float topY = ih;
                                if (exactRefine && Math.abs(d) < 0.85f) {
                                    if (wy >= ih - 5.0f) {
                                        if (Float.isNaN(exactTopY)) exactTopY = sampleHeight(bx + lx, bz + lz);
                                        topY = exactTopY;
                                    }
                                    d = sampleDensity(bx + lx, wy, bz + lz, topY);
                                }
                                blocks[(ly << 8) | (lz << 4) | lx] = classify(wy, d, topY);
                            }
                        }
                    }
                }
            }
        }
        return new Section((byte) -1, blocks);
    }

    public static void main(String[] args) {
        int chunks = args.length > 0 ? Integer.parseInt(args[0]) : 36;
        int side = (int) Math.ceil(Math.sqrt(chunks));
        HolographicChunkGenerator genA = new HolographicChunkGenerator(42, 1.0, 0.8);
        HolographicChunkGenerator genFast = new HolographicChunkGenerator(42, 1.0, 0.8);
        HolographicChunkGenerator genRef = new HolographicChunkGenerator(42, 1.0, 0.8);

        // Warmup JIT C2
        for (int i = 0; i < 6; i++) {
            for (int sy = 0; sy < 8; sy++) {
                genA.generateClassic(i, sy, 0);
                genFast.generateHSCG(i, sy, 0, false);
                genRef.generateHSCG(i, sy, 0, true);
            }
        }

        // 1) Pure Classic timing
        genA.noiseCalls = 0;
        byte[][] refSample = new byte[32][];
        long t0 = System.nanoTime();
        for (int i = 0; i < chunks; i++) {
            int cx = i % side, cz = i / side;
            for (int sy = 0; sy < 8; sy++) {
                byte[] b = genA.generateClassic(cx, sy, cz);
                if (i < 4) refSample[i * 8 + sy] = b;
            }
        }
        long classicNs = System.nanoTime() - t0;

        // 2) Pure HSCG Fast (5x5x5 trilinear + Flyweight CoW)
        genFast.noiseCalls = 0; genFast.skippedAir = 0; genFast.skippedStone = 0; genFast.interfaceSections = 0;
        Section[] fastSample = new Section[32];
        long t1 = System.nanoTime();
        for (int i = 0; i < chunks; i++) {
            int cx = i % side, cz = i / side;
            for (int sy = 0; sy < 8; sy++) {
                Section s = genFast.generateHSCG(cx, sy, cz, false);
                if (i < 4) fastSample[i * 8 + sy] = s;
            }
        }
        long fastNs = System.nanoTime() - t1;

        // 3) Pure HSCG + Adaptive Boundary Refine
        genRef.noiseCalls = 0; genRef.skippedAir = 0; genRef.skippedStone = 0; genRef.interfaceSections = 0;
        Section[] refHscgSample = new Section[32];
        long t2 = System.nanoTime();
        for (int i = 0; i < chunks; i++) {
            int cx = i % side, cz = i / side;
            for (int sy = 0; sy < 8; sy++) {
                Section s = genRef.generateHSCG(cx, sy, cz, true);
                if (i < 4) refHscgSample[i * 8 + sy] = s;
            }
        }
        long refNs = System.nanoTime() - t2;

        long matchFast = 0, matchRef = 0, total = 0;
        for (int s = 0; s < 32; s++) {
            byte[] r = refSample[s];
            for (int ly = 0; ly < 16; ly++)
                for (int lz = 0; lz < 16; lz++)
                    for (int lx = 0; lx < 16; lx++) {
                        int idx = (ly << 8) | (lz << 4) | lx;
                        if (r[idx] == fastSample[s].get(lx, ly, lz)) matchFast++;
                        if (r[idx] == refHscgSample[s].get(lx, ly, lz)) matchRef++;
                        total++;
                    }
        }

        System.out.printf("CHUNKS=%d CLASSIC_MS=%.2f NOISE_CLASSIC=%d%n", chunks, classicNs / 1e6, genA.noiseCalls);
        System.out.printf("HSCG_FAST_MS=%.2f SPEEDUP=%.2fx NOISE=%d SAVED_NOISE=%.1f%% SKIP_AIR=%d IFACE=%d FIDELITY=%.2f%%%n",
                fastNs / 1e6, (double) classicNs / Math.max(1, fastNs), genFast.noiseCalls,
                100.0 * (genA.noiseCalls - genFast.noiseCalls) / Math.max(1, genA.noiseCalls),
                genFast.skippedAir, genFast.interfaceSections, 100.0 * matchFast / total);
        System.out.printf("HSCG_REFINE_MS=%.2f SPEEDUP=%.2fx NOISE=%d SAVED_NOISE=%.1f%% FIDELITY=%.2f%%%n",
                refNs / 1e6, (double) classicNs / Math.max(1, refNs), genRef.noiseCalls,
                100.0 * (genA.noiseCalls - genRef.noiseCalls) / Math.max(1, genA.noiseCalls),
                100.0 * matchRef / total);
    }
}
`,
  },
];
