import { performance } from 'node:perf_hooks';

export type GridCellType =
  | 'empty'
  | 'wall'
  | 'wire'
  | 'lever_off'
  | 'lever_on'
  | 'torch'
  | 'lamp'
  | 'repeater'
  | 'lantern';

export interface RedstoneLightResult {
  width: number;
  height: number;
  power: number[];
  light: number[];
  redstoneUpdates: number;
  lightUpdates: number;
  nibbleMemoryBytes: number;
  byteArrayMemoryBytes: number;
  elapsedMs: number;
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export function solveRedstoneAndLight(
  width: number,
  height: number,
  cells: GridCellType[]
): RedstoneLightResult {
  const t0 = performance.now();
  const size = width * height;
  const power = new Array<number>(size).fill(0);
  const queue: number[] = [];
  let head = 0;
  let redstoneUpdates = 0;

  // 1. Seed redstone sources
  for (let i = 0; i < size; i++) {
    const c = cells[i];
    if (c === 'lever_on' || c === 'torch') {
      power[i] = 15;
      queue.push(i);
    }
  }

  // 2. Iterative BFS propagation (0..15)
  while (head < queue.length) {
    const idx = queue[head++];
    const cx = idx % width;
    const cy = Math.floor(idx / width);
    const cur = power[idx];
    const sourceType = cells[idx];
    if (cur <= 0) continue;

    for (const [dx, dy] of DIRS) {
      // Repeater outputs forward (+X) only, preventing back-feed loops
      if (sourceType === 'repeater' && (dx !== 1 || dy !== 0)) continue;
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nIdx = ny * width + nx;
      const target = cells[nIdx];
      if (target === 'empty' || target === 'wall' || target === 'lantern' || target === 'lever_off') {
        continue;
      }
      if (target === 'repeater' && (dx !== 1 || dy !== 0)) continue;
      const nextPower = target === 'repeater' ? 15 : target === 'wire' || target === 'lamp' ? cur - 1 : 0;
      if (nextPower > power[nIdx]) {
        power[nIdx] = nextPower;
        queue.push(nIdx);
        redstoneUpdates++;
      }
    }
  }

  // 3. Nibble-packed (4-bit) light propagation (Starlight style)
  const nibbles = new Uint8Array(Math.ceil(size / 2));
  const getLight = (idx: number) => {
    const b = nibbles[idx >>> 1];
    return (idx & 1) === 0 ? b & 0x0f : b >>> 4;
  };
  const setLight = (idx: number, lvl: number) => {
    const clamped = Math.max(0, Math.min(15, lvl));
    const byteIdx = idx >>> 1;
    const b = nibbles[byteIdx];
    nibbles[byteIdx] = (idx & 1) === 0 ? (b & 0xf0) | clamped : (b & 0x0f) | (clamped << 4);
  };

  const lQueue: number[] = [];
  let lHead = 0;
  let lightUpdates = 0;

  for (let i = 0; i < size; i++) {
    const c = cells[i];
    if (c === 'lantern') {
      setLight(i, 15);
      lQueue.push(i);
    } else if (c === 'torch') {
      setLight(i, 14);
      lQueue.push(i);
    } else if (c === 'lamp' && power[i] > 0) {
      setLight(i, 15);
      lQueue.push(i);
    }
  }

  while (lHead < lQueue.length) {
    const idx = lQueue[lHead++];
    const cx = idx % width;
    const cy = Math.floor(idx / width);
    const cur = getLight(idx);
    if (cur <= 1) continue;

    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (cells[nIdx] === 'wall') continue;
      const next = cur - 1;
      if (next > getLight(nIdx)) {
        setLight(nIdx, next);
        lQueue.push(nIdx);
        lightUpdates++;
      }
    }
  }

  const light = new Array<number>(size);
  for (let i = 0; i < size; i++) light[i] = getLight(i);

  const elapsedMs = Math.round((performance.now() - t0) * 1000) / 1000;
  return {
    width,
    height,
    power,
    light,
    redstoneUpdates,
    lightUpdates,
    nibbleMemoryBytes: nibbles.byteLength,
    byteArrayMemoryBytes: size,
    elapsedMs,
  };
}

/**
 * Точная формула урона Minecraft Java 1.9–1.21.4 с учётом брони, твёрдости (toughness) и крита.
 */
export function computeJavaDamage(params: {
  rawDamage: number;
  armor: number;
  toughness: number;
  isCritical: boolean;
}): {
  damageBeforeArmor: number;
  damageFinal: number;
  reductionPercent: number;
} {
  const before = Math.round((params.isCritical ? params.rawDamage * 1.5 : params.rawDamage) * 100) / 100;
  const armor = Math.max(0, Math.min(20, params.armor));
  const toughness = Math.max(0, params.toughness);
  const effArmor = Math.max(armor / 5, armor - (4 * before) / (toughness + 8));
  const capped = Math.min(20, effArmor);
  const reduction = capped / 25;
  const finalDmg = Math.max(0, Math.round(before * (1 - reduction) * 100) / 100);
  return {
    damageBeforeArmor: before,
    damageFinal: finalDmg,
    reductionPercent: Math.round(reduction * 1000) / 10,
  };
}

export function computeFallDamage(fallDistanceBlocks: number): number {
  return Math.max(0, Math.floor(fallDistanceBlocks - 3));
}

export function shouldTickMobAi(tick: number, distanceBlocks: number): boolean {
  if (distanceBlocks <= 16) return true;
  if (distanceBlocks <= 32) return (tick & 1) === 0;
  return (tick & 3) === 0;
}

