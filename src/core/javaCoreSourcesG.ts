import type { JavaSourceFile } from './javaCoreSourcesA';

export const JAVA_SOURCES_PART_G: JavaSourceFile[] = [
  {
    id: 'item-catalog',
    path: 'src/main/java/dev/kvant/world/ItemCatalog.java',
    name: 'ItemCatalog.java',
    category: 'world',
    language: 'java',
    summary: 'Каталог точных ID блоков, предметов, света, прозрачности, урона и стаков Minecraft 1.21.4.',
    content: `package dev.kvant.world;

import java.util.HashMap;
import java.util.Map;

/**
 * Точные ID блоков и предметов Minecraft 1.21.4 (протокол 769) из PrismarineJS minecraft-data.
 * Используется для реальной установки блоков из руки, света 3D (факел/лампа/лава),
 * инвентаря, /give, /setblock, /fill и базового PvP-урона.
 */
public final class ItemCatalog {
    public record BlockDef(String name, int defaultState, boolean transparent, int emitLight) {}
    public record ItemDef(String name, int id, int maxStack, int blockState, float attackDamage, int nutrition) {}

    private static final Map<String, BlockDef> BLOCKS_BY_NAME = new HashMap<>();
    private static final Map<Integer, BlockDef> BLOCKS_BY_STATE = new HashMap<>();
    private static final Map<String, ItemDef> ITEMS_BY_NAME = new HashMap<>();
    private static final Map<Integer, ItemDef> ITEMS_BY_ID = new HashMap<>();

    static {
        // Основные строительные, природные, руды, свет и декор (точные defaultState 1.21.4)
        regBlock("air", 0, true, 0);
        regBlock("stone", 1, false, 0);
        regBlock("granite", 2, false, 0);
        regBlock("diorite", 4, false, 0);
        regBlock("andesite", 6, false, 0);
        regBlock("deepslate", 25918, false, 0);
        regBlock("grass_block", 9, false, 0);
        regBlock("dirt", 10, false, 0);
        regBlock("coarse_dirt", 11, false, 0);
        regBlock("podzol", 13, false, 0);
        regBlock("cobblestone", 14, false, 0);
        regBlock("mossy_cobblestone", 2396, false, 0);
        regBlock("oak_planks", 15, false, 0);
        regBlock("spruce_planks", 16, false, 0);
        regBlock("birch_planks", 17, false, 0);
        regBlock("jungle_planks", 18, false, 0);
        regBlock("acacia_planks", 19, false, 0);
        regBlock("cherry_planks", 20, false, 0);
        regBlock("dark_oak_planks", 21, false, 0);
        regBlock("oak_log", 137, false, 0);
        regBlock("spruce_log", 140, false, 0);
        regBlock("birch_log", 143, false, 0);
        regBlock("oak_leaves", 279, true, 0);
        regBlock("spruce_leaves", 307, true, 0);
        regBlock("birch_leaves", 335, true, 0);
        regBlock("bedrock", 85, false, 0);
        regBlock("water", 86, true, 0);
        regBlock("lava", 102, true, 15);
        regBlock("sand", 118, false, 0);
        regBlock("red_sand", 123, false, 0);
        regBlock("gravel", 124, false, 0);
        regBlock("gold_ore", 129, false, 0);
        regBlock("iron_ore", 131, false, 0);
        regBlock("deepslate_iron_ore", 132, false, 0);
        regBlock("coal_ore", 133, false, 0);
        regBlock("diamond_ore", 4329, false, 0);
        regBlock("deepslate_diamond_ore", 4330, false, 0);
        regBlock("emerald_ore", 8285, false, 0);
        regBlock("lapis_ore", 563, false, 0);
        regBlock("redstone_ore", 5904, false, 0);
        regBlock("glass", 562, true, 0);
        regBlock("white_wool", 2090, false, 0);
        regBlock("yellow_wool", 2094, false, 0);
        regBlock("blue_wool", 2101, false, 0);
        regBlock("green_wool", 2103, false, 0);
        regBlock("red_wool", 2104, false, 0);
        regBlock("black_wool", 2105, false, 0);
        regBlock("glowstone", 6032, false, 15);
        regBlock("torch", 2398, true, 14);
        regBlock("lantern", 19519, true, 15);
        regBlock("obsidian", 2397, false, 0);
        regBlock("bricks", 2136, false, 0);
        regBlock("stone_bricks", 6770, false, 0);
        regBlock("tnt", 2138, false, 0);
        regBlock("crafting_table", 4332, false, 0);
        regBlock("furnace", 4350, false, 0);
        regBlock("chest", 3010, false, 0);
        regBlock("bookshelf", 2139, false, 0);
        regBlock("snow_block", 5950, false, 0);
        regBlock("ice", 5949, true, 0);
        regBlock("dandelion", 2118, true, 0);
        regBlock("poppy", 2120, true, 0);
        regBlock("short_grass", 2048, true, 0);
        regBlock("oak_sapling", 29, true, 0);
        regBlock("cactus", 5951, false, 0);
        regBlock("pumpkin", 7044, false, 0);
        regBlock("melon", 7045, false, 0);
        regBlock("netherrack", 6018, false, 0);
        regBlock("soul_sand", 6019, false, 0);
        regBlock("end_stone", 8189, false, 0);
        regBlock("quartz_block", 10034, false, 0);
        regBlock("gold_block", 2134, false, 0);
        regBlock("iron_block", 2135, false, 0);
        regBlock("diamond_block", 4331, false, 0);
        regBlock("emerald_block", 8439, false, 0);
        regBlock("coal_block", 11624, false, 0);
        regBlock("sponge", 560, false, 0);
        regBlock("clay", 5967, false, 0);

        // Предметы (точные itemId 1.21.4)
        regItem("stone", 1, 64, 1, 1.0f, 0);
        regItem("grass_block", 27, 64, 9, 1.0f, 0);
        regItem("dirt", 28, 64, 10, 1.0f, 0);
        regItem("cobblestone", 35, 64, 14, 1.0f, 0);
        regItem("oak_planks", 36, 64, 15, 1.0f, 0);
        regItem("spruce_planks", 37, 64, 16, 1.0f, 0);
        regItem("birch_planks", 38, 64, 17, 1.0f, 0);
        regItem("oak_sapling", 49, 64, 29, 1.0f, 0);
        regItem("sand", 59, 64, 118, 1.0f, 0);
        regItem("gravel", 63, 64, 124, 1.0f, 0);
        regItem("iron_block", 90, 64, 2135, 1.0f, 0);
        regItem("gold_block", 92, 64, 2134, 1.0f, 0);
        regItem("diamond_block", 93, 64, 4331, 1.0f, 0);
        regItem("oak_log", 134, 64, 137, 1.0f, 0);
        regItem("oak_leaves", 182, 64, 279, 1.0f, 0);
        regItem("glass", 195, 64, 562, 1.0f, 0);
        regItem("white_wool", 209, 64, 2090, 1.0f, 0);
        regItem("yellow_wool", 213, 64, 2094, 1.0f, 0);
        regItem("blue_wool", 220, 64, 2101, 1.0f, 0);
        regItem("green_wool", 222, 64, 2103, 1.0f, 0);
        regItem("red_wool", 223, 64, 2104, 1.0f, 0);
        regItem("black_wool", 224, 64, 2105, 1.0f, 0);
        regItem("dandelion", 225, 64, 2118, 1.0f, 0);
        regItem("poppy", 228, 64, 2120, 1.0f, 0);
        regItem("bricks", 298, 64, 2136, 1.0f, 0);
        regItem("bookshelf", 299, 64, 2139, 1.0f, 0);
        regItem("obsidian", 303, 64, 2397, 1.0f, 0);
        regItem("torch", 304, 64, 2398, 1.0f, 0);
        regItem("chest", 313, 64, 3010, 1.0f, 0);
        regItem("crafting_table", 314, 64, 4332, 1.0f, 0);
        regItem("furnace", 316, 64, 4350, 1.0f, 0);
        regItem("netherrack", 340, 64, 6018, 1.0f, 0);
        regItem("glowstone", 347, 64, 6032, 1.0f, 0);
        regItem("stone_bricks", 355, 64, 6770, 1.0f, 0);
        regItem("end_stone", 399, 64, 8189, 1.0f, 0);
        regItem("emerald_block", 404, 64, 8439, 1.0f, 0);
        regItem("quartz_block", 446, 64, 10034, 1.0f, 0);
        regItem("tnt", 702, 64, 2138, 1.0f, 0);
        regItem("lantern", 1267, 64, 19519, 1.0f, 0);

        // Инструменты, оружие, броня, еда, ресурсы
        regItem("apple", 831, 64, -1, 1.0f, 4);
        regItem("bow", 832, 1, -1, 1.0f, 0);
        regItem("arrow", 833, 64, -1, 1.0f, 0);
        regItem("coal", 834, 64, -1, 1.0f, 0);
        regItem("diamond", 836, 64, -1, 1.0f, 0);
        regItem("emerald", 837, 64, -1, 1.0f, 0);
        regItem("iron_ingot", 842, 64, -1, 1.0f, 0);
        regItem("gold_ingot", 846, 64, -1, 1.0f, 0);
        regItem("wooden_sword", 849, 1, -1, 4.0f, 0);
        regItem("wooden_pickaxe", 851, 1, -1, 2.0f, 0);
        regItem("stone_sword", 854, 1, -1, 5.0f, 0);
        regItem("stone_pickaxe", 856, 1, -1, 3.0f, 0);
        regItem("iron_sword", 864, 1, -1, 6.0f, 0);
        regItem("iron_pickaxe", 866, 1, -1, 4.0f, 0);
        regItem("diamond_sword", 869, 1, -1, 7.0f, 0);
        regItem("diamond_pickaxe", 871, 1, -1, 5.0f, 0);
        regItem("stick", 879, 64, -1, 1.0f, 0);
        regItem("bread", 886, 64, -1, 1.0f, 5);
        regItem("diamond_helmet", 899, 1, -1, 1.0f, 0);
        regItem("diamond_chestplate", 900, 1, -1, 1.0f, 0);
        regItem("diamond_leggings", 901, 1, -1, 1.0f, 0);
        regItem("diamond_boots", 902, 1, -1, 1.0f, 0);
        regItem("golden_apple", 915, 64, -1, 1.0f, 4);
        regItem("cooked_beef", 1038, 64, -1, 1.0f, 8);
    }

    private static void regBlock(String name, int defaultState, boolean transparent, int emitLight) {
        BlockDef def = new BlockDef(name, defaultState, transparent, emitLight);
        BLOCKS_BY_NAME.put(name, def);
        BLOCKS_BY_STATE.put(defaultState, def);
    }

    private static void regItem(String name, int id, int maxStack, int blockState, float dmg, int nutrition) {
        ItemDef def = new ItemDef(name, id, maxStack, blockState, dmg, nutrition);
        ITEMS_BY_NAME.put(name, def);
        ITEMS_BY_ID.put(id, def);
    }

    private static String normalize(String raw) {
        if (raw == null) return "";
        String s = raw.trim().toLowerCase();
        return s.startsWith("minecraft:") ? s.substring(10) : s;
    }

    public static BlockDef byBlockName(String raw) {
        return BLOCKS_BY_NAME.get(normalize(raw));
    }

    public static ItemDef byItemName(String raw) {
        return ITEMS_BY_NAME.get(normalize(raw));
    }

    public static ItemDef byItemId(int id) {
        return ITEMS_BY_ID.get(id);
    }

    public static int blockStateForItem(int itemId) {
        ItemDef def = ITEMS_BY_ID.get(itemId);
        return def != null ? def.blockState() : -1;
    }

    public static float attackDamageForItem(int itemId) {
        ItemDef def = ITEMS_BY_ID.get(itemId);
        return def != null ? def.attackDamage() : 1.0f;
    }

    public static boolean isTransparent(int blockState) {
        if (blockState == 0) return true;
        BlockDef def = BLOCKS_BY_STATE.get(blockState);
        return def != null && def.transparent();
    }

    public static int emitLight(int blockState) {
        if (blockState == 0) return 0;
        BlockDef def = BLOCKS_BY_STATE.get(blockState);
        return def != null ? def.emitLight() : 0;
    }

    public static String[] allBlockNames() {
        return BLOCKS_BY_NAME.keySet().stream().sorted().toArray(String[]::new);
    }

    public static String[] allItemNames() {
        return ITEMS_BY_NAME.keySet().stream().sorted().toArray(String[]::new);
    }

    private ItemCatalog() {}
}
`,
  },
  {
    id: 'permissions-manager',
    path: 'src/main/java/dev/kvant/config/PermissionsManager.java',
    name: 'PermissionsManager.java',
    category: 'core',
    language: 'java',
    summary: 'Менеджер прав доступа: ops.json, whitelist.json, banned-players.json с сохранением на диск.',
    content: `package dev.kvant.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Управляет ops.json, whitelist.json и banned-players.json в корне сервера.
 */
public final class PermissionsManager {
    private static final Pattern NAME_PATTERN = Pattern.compile("\\"name\\"\\\\s*:\\\\s*\\"([^\\"]+)\\"");

    private final Path opsFile;
    private final Path whitelistFile;
    private final Path bansFile;

    private final Set<String> ops = ConcurrentHashMap.newKeySet();
    private final Set<String> whitelist = ConcurrentHashMap.newKeySet();
    private final Set<String> banned = ConcurrentHashMap.newKeySet();
    private volatile boolean whitelistEnabled = false;

    public PermissionsManager(Path rootDir) {
        this.opsFile = rootDir.resolve("ops.json");
        this.whitelistFile = rootDir.resolve("whitelist.json");
        this.bansFile = rootDir.resolve("banned-players.json");
        loadSet(opsFile, ops);
        loadSet(whitelistFile, whitelist);
        loadSet(bansFile, banned);
    }

    public boolean isOp(String name) {
        return "CONSOLE".equals(name) || ops.contains(norm(name));
    }

    public boolean isBanned(String name) {
        return banned.contains(norm(name));
    }

    public boolean isWhitelisted(String name) {
        return !whitelistEnabled || whitelist.contains(norm(name)) || isOp(name);
    }

    public boolean isWhitelistEnabled() {
        return whitelistEnabled;
    }

    public void setWhitelistEnabled(boolean enabled) {
        this.whitelistEnabled = enabled;
        if (!Files.exists(whitelistFile)) {
            saveSet(whitelistFile, whitelist);
        }
    }

    public boolean addOp(String name) {
        boolean changed = ops.add(norm(name));
        if (changed) saveSet(opsFile, ops);
        return changed;
    }

    public boolean removeOp(String name) {
        boolean changed = ops.remove(norm(name));
        if (changed) saveSet(opsFile, ops);
        return changed;
    }

    public boolean ban(String name) {
        boolean changed = banned.add(norm(name));
        if (changed) saveSet(bansFile, banned);
        return changed;
    }

    public boolean unban(String name) {
        boolean changed = banned.remove(norm(name));
        if (changed) saveSet(bansFile, banned);
        return changed;
    }

    public boolean addWhitelist(String name) {
        boolean changed = whitelist.add(norm(name));
        if (changed) saveSet(whitelistFile, whitelist);
        return changed;
    }

    public boolean removeWhitelist(String name) {
        boolean changed = whitelist.remove(norm(name));
        if (changed) saveSet(whitelistFile, whitelist);
        return changed;
    }

    public String listOps() {
        return ops.isEmpty() ? "пусто" : String.join(", ", new TreeSet<>(ops));
    }

    public String listWhitelist() {
        return whitelist.isEmpty() ? "пусто" : String.join(", ", new TreeSet<>(whitelist));
    }

    public String listBans() {
        return banned.isEmpty() ? "пусто" : String.join(", ", new TreeSet<>(banned));
    }

    private static String norm(String name) {
        return name == null ? "" : name.trim().toLowerCase();
    }

    private static void loadSet(Path file, Set<String> target) {
        if (!Files.exists(file)) return;
        try {
            String raw = Files.readString(file, StandardCharsets.UTF_8);
            Matcher m = NAME_PATTERN.matcher(raw);
            while (m.find()) {
                target.add(norm(m.group(1)));
            }
        } catch (IOException ignored) {
        }
    }

    private static void saveSet(Path file, Set<String> names) {
        StringBuilder sb = new StringBuilder("[\\n");
        int i = 0;
        TreeSet<String> sorted = new TreeSet<>(names);
        for (String name : sorted) {
            if (i++ > 0) sb.append(",\\n");
            sb.append("  {\\"name\\": \\"").append(name.replace("\\"", "")).append("\\"}");
        }
        sb.append("\\n]\\n");
        try {
            Files.writeString(file, sb.toString(), StandardCharsets.UTF_8);
        } catch (IOException ignored) {
        }
    }
}
`,
  },
  {
    id: 'player-data-store',
    path: 'src/main/java/dev/kvant/world/PlayerDataStore.java',
    name: 'PlayerDataStore.java',
    category: 'world',
    language: 'java',
    summary: 'Сохранение и загрузка playerdata/<uuid>.dat в NBT (позиция, инвентарь, HP, еда, режим, опыт).',
    content: `package dev.kvant.world;

import dev.kvant.nbt.NbtTag;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

/**
 * Хранит данные каждого игрока в world/playerdata/<uuid>.dat (NBT).
 */
public final class PlayerDataStore {
    public static final int INV_SLOTS = 46;

    public static final class SavedPlayer {
        public double x, y, z;
        public float yaw, pitch;
        public float health = 20.0f;
        public int food = 20;
        public int gamemode = 0;
        public int heldSlot = 0;
        public int xpLevel = 0;
        public int xpTotal = 0;
        public final int[] invItemId = new int[INV_SLOTS];
        public final int[] invCount = new int[INV_SLOTS];
    }

    private final Path dir;

    public PlayerDataStore(Path dir) {
        this.dir = dir;
    }

    public SavedPlayer load(UUID uuid) {
        Path file = dir.resolve(uuid + ".dat");
        if (!Files.exists(file)) return null;
        try {
            byte[] raw = Files.readAllBytes(file);
            NbtTag.CompoundTag root = NbtTag.CompoundTag.readAnonymousBytes(raw);
            SavedPlayer p = new SavedPlayer();
            if (root.entries.get("Pos") instanceof NbtTag.ListTag pos && pos.items.size() == 3) {
                p.x = asDouble(pos.items.get(0));
                p.y = asDouble(pos.items.get(1));
                p.z = asDouble(pos.items.get(2));
            }
            if (root.entries.get("Rotation") instanceof NbtTag.ListTag rot && rot.items.size() == 2) {
                p.yaw = asFloat(rot.items.get(0));
                p.pitch = asFloat(rot.items.get(1));
            }
            if (root.entries.get("Health") instanceof NbtTag.FloatTag h) p.health = h.value();
            if (root.entries.get("FoodLevel") instanceof NbtTag.IntTag f) p.food = f.value();
            if (root.entries.get("GameMode") instanceof NbtTag.IntTag g) p.gamemode = g.value();
            if (root.entries.get("SelectedItemSlot") instanceof NbtTag.IntTag s) p.heldSlot = s.value();
            if (root.entries.get("XpLevel") instanceof NbtTag.IntTag xl) p.xpLevel = xl.value();
            if (root.entries.get("XpTotal") instanceof NbtTag.IntTag xt) p.xpTotal = xt.value();
            if (root.entries.get("Inventory") instanceof NbtTag.ListTag inv) {
                for (NbtTag item : inv.items) {
                    if (item instanceof NbtTag.CompoundTag slotTag
                            && slotTag.entries.get("Slot") instanceof NbtTag.ByteTag st
                            && slotTag.entries.get("ItemId") instanceof NbtTag.IntTag idTag
                            && slotTag.entries.get("Count") instanceof NbtTag.ByteTag ct) {
                        int idx = st.value() & 0xFF;
                        if (idx >= 0 && idx < INV_SLOTS && ct.value() > 0) {
                            p.invItemId[idx] = idTag.value();
                            p.invCount[idx] = ct.value() & 0xFF;
                        }
                    }
                }
            }
            return p;
        } catch (IOException ex) {
            return null;
        }
    }

    public void save(UUID uuid, SavedPlayer p) {
        try {
            Files.createDirectories(dir);
            NbtTag.ListTag pos = new NbtTag.ListTag(NbtTag.TAG_DOUBLE)
                    .add(new NbtTag.DoubleTag(p.x))
                    .add(new NbtTag.DoubleTag(p.y))
                    .add(new NbtTag.DoubleTag(p.z));
            NbtTag.ListTag rot = new NbtTag.ListTag(NbtTag.TAG_FLOAT)
                    .add(new NbtTag.FloatTag(p.yaw))
                    .add(new NbtTag.FloatTag(p.pitch));
            NbtTag.ListTag inv = new NbtTag.ListTag(NbtTag.TAG_COMPOUND);
            for (int i = 0; i < INV_SLOTS; i++) {
                if (p.invCount[i] > 0 && p.invItemId[i] > 0) {
                    inv.add(new NbtTag.CompoundTag()
                            .put("Slot", new NbtTag.ByteTag((byte) i))
                            .put("ItemId", new NbtTag.IntTag(p.invItemId[i]))
                            .put("Count", new NbtTag.ByteTag((byte) Math.min(127, p.invCount[i]))));
                }
            }
            NbtTag.CompoundTag root = new NbtTag.CompoundTag()
                    .put("DataVersion", new NbtTag.IntTag(4189))
                    .put("Dimension", new NbtTag.StringTag("minecraft:overworld"))
                    .put("Pos", pos)
                    .put("Rotation", rot)
                    .put("Health", new NbtTag.FloatTag(p.health))
                    .put("FoodLevel", new NbtTag.IntTag(p.food))
                    .put("GameMode", new NbtTag.IntTag(p.gamemode))
                    .put("SelectedItemSlot", new NbtTag.IntTag(p.heldSlot))
                    .put("XpLevel", new NbtTag.IntTag(p.xpLevel))
                    .put("XpTotal", new NbtTag.IntTag(p.xpTotal))
                    .put("Inventory", inv);
            Files.write(dir.resolve(uuid + ".dat"), root.toAnonymousBytes());
        } catch (IOException ignored) {
        }
    }

    private static double asDouble(NbtTag t) {
        return (t instanceof NbtTag.DoubleTag d) ? d.value() : 0.0;
    }

    private static float asFloat(NbtTag t) {
        return (t instanceof NbtTag.FloatTag f) ? f.value() : 0.0f;
    }
}
`,
  },
];
