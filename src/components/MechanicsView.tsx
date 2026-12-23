import { useCallback, useEffect, useState } from 'react';
import { Flame, Shield, Zap } from 'lucide-react';
import { FlowFieldLab } from './FlowFieldLab';
import { HolographicChunkLab } from './HolographicChunkLab';

type CellType = 'empty' | 'wall' | 'wire' | 'lever_off' | 'lever_on' | 'torch' | 'lamp' | 'repeater' | 'lantern';

interface RedstoneState {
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

interface CombatResult {
  damageBeforeArmor: number;
  damageFinal: number;
  reductionPercent: number;
  fallDamage: number;
}

interface CraftResponse {
  recipe: {
    id: string;
    label: string;
    outputItem: string;
    outputLabel: string;
    outputCount: number;
  } | null;
  smelt: {
    result: string;
    label: string;
    xp: number;
  } | null;
}

const W = 12;
const H = 6;

function createInitialGrid(): CellType[] {
  const g: CellType[] = new Array<CellType>(W * H).fill('empty');
  // Demo circuit: lever -> wires -> repeater -> wires -> lamp + lantern + wall
  g[2 * W + 1] = 'lever_on';
  g[2 * W + 2] = 'wire';
  g[2 * W + 3] = 'wire';
  g[2 * W + 4] = 'wire';
  g[2 * W + 5] = 'repeater';
  g[2 * W + 6] = 'wire';
  g[2 * W + 7] = 'wire';
  g[2 * W + 8] = 'lamp';
  g[1 * W + 8] = 'wall';
  g[3 * W + 8] = 'wall';
  g[4 * W + 2] = 'lantern';
  g[4 * W + 4] = 'wall';
  g[4 * W + 5] = 'wall';
  return g;
}

const BRUSHES: { id: CellType; label: string }[] = [
  { id: 'lever_on', label: 'Рычаг' },
  { id: 'wire', label: 'Редстоун' },
  { id: 'repeater', label: 'Повторитель' },
  { id: 'lamp', label: 'Лампа' },
  { id: 'lantern', label: 'Фонарь' },
  { id: 'wall', label: 'Стена' },
  { id: 'empty', label: 'Ластик' },
];

const ITEM_LABELS: Record<string, string> = {
  '': '—',
  oak_log: 'Бревно',
  oak_planks: 'Доски',
  stick: 'Палка',
  coal: 'Уголь',
  cobblestone: 'Булыжн.',
  iron_ingot: 'Железо',
};

const ITEM_CYCLE = ['', 'oak_log', 'oak_planks', 'stick', 'coal', 'cobblestone', 'iron_ingot'];

const PRESET_RECIPES: { label: string; grid: string[] }[] = [
  { label: 'Доски', grid: ['', '', '', '', 'oak_log', '', '', '', ''] },
  { label: 'Палки', grid: ['', 'oak_planks', '', '', 'oak_planks', '', '', '', ''] },
  { label: 'Верстак', grid: ['oak_planks', 'oak_planks', '', 'oak_planks', 'oak_planks', '', '', '', ''] },
  { label: 'Факел', grid: ['', 'coal', '', '', 'stick', '', '', '', ''] },
  { label: 'Кам. кирка', grid: ['cobblestone', 'cobblestone', 'cobblestone', '', 'stick', '', '', 'stick', ''] },
  { label: 'Печь', grid: ['cobblestone', 'cobblestone', 'cobblestone', 'cobblestone', '', 'cobblestone', 'cobblestone', 'cobblestone', 'cobblestone'] },
  { label: 'Жел. меч', grid: ['', 'iron_ingot', '', '', 'iron_ingot', '', '', 'stick', ''] },
];

const WEAPONS = [
  { label: 'Кулак (1)', dmg: 1 },
  { label: 'Дерев. меч (4)', dmg: 4 },
  { label: 'Жел. меч (6)', dmg: 6 },
  { label: 'Алм. меч (7)', dmg: 7 },
  { label: 'Нез. меч (8)', dmg: 8 },
];

const ARMORS = [
  { label: 'Без брони', armor: 0, toughness: 0 },
  { label: 'Железо (15)', armor: 15, toughness: 0 },
  { label: 'Алмаз (20/8)', armor: 20, toughness: 8 },
  { label: 'Незерит (20/12)', armor: 20, toughness: 12 },
];

export function MechanicsView() {
  // Redstone & light grid state
  const [cells, setCells] = useState<CellType[]>(createInitialGrid);
  const [brush, setBrush] = useState<CellType>('wire');
  const [overlay, setOverlay] = useState<'both' | 'power' | 'light'>('both');
  const [rsResult, setRsResult] = useState<RedstoneState | null>(null);

  // Combat & survival state
  const [weaponDmg, setWeaponDmg] = useState(7);
  const [armorIdx, setArmorIdx] = useState(2);
  const [isCrit, setIsCrit] = useState(true);
  const [fallDist, setFallDist] = useState(7);
  const [combat, setCombat] = useState<CombatResult | null>(null);

  // Crafting & furnace state
  const [craftGrid, setCraftGrid] = useState<string[]>(PRESET_RECIPES[4].grid);
  const [smeltInput, setSmeltInput] = useState('raw_iron');
  const [craftRes, setCraftRes] = useState<CraftResponse | null>(null);

  const solveGrid = useCallback(async (nextCells: CellType[]) => {
    const res = await fetch('/api/mechanics/redstone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ width: W, height: H, cells: nextCells }),
    });
    if (res.ok) {
      setRsResult((await res.json()) as RedstoneState);
    }
  }, []);

