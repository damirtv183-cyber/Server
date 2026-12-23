import { useCallback, useEffect, useState } from 'react';
import { Navigation, RotateCcw } from 'lucide-react';
import { createDefaultFlowArena, type FlowFieldComparison, type GridPoint } from '../core/flowField';

const FW = 18;
const FH = 10;

function arrowFor(dx: number, dy: number): string {
  if (dx === 1) return '→';
  if (dx === -1) return '←';
  if (dy === 1) return '↓';
  if (dy === -1) return '↑';
  return '';
}

export function FlowFieldLab() {
  const [walls, setWalls] = useState<boolean[]>(() => createDefaultFlowArena(FW, FH).walls);
  const [target, setTarget] = useState<GridPoint>(() => createDefaultFlowArena(FW, FH).target);
  const [mobCount, setMobCount] = useState(80);
  const [mode, setMode] = useState<'wall' | 'player'>('wall');
  const [result, setResult] = useState<FlowFieldComparison | null>(null);

  const runCompare = useCallback(async (w: boolean[], t: GridPoint, count: number) => {
    const res = await fetch('/api/mechanics/flowfield', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ width: FW, height: FH, walls: w, target: t, mobCount: count }),
    });
    if (res.ok) {
      setResult((await res.json()) as FlowFieldComparison);
    }
  }, []);

  useEffect(() => {
    void runCompare(walls, target, mobCount);
  }, [walls, target, mobCount, runCompare]);

  const handleCell = (x: number, y: number) => {
    const idx = y * FW + x;
    if (mode === 'player') {
      setTarget({ x, y });
      setWalls((prev) => {
        const next = [...prev];
        next[idx] = false;
        return next;
      });
      return;
    }
    if (x === target.x && y === target.y) return;
    setWalls((prev) => {
      const next = [...prev];
      next[idx] = !next[idx];
      return next;
    });
  };

  const resetArena = () => {
    const def = createDefaultFlowArena(FW, FH);
    setWalls(def.walls);
    setTarget(def.target);
  };

  // Build quick lookup set for sample traced paths
  const pathCells = new Set<number>();
  const mobStartCells = new Set<number>();
  if (result) {
    for (const p of result.samplePaths) {
      for (const pt of p) pathCells.add(pt.y * FW + pt.x);
    }
    for (let i = 0; i < Math.min(20, result.mobs.length); i++) {
      const m = result.mobs[i];
      mobStartCells.add(m.y * FW + m.x);
    }
  }

  const maxDist = result
    ? Math.max(1, ...result.dist.filter((d) => d >= 0))
    : 1;

  return (
    <section className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Navigation className="h-4 w-4 text-emerald-400" />
          <h3 className="font-display text-base font-semibold text-slate-100">
            Общее поле маршрутов (Flow Field vs N× A*)
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B1016] p-1">
            <button
              type="button"
              onClick={() => setMode('wall')}
              className={`rounded px-2.5 py-1 font-medium whitespace-nowrap ${
                mode === 'wall' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Стены
            </button>
            <button
              type="button"
              onClick={() => setMode('player')}
              className={`rounded px-2.5 py-1 font-medium whitespace-nowrap ${
                mode === 'player' ? 'bg-slate-800 text-emerald-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Игрок
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B1016] p-1 tabular-nums">
            {[10, 40, 80, 120].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setMobCount(n)}
                className={`rounded px-2 py-1 font-mono font-medium whitespace-nowrap ${
                  mobCount === n ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {n}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={resetArena}
            aria-label="Сбросить лабиринт"
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#0B1016] px-2.5 py-1.5 text-slate-300 hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Сброс
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-400 leading-relaxed">
        Вместо того чтобы каждый из <span className="font-mono text-slate-200">{mobCount}</span> мобов запускал свой отдельный A*, строится <span className="text-emerald-400 font-medium">одна общая 8-way BFS-сетка направлений</span> вокруг игрока — после чего вся орда читает следующий шаг за <span className="font-mono text-slate-200">O(1)</span>. Этот же алгоритм работает внутри <span className="font-mono text-slate-300">KvantOptimizerPlugin v4.0.0</span> (<span className="font-mono text-slate-300">FlowFieldEngine</span> + <span className="font-mono text-slate-300">EntityPathfindEvent</span>).
      </p>

      <div className="overflow-x-auto">
        <div
          className="grid gap-1 min-w-[600px]"
          style={{ gridTemplateColumns: `repeat(${FW}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: FW * FH }, (_, idx) => {
            const x = idx % FW;
            const y = Math.floor(idx / FW);
            const isTarget = x === target.x && y === target.y;
            const isWall = walls[idx];
            const dist = result?.dist[idx] ?? -1;
            const dx = result?.dirX[idx] ?? 0;
            const dy = result?.dirY[idx] ?? 0;
            const onSamplePath = pathCells.has(idx);
            const isMobStart = mobStartCells.has(idx);

            const shade = dist >= 0 ? Math.max(0.05, 0.24 - (dist / maxDist) * 0.19) : 0;
            const bg = isWall
              ? '#1E293B'
              : isTarget
              ? 'rgba(16, 185, 129, 0.35)'
              : onSamplePath
              ? 'rgba(56, 189, 248, 0.22)'
              : dist >= 0
              ? `rgba(16, 185, 129, ${shade.toFixed(3)})`
              : '#0B1016';

            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleCell(x, y)}
                aria-label={`Клетка поля ${x},${y}`}
                style={{ backgroundColor: bg }}
                className={`flex h-9 items-center justify-center rounded border font-mono text-xs transition-colors hover:brightness-125 ${
                  isTarget
                    ? 'border-emerald-400 text-emerald-200 font-bold'
                    : isWall
                    ? 'border-slate-700 text-slate-600'
                    : isMobStart
                    ? 'border-amber-400/70 text-amber-300 font-semibold'
                    : onSamplePath
                    ? 'border-sky-500/50 text-sky-300'
                    : 'border-slate-800/70 text-emerald-300/80'
                }`}
              >
                {isTarget ? 'P' : isWall ? '■' : isMobStart ? 'M' : arrowFor(dx, dy)}
              </button>
            );
          })}
        </div>
      </div>

      {result && (
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-800/80 bg-slate-800/80 sm:grid-cols-4 font-mono tabular-nums">
          <div className="bg-[#0B1016] p-3">
            <div className="text-[11px] font-sans text-slate-400">Обычный A* ({result.aStarSearches}×)</div>
            <div className="mt-1 text-base font-semibold text-amber-300">
              {result.aStarNodeVisits.toLocaleString('ru-RU')} <span className="text-[11px] font-normal text-slate-500">клеток</span>
            </div>
            <div className="text-[10px] text-slate-500">{result.aStarMs.toFixed(3)} мс</div>
          </div>
          <div className="bg-[#0B1016] p-3">
            <div className="text-[11px] font-sans text-slate-400">Общий Flow Field (1× BFS)</div>
            <div className="mt-1 text-base font-semibold text-emerald-400">
              {(result.flowNodeVisits + result.flowLookupOps).toLocaleString('ru-RU')} <span className="text-[11px] font-normal text-slate-500">опер.</span>
            </div>
            <div className="text-[10px] text-slate-500">{result.flowMs.toFixed(3)} мс ({result.flowNodeVisits} BFS + {result.flowLookupOps} O(1))</div>
          </div>
          <div className="bg-[#0B1016] p-3">
            <div className="text-[11px] font-sans text-slate-400">Экономия вычислений</div>
            <div className="mt-1 text-base font-semibold text-emerald-400">
              −{result.savedVisitsPercent}%
            </div>
            <div className="text-[10px] text-slate-500">достигли цели: {result.reachableMobs}/{result.mobCount}</div>
          </div>
          <div className="bg-[#0B1016] p-3">
            <div className="text-[11px] font-sans text-slate-400">Ускорение поиска</div>
            <div className="mt-1 text-base font-semibold text-sky-400">
              {result.speedupRatio}×
            </div>
            <div className="text-[10px] text-slate-500">меньше проверок клеток</div>
          </div>
        </div>
      )}
    </section>
  );
}