export interface RecipeDefinition {
  id: string;
  label: string;
  outputItem: string;
  outputLabel: string;
  outputCount: number;
  normalizedKey: string;
  grid3x3: string[];
}

export const RECIPES: RecipeDefinition[] = [
  {
    id: 'planks',
    label: 'Дубовые доски',
    outputItem: 'oak_planks',
    outputLabel: 'Дубовые доски',
    outputCount: 4,
    normalizedKey: 'oak_log',
    grid3x3: ['', '', '', '', 'oak_log', '', '', '', ''],
  },
  {
    id: 'sticks',
    label: 'Палки',
    outputItem: 'stick',
    outputLabel: 'Палки',
    outputCount: 4,
    normalizedKey: 'oak_planks|oak_planks',
    grid3x3: ['', 'oak_planks', '', '', 'oak_planks', '', '', '', ''],
  },
  {
    id: 'crafting_table',
    label: 'Верстак',
    outputItem: 'crafting_table',
    outputLabel: 'Верстак',
    outputCount: 1,
    normalizedKey: 'oak_planks,oak_planks|oak_planks,oak_planks',
    grid3x3: ['oak_planks', 'oak_planks', '', 'oak_planks', 'oak_planks', '', '', '', ''],
  },
  {
    id: 'torch',
    label: 'Факел',
    outputItem: 'torch',
    outputLabel: 'Факел',
    outputCount: 4,
    normalizedKey: 'coal|stick',
    grid3x3: ['', 'coal', '', '', 'stick', '', '', '', ''],
  },
  {
    id: 'furnace',
    label: 'Печь',
    outputItem: 'furnace',
    outputLabel: 'Печь',
    outputCount: 1,
    normalizedKey: 'cobblestone,cobblestone,cobblestone|cobblestone,_,cobblestone|cobblestone,cobblestone,cobblestone',
    grid3x3: [
      'cobblestone', 'cobblestone', 'cobblestone',
      'cobblestone', '', 'cobblestone',
      'cobblestone', 'cobblestone', 'cobblestone',
    ],
  },
  {
    id: 'stone_pickaxe',
    label: 'Каменная кирка',
    outputItem: 'stone_pickaxe',
    outputLabel: 'Каменная кирка',
    outputCount: 1,
    normalizedKey: 'cobblestone,cobblestone,cobblestone|_,stick,_|_,stick,_',
    grid3x3: [
      'cobblestone', 'cobblestone', 'cobblestone',
      '', 'stick', '',
      '', 'stick', '',
    ],
  },
  {
    id: 'iron_sword',
    label: 'Железный меч',
    outputItem: 'iron_sword',
    outputLabel: 'Железный меч',
    outputCount: 1,
    normalizedKey: 'iron_ingot|iron_ingot|stick',
    grid3x3: ['', 'iron_ingot', '', '', 'iron_ingot', '', '', 'stick', ''],
  },
];

const RECIPE_MAP = new Map<string, RecipeDefinition>(RECIPES.map((r) => [r.normalizedKey, r]));

export function normalizeCraftingGrid3x3(grid: string[]): string {
  const clean = Array.from({ length: 9 }, (_, i) => (grid[i] || '').trim());
  let minR = 3;
  let maxR = -1;
  let minC = 3;
  let maxC = -1;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (clean[r * 3 + c]) {
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
    }
  }
  if (maxR < minR) return '';
  const rows: string[] = [];
  for (let r = minR; r <= maxR; r++) {
    const cols: string[] = [];
    for (let c = minC; c <= maxC; c++) {
      cols.push(clean[r * 3 + c] || '_');
    }
    rows.push(cols.join(','));
  }
  return rows.join('|');
}

export function matchCraftingRecipe(grid3x3: string[]): RecipeDefinition | null {
  const key = normalizeCraftingGrid3x3(grid3x3);
  if (!key) return null;
  return RECIPE_MAP.get(key) ?? null;
}

export const SMELTING_TABLE: Record<string, { result: string; label: string; xp: number }> = {
  raw_iron: { result: 'iron_ingot', label: 'Железный слиток', xp: 0.7 },
  cobblestone: { result: 'stone', label: 'Камень', xp: 0.1 },
  sand: { result: 'glass', label: 'Стекло', xp: 0.1 },
  raw_beef: { result: 'cooked_beef', label: 'Стейк', xp: 0.35 },
  oak_log: { result: 'charcoal', label: 'Древесный уголь', xp: 0.15 },
};

export function smeltItem(inputItem: string) {
  return SMELTING_TABLE[inputItem] ?? null;
}

export class SleepingHopper {
  sleeping = false;
  cooldownTicks = 0;
  ticksSaved = 0;

  notifyChange(): void {
    this.sleeping = false;
  }

  tick(sourceCount: number, targetCount: number, targetCapacity = 64): boolean {
    if (this.sleeping) {
      this.ticksSaved++;
      return false;
    }
    if (this.cooldownTicks > 0) {
      this.cooldownTicks--;
      return false;
    }
    if (sourceCount <= 0 || targetCount >= targetCapacity) {
      this.sleeping = true;
      return false;
    }
    this.cooldownTicks = 8;
    return true;
  }
}

export function stepFluidLevel(level: number, kind: 'water' | 'lava_overworld' | 'lava_nether'): number {
  const decay = kind === 'lava_overworld' ? 2 : 1;
  return level > decay ? level - decay : 0;
}
