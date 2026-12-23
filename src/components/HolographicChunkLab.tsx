import { useCallback, useEffect, useState } from 'react';
import { Layers, Shuffle } from 'lucide-react';
import type { ChunkGenComparison, SectionKind, SliceBlock } from '../core/holographicChunkGen';

const BLOCK_COLORS: Record<SliceBlock, string> = {
  air: '#0B1016',
  cave_air: '#121826',
  water: '#0284C7',
  grass: '#10B981',
  dirt: '#92400E',
  stone: '#475569',
  deepslate: '#1E293B',
};

function sectionBorderColor(kind: SectionKind): string {
  switch (kind) {
    case 'flyweight_air':
      return 'rgba(56, 189, 248, 0.35)';
    case 'flyweight_stone':
      return 'rgba(148, 163, 184, 0.45)';
    case 'refined':
      return 'rgba(16, 185, 129, 0.55)';
    default:
      return 'rgba(245, 158, 11, 0.45)';
  }
}

export function HolographicChunkLab() {
  const [seed, setSeed] = useState(42);
  const [chunkCount, setChunkCount] = useState(36);
  const [roughness, setRoughness] = useState(1.0);
  const [caves, setCaves] = useState(0.8);
  const [exactRefine, setExactRefine] = useState(false);
  const [showAnchors, setShowAnchors] = useState(true);
  const [result, setResult] = useState<ChunkGenComparison | null>(null);
  const [loading, setLoading] = useState(false);

  const runGen = useCallback(
    async (s: number, count: number, rough: number, cave: number, refine: boolean) => {
      setLoading(true);
      try {
        const res = await fetch('/api/mechanics/chunkgen', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            seed: s,
            chunkCount: count,
            roughness: rough,
            caves: cave,
            exactRefine: refine,
          }),
        });
        if (res.ok) {
          setResult((await res.json()) as ChunkGenComparison);
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void runGen(seed, chunkCount, roughness, caves, exactRefine);
  }, [seed, chunkCount, roughness, caves, exactRefine, runGen]);

  const randomizeSeed = () => {
    setSeed(Math.floor(Math.random() * 9999) + 1);
  };

  return (
    <section className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-emerald-400" />
          <h3 className="font-display text-base font-semibold text-slate-100">
            Голографическая генерация чанков (HSCG 5×5×5 vs повоксельный шум)
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B1016] p-1 tabular-nums">
            {[16, 36, 64].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setChunkCount(n)}
                className={`rounded px-2.5 py-1 font-mono font-medium whitespace-nowrap ${
                  chunkCount === n ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {n} чанков
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={randomizeSeed}
            aria-label="Случайный сид мира"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#0B1016] px-2.5 py-1.5 text-slate-300 hover:bg-slate-800 whitespace-nowrap"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Сид: <span className="font-mono text-emerald-400 tabular-nums">{seed}</span>
          </button>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-slate-400">
        Вместо вычисления 3D-шума на каждом из <span className="font-mono text-slate-200">4 096</span> блоков секции, движок считает шум лишь в разреженной опорной решётке <span className="font-mono text-emerald-400">5×5×5</span> (<span className="font-mono text-slate-200">125</span> точек). Пустые и сплошные секции отсекаются аналитически в <span className="font-mono text-sky-400">Flyweight CoW</span> (<span className="font-mono text-slate-200">0</span> циклов, <span className="font-mono text-slate-200">0 Б</span> до первой правки блока), а граница поверхности/пещер восстанавливается трилинейной интерполяцией. Реализация на Java 21 вшита в <span className="font-mono text-slate-300">HolographicChunkGenerator.java</span>.
      </p>

      {/* Controls row */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-800/80 bg-[#0B1016] p-3.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div className="space-y-1.5">
          <div className="flex justify-between text-slate-400">
            <label htmlFor="hscg-rough">Рельефность</label>
            <span className="font-mono text-slate-200 tabular-nums">{roughness.toFixed(1)}×</span>
          </div>
          <input
            id="hscg-rough"
            type="range"
            min={0.5}
            max={1.8}
            step={0.1}
            value={roughness}
            onChange={(e) => setRoughness(Number(e.target.value))}
            className="w-full accent-emerald-500"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-slate-400">
            <label htmlFor="hscg-caves">Плотность пещер</label>
            <span className="font-mono text-slate-200 tabular-nums">{caves.toFixed(1)}</span>
          </div>
          <input
            id="hscg-caves"
            type="range"
            min={0}
            max={1.4}
            step={0.1}
            value={caves}
            onChange={(e) => setCaves(Number(e.target.value))}
            className="w-full accent-emerald-500"
          />
        </div>

        <label className="flex items-center justify-between gap-2 text-slate-300 cursor-pointer">
          <span>Доуточнение границы (|d|&lt;0.85)</span>
          <input
            type="checkbox"
            checked={exactRefine}
            onChange={(e) => setExactRefine(e.target.checked)}
            className="h-4 w-4 accent-emerald-500"
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-slate-300 cursor-pointer">
          <span>Показать опорные узлы 5×5</span>
          <input
            type="checkbox"
            checked={showAnchors}
            onChange={(e) => setShowAnchors(e.target.checked)}
            className="h-4 w-4 accent-sky-500"
          />
        </label>
      </div>

      {/* Live 2D cross-section of 3 chunks (48 blocks wide x 128 blocks tall) */}
      {result && (
        <div className="space-y-2">
          <div className="overflow-x-auto">
            <div
              className="relative min-w-[560px] rounded-lg border border-slate-800 bg-[#0B1016] p-1"
              data-testid="hscg-slice"
            >
              {/* Block pixel slice */}
              <div
                className="grid gap-px"
                style={{ gridTemplateColumns: `repeat(${result.sliceWidth}, minmax(0, 1fr))` }}
              >
                {result.sliceBlocks.map((b, idx) => {
                  const col = idx % result.sliceWidth;
                  const row = Math.floor(idx / result.sliceWidth);
                  const isAnchor =
                    showAnchors && col % result.anchorStrideCols === 0 && row % result.anchorStrideRows === 0 && row % 2 === 0;
                  return (
                    <div
                      key={idx}
                      style={{ backgroundColor: BLOCK_COLORS[b] }}
                      className="relative h-2.5 w-full"
                    >
                      {isAnchor && b !== 'air' && (
                        <span className="absolute left-0 top-0 h-1 w-1 rounded-full bg-amber-300/80" />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Section classification overlay (3 cols x 8 section rows) */}
              <div
                className="pointer-events-none absolute inset-1 grid"
                style={{
                  gridTemplateColumns: `repeat(${result.sliceSectionCols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${result.sliceSectionRows}, minmax(0, 1fr))`,
                }}
              >
                {result.sliceSectionKinds.map((kind, sIdx) => (
                  <div
                    key={sIdx}
                    style={{ borderColor: sectionBorderColor(kind) }}
                    className="flex items-start justify-end border border-dashed p-0.5"
                  >
                    {(kind === 'flyweight_air' || kind === 'flyweight_stone') && (
                      <span className="rounded bg-[#0B1016]/80 px-1 font-mono text-[9px] text-sky-300">
                        {kind === 'flyweight_air' ? 'SKIP AIR · 0 Б' : 'SKIP ROCK · 0 Б'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm border border-sky-400/60 bg-sky-500/20" />
              Flyweight Skip (0 циклов)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm border border-amber-400/60 bg-amber-500/20" />
              Трилинейная секция
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm border border-emerald-400/60 bg-emerald-500/20" />
              Точное доуточнение
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
              Опорные узлы 5×5×5
            </span>
            {loading && <span className="font-mono text-emerald-400">пересчёт...</span>}
          </div>

          {/* Live measured metrics strip */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-800/80 bg-slate-800/80 sm:grid-cols-4 font-mono tabular-nums">
            <div className="bg-[#0B1016] p-3">
              <div className="text-[11px] font-sans text-slate-400">Вызовы 3D-шума</div>
              <div className="mt-1 text-base font-semibold text-emerald-400">
                −{result.savedNoisePercent}%
              </div>
              <div className="text-[10px] text-slate-500">
                {result.hscgNoiseCalls.toLocaleString('ru-RU')} vs {result.classicNoiseCalls.toLocaleString('ru-RU')}
              </div>
            </div>
            <div className="bg-[#0B1016] p-3">
              <div className="text-[11px] font-sans text-slate-400">Ускорение (CPU)</div>
              <div className="mt-1 text-base font-semibold text-sky-400">
                {result.speedupRatio}×
              </div>
              <div className="text-[10px] text-slate-500">
                {result.hscgMs.toFixed(1)} мс vs {result.classicMs.toFixed(1)} мс
              </div>
            </div>
            <div className="bg-[#0B1016] p-3">
              <div className="text-[11px] font-sans text-slate-400">Экономия ОЗУ</div>
              <div className="mt-1 text-base font-semibold text-emerald-400">
                −{result.savedMemPercent}%
              </div>
              <div className="text-[10px] text-slate-500">
                {result.hscgMemKb} КБ vs {result.classicMemKb} КБ
              </div>
            </div>
            <div className="bg-[#0B1016] p-3">
              <div className="text-[11px] font-sans text-slate-400">Точность / пропущено</div>
              <div className="mt-1 text-base font-semibold text-slate-100">
                {result.fidelityPercent}%
              </div>
              <div className="text-[10px] text-slate-500">
                skip: {result.sectionsSkippedAir + result.sectionsSkippedStone}/{result.sectionsTotal} секций
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