  const solveCombat = useCallback(async (dmg: number, aIdx: number, crit: boolean, fall: number) => {
    const arm = ARMORS[aIdx];
    const res = await fetch('/api/mechanics/combat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rawDamage: dmg,
        armor: arm.armor,
        toughness: arm.toughness,
        isCritical: crit,
        fallDistance: fall,
      }),
    });
    if (res.ok) {
      setCombat((await res.json()) as CombatResult);
    }
  }, []);

  const solveCraft = useCallback(async (grid: string[], smelt: string) => {
    const res = await fetch('/api/mechanics/craft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grid, smeltInput: smelt }),
    });
    if (res.ok) {
      setCraftRes((await res.json()) as CraftResponse);
    }
  }, []);

  useEffect(() => {
    void solveGrid(cells);
  }, [cells, solveGrid]);

  useEffect(() => {
    void solveCombat(weaponDmg, armorIdx, isCrit, fallDist);
  }, [weaponDmg, armorIdx, isCrit, fallDist, solveCombat]);

  useEffect(() => {
    void solveCraft(craftGrid, smeltInput);
  }, [craftGrid, smeltInput, solveCraft]);

  const handleCellClick = (idx: number) => {
    setCells((prev) => {
      const next = [...prev];
      const cur = next[idx];
      if (brush === 'lever_on' && (cur === 'lever_on' || cur === 'lever_off')) {
        next[idx] = cur === 'lever_on' ? 'lever_off' : 'lever_on';
      } else if (cur === 'lever_on' && brush !== 'empty') {
        next[idx] = 'lever_off';
      } else if (cur === 'lever_off' && brush !== 'empty') {
        next[idx] = 'lever_on';
      } else {
        next[idx] = brush;
      }
      return next;
    });
  };

  const cycleCraftSlot = (idx: number) => {
    setCraftGrid((prev) => {
      const next = [...prev];
      const pos = ITEM_CYCLE.indexOf(next[idx]);
      next[idx] = ITEM_CYCLE[(pos + 1) % ITEM_CYCLE.length];
      return next;
    });
  };

  const cellSymbol = (c: CellType) => {
    switch (c) {
      case 'lever_on': return 'ON';
      case 'lever_off': return 'OFF';
      case 'wire': return '•';
      case 'repeater': return '»';
      case 'lamp': return 'ЛАМ';
      case 'lantern': return 'СВ';
      case 'wall': return '■';
      case 'torch': return 'Ф';
      default: return '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-800/80 bg-[#111720] p-5">
        <h2 className="font-display text-lg font-semibold text-slate-100">
          Оптимизированные игровые подсистемы Minecraft Java
        </h2>
        <p className="mt-1 max-w-3xl text-xs text-slate-400 leading-relaxed">
          Реальные модули в составе KvantCore (и в Java 21 исходниках ZIP): BFS-редстоун без рекурсии, 4-битный свет (вдвое меньше ОЗУ), точная формула урона/брони 1.9–1.21.4, O(1)-крафт, печь, спящие воронки и затухание жидкостей.
        </p>
      </div>

      <FlowFieldLab />

      <HolographicChunkLab />

      {/* Redstone & Nibble Light Lab */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-base font-semibold text-slate-100">
              Редстоун (BFS) и свет (4 бита на блок)
            </h3>
          </div>
          <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B1016] p-1 text-xs">
            {([
              ['both', 'Всё'],
              ['power', 'Сигнал'],
              ['light', 'Свет'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setOverlay(id)}
                className={`rounded px-2.5 py-1 font-medium whitespace-nowrap ${
                  overlay === id ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {BRUSHES.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setBrush(b.id)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                brush === b.id
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-[#0B1016] text-slate-300 hover:border-slate-700'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <div
            className="grid gap-1 min-w-[540px]"
            style={{ gridTemplateColumns: `repeat(${W}, minmax(0, 1fr))` }}
          >
            {cells.map((cell, idx) => {
              const pwr = rsResult?.power[idx] ?? 0;
              const lgt = rsResult?.light[idx] ?? 0;
              const showPower = overlay !== 'light' && pwr > 0;
              const showLight = overlay !== 'power' && lgt > 0;
              const isWall = cell === 'wall';

              const bg = isWall
                ? '#1E293B'
                : cell === 'lamp' && pwr > 0
                ? 'rgba(250, 204, 21, 0.35)'
                : showLight
                ? `rgba(251, 191, 36, ${Math.min(0.28, lgt * 0.018)})`
                : '#0B1016';

              const border = showPower
                ? `rgba(239, 68, 68, ${Math.min(0.95, 0.35 + pwr * 0.04)})`
                : 'rgba(51, 65, 85, 0.5)';

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleCellClick(idx)}
                  aria-label={`Ячейка ${idx % W},${Math.floor(idx / W)}`}
                  style={{ backgroundColor: bg, borderColor: border }}
                  className="flex h-11 flex-col items-center justify-center rounded border font-mono text-[11px] transition-colors hover:brightness-125"
                >
                  <span className={`font-semibold leading-none ${cell === 'lever_on' ? 'text-emerald-400' : showPower ? 'text-red-300' : cell === 'lantern' ? 'text-amber-300' : 'text-slate-300'}`}>
                    {cellSymbol(cell)}
                  </span>
                  {(showPower || showLight) && !isWall && (
                    <span className="mt-1 text-[9px] leading-none text-slate-400 tabular-nums">
                      {showPower ? `P${pwr}` : ''}{showPower && showLight ? ' ' : ''}{showLight ? `L${lgt}` : ''}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {rsResult && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-800/80 pt-3 font-mono text-xs text-slate-400 tabular-nums">
            <span>Обновлений редстоуна: <span className="text-slate-200">{rsResult.redstoneUpdates}</span></span>
            <span>Обновлений света: <span className="text-slate-200">{rsResult.lightUpdates}</span></span>
            <span>Память света: <span className="text-emerald-400">{rsResult.nibbleMemoryBytes} Б</span> (вместо {rsResult.byteArrayMemoryBytes} Б)</span>
            <span>Время расчёта: <span className="text-emerald-400">{rsResult.elapsedMs.toFixed(3)} мс</span></span>
          </div>
        )}
      </section>

      {/* Bottom 2-column row: Combat/Armor + Crafting/Furnace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-base font-semibold text-slate-100">
              Бой, броня и падение (Java 1.21.4)
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mech-weapon" className="mb-1 block text-xs text-slate-400">Оружие</label>
              <select
                id="mech-weapon"
                value={weaponDmg}
                onChange={(e) => setWeaponDmg(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 text-xs text-slate-100"
              >
                {WEAPONS.map((w) => (
                  <option key={w.label} value={w.dmg}>{w.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mech-armor" className="mb-1 block text-xs text-slate-400">Броня цели</label>
              <select
                id="mech-armor"
                value={armorIdx}
                onChange={(e) => setArmorIdx(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 text-xs text-slate-100"
              >
                {ARMORS.map((a, i) => (
                  <option key={a.label} value={i}>{a.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isCrit}
                onChange={(e) => setIsCrit(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              Крит в прыжке (×1.5)
            </label>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <label htmlFor="mech-fall">Падение (блоков):</label>
              <input
                id="mech-fall"
                type="number"
                min={0}
                max={40}
                value={fallDist}
                onChange={(e) => setFallDist(Number(e.target.value) || 0)}
                className="w-16 rounded-md border border-slate-800 bg-[#0B1016] px-2 py-1 font-mono text-xs text-slate-100 tabular-nums"
              />
            </div>
          </div>

          {combat && (
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-800/80 bg-slate-800/80 sm:grid-cols-4 font-mono tabular-nums">
              <div className="bg-[#0B1016] p-3">
                <div className="text-[11px] font-sans text-slate-400">До брони</div>
                <div className="mt-1 text-base font-semibold text-slate-200">{combat.damageBeforeArmor}</div>
              </div>
              <div className="bg-[#0B1016] p-3">
                <div className="text-[11px] font-sans text-slate-400">Защита</div>
                <div className="mt-1 text-base font-semibold text-sky-400">−{combat.reductionPercent}%</div>
              </div>
              <div className="bg-[#0B1016] p-3">
                <div className="text-[11px] font-sans text-slate-400">Итоговый урон</div>
                <div className="mt-1 text-base font-semibold text-emerald-400">{combat.damageFinal} HP</div>
              </div>
              <div className="bg-[#0B1016] p-3">
                <div className="text-[11px] font-sans text-slate-400">Падение</div>
                <div className="mt-1 text-base font-semibold text-amber-400">{combat.fallDamage} HP</div>
              </div>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-base font-semibold text-slate-100">
              Верстак (O(1) поиск) и печь
            </h3>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PRESET_RECIPES.map((pr) => (
              <button
                key={pr.label}
                type="button"
                onClick={() => setCraftGrid(pr.grid)}
                className="rounded border border-slate-800 bg-[#0B1016] px-2.5 py-1 text-[11px] text-slate-300 hover:border-slate-700 hover:text-slate-100 whitespace-nowrap"
              >
                {pr.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <div className="grid grid-cols-3 gap-1.5">
              {craftGrid.map((item, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => cycleCraftSlot(i)}
                  className={`flex h-12 w-16 items-center justify-center rounded border text-[11px] font-medium transition-colors ${
                    item
                      ? 'border-slate-700 bg-slate-800/80 text-slate-100'
                      : 'border-slate-800 bg-[#0B1016] text-slate-600'
                  }`}
                >
                  {ITEM_LABELS[item] ?? item}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-3 min-w-[160px]">
              <div className="rounded-lg border border-slate-800/80 bg-[#0B1016] p-3">
                <div className="text-[11px] text-slate-400">Результат крафта</div>
                <div className="mt-1 text-sm font-semibold text-emerald-400">
                  {craftRes?.recipe
                    ? `${craftRes.recipe.outputLabel} ×${craftRes.recipe.outputCount}`
                    : 'Рецепт не найден'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800/80 bg-[#0B1016] p-3 space-y-2">
                <label htmlFor="mech-smelt" className="block text-[11px] text-slate-400">Печь (переплавка)</label>
                <select
                  id="mech-smelt"
                  value={smeltInput}
                  onChange={(e) => setSmeltInput(e.target.value)}
                  className="w-full rounded border border-slate-800 bg-[#111720] px-2 py-1 text-xs text-slate-100"
                >
                  <option value="raw_iron">Рудное железо</option>
                  <option value="cobblestone">Булыжник</option>
                  <option value="sand">Песок</option>
                  <option value="raw_beef">Сырая говядина</option>
                  <option value="oak_log">Дубовое бревно</option>
                </select>
                {craftRes?.smelt && (
                  <div className="text-xs text-amber-300 font-mono tabular-nums">
                    → {craftRes.smelt.label} (+{craftRes.smelt.xp} XP)
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
