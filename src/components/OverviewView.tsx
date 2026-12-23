import { useState } from 'react';
import { HardDrive, Layers, Plus, Trash2, Zap } from 'lucide-react';
import type { EngineSnapshot } from '../types';
import { RegionCanvasMap } from './RegionCanvasMap';

interface OverviewViewProps {
  snapshot: EngineSnapshot;
  busy: boolean;
  onSpawn: (count: number) => void;
  onClearPlayers: () => void;
  onControl: (action: 'tick' | 'save' | 'gc') => void;
  onOpenConsole: () => void;
}

function formatUptime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}ч ${m % 60}м`;
  if (m > 0) return `${m}м ${s}с`;
  return `${s}с`;
}

export function OverviewView({
  snapshot,
  busy,
  onSpawn,
  onClearPlayers,
  onControl,
  onOpenConsole,
}: OverviewViewProps) {
  const [selectedRegionKey, setSelectedRegionKey] = useState<string | null>(null);

  const selectedRegion = snapshot.regions.find((r) => r.key === selectedRegionKey) ?? null;

  // Sparkline geometry for rolling MSPT
  const history = snapshot.msptHistory.length > 0 ? snapshot.msptHistory : [0];
  const maxVal = Math.max(0.5, ...history) * 1.15;
  const svgW = 560;
  const svgH = 110;
  const stepX = history.length > 1 ? svgW / (history.length - 1) : svgW;
  const points = history
    .map((val, idx) => {
      const x = idx * stepX;
      const y = svgH - (val / maxVal) * (svgH - 12) - 6;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const areaPoints = `0,${svgH} ${points} ${svgW},${svgH}`;

  return (
    <div className="space-y-6">
      {/* KPI strip with symmetrical hairline dividers across all breakpoints */}
      <section aria-label="Ключевые метрики сервера" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-800/80 bg-slate-800/80 sm:grid-cols-3 lg:grid-cols-5">
        <div className="bg-[#111720] p-4">
          <div className="text-xs font-medium text-slate-400">TPS (тик-рейт)</div>
          <div className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${snapshot.status === 'running' ? 'text-emerald-400' : 'text-amber-400'}`}>
            {snapshot.tps.toFixed(1)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">норма 20.0 · {snapshot.totalTicks} тиков</div>
        </div>

        <div className="bg-[#111720] p-4">
          <div className="text-xs font-medium text-slate-400">MSPT (средний тик)</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {snapshot.avgMspt.toFixed(2)} <span className="text-sm font-normal text-slate-400">мс</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">пик {snapshot.peakMspt.toFixed(2)} мс · бюджет {snapshot.config.tickBudgetMs} мс</div>
        </div>

        <div className="bg-[#111720] p-4">
          <div className="text-xs font-medium text-slate-400">Память Heap</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {snapshot.memoryUsedMb.toFixed(1)} <span className="text-sm font-normal text-slate-400">МБ</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">выделено {snapshot.memoryTotalMb.toFixed(0)} МБ</div>
        </div>

        <div className="bg-[#111720] p-4">
          <div className="text-xs font-medium text-slate-400">Регионы</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {snapshot.regions.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">{snapshot.config.regionThreads} потоков · без lock мира</div>
        </div>

        <div className="col-span-2 bg-[#111720] p-4 sm:col-span-1">
          <div className="text-xs font-medium text-slate-400">Игроки онлайн</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {snapshot.playerCount} <span className="text-sm font-normal text-slate-500">/ {snapshot.config.maxPlayers}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">аптайм {formatUptime(snapshot.uptimeSeconds)}</div>
        </div>
      </section>

      {/* Main 2-column workspace: Live Region Map + Controls */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 xl:col-span-7 flex flex-col">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Карта регионов и потоков
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Каждый блок 128×128 тикает независимо на своём рабочем потоке. Нажмите на регион для деталей.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onSpawn(10)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                10 игроков
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onSpawn(25)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                25 игроков
              </button>
              <button
                type="button"
                disabled={busy || snapshot.playerCount === 0}
                onClick={onClearPlayers}
                aria-label="Удалить тестовых игроков"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Очистить
              </button>
            </div>
          </div>

          <RegionCanvasMap
            regions={snapshot.regions}
            players={snapshot.players}
            selectedRegionKey={selectedRegionKey}
            onSelectRegion={setSelectedRegionKey}
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-4 tabular-nums">
              <span>T0 · Изумруд</span>
              <span>T1 · Голубой</span>
              <span>T2 · Янтарь</span>
              <span>T3 · Фиолетовый</span>
            </div>
            {selectedRegion ? (
              <div className="font-mono text-slate-200 tabular-nums">
                Регион ({selectedRegion.rx}, {selectedRegion.rz}): {selectedRegion.players} игр. · {selectedRegion.chunksLoaded} чанков · {selectedRegion.lastMspt.toFixed(3)} мс
              </div>
            ) : (
              <div>Нажмите на ячейку региона</div>
            )}
          </div>
        </div>

        {/* Right column: Active regions table & quick actions */}
        <div className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 xl:col-span-5 flex flex-col">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Активные регионы
              </h2>
              <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                Грязных чанков: {snapshot.dirtyChunks} · Сохранено: {snapshot.savedChunksTotal}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenConsole}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap"
            >
              Открыть консоль
            </button>
          </div>

          {snapshot.regions.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 py-10 text-center">
              <Layers className="h-7 w-7 text-slate-600" />
              <p className="mt-3 text-sm text-slate-300">Нет активных регионов</p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Добавьте тестовых игроков, чтобы планировщик создал независимые регионы и распределил их по потокам.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => onSpawn(12)}
                className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500 whitespace-nowrap"
              >
                Добавить 12 игроков
              </button>
            </div>
          ) : (
            <div className="flex-1 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-slate-400">
                    <th className="py-2 font-medium">Регион</th>
                    <th className="py-2 font-medium">Поток</th>
                    <th className="py-2 text-right font-medium">Игроки</th>
                    <th className="py-2 text-right font-medium">Чанки</th>
                    <th className="py-2 text-right font-medium">MSPT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50 font-mono tabular-nums">
                  {snapshot.regions.slice(0, 7).map((r) => {
                    const selected = selectedRegionKey === r.key;
                    return (
                      <tr
                        key={r.key}
                        onClick={() => setSelectedRegionKey(selected ? null : r.key)}
                        className={`cursor-pointer transition-colors ${
                          selected ? 'bg-slate-800/70 text-slate-100' : 'text-slate-300 hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2.5">({r.rx}, {r.rz})</td>
                        <td className="py-2.5 text-slate-400">T{r.workerThread}</td>
                        <td className="py-2.5 text-right">{r.players}</td>
                        <td className="py-2.5 text-right text-slate-400">{r.chunksLoaded}</td>
                        <td className="py-2.5 text-right text-emerald-400">{r.lastMspt.toFixed(3)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-800/80 pt-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => onControl('tick')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Zap className="h-3.5 w-3.5" />
              Шаг тика
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onControl('save')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
            >
              <HardDrive className="h-3.5 w-3.5" />
              Сохранить чанки
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onControl('gc')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              Очистка GC
            </button>
          </div>
        </div>
      </section>

      {/* MSPT rolling chart */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111720] p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Длительность тиков (MSPT)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Последние {history.length} измерений живого движка · цель: ниже {snapshot.config.tickBudgetMs} мс
            </p>
          </div>
          <div className="font-mono text-xs text-slate-300 tabular-nums">
            макс. шкала {maxVal.toFixed(2)} мс
          </div>
        </div>
        <div className="overflow-hidden rounded-lg bg-[#0B1016] p-3">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-28 w-full" role="img" aria-label="График времени тиков MSPT">
            <line x1="0" y1={svgH / 2} x2={svgW} y2={svgH / 2} stroke="rgba(148,163,184,0.12)" strokeDasharray="4 4" />
            <polygon points={areaPoints} fill="rgba(16,185,129,0.12)" />
            <polyline fill="none" stroke="#10B981" strokeWidth="2" points={points} />
          </svg>
        </div>
      </section>
    </div>
  );
}
