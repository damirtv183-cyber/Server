import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import type { BenchmarkReport } from '../types';

interface Java21EngineBench {
  id: string;
  name: string;
  mechanic: string;
  workload: string;
  baselineMs: number;
  kvantMs: number;
  speedup: number;
  bonus: string;
  verified: string;
}

const ARCH_COMPARISON = [
  {
    property: 'Потоковость тиков мира',
    vanilla: '1 главный поток',
    paper: '1 главный поток + async I/O',
    kvant: 'Независимые регионы без lock',
  },
  {
    property: 'Хранение пустых/однородных чанков',
    vanilla: 'Базовая палитра',
    paper: 'Палитра + оптимизации',
    kvant: 'Fast-path 24 байта на секцию',
  },
  {
    property: 'Поиск соседних сущностей',
    vanilla: 'Перебор секций / списков',
    paper: 'Пространственные индексы',
    kvant: 'SpatialHashGrid O(1)',
  },
  {
    property: 'Внешние зависимости JAR',
    vanilla: 'Десятки библиотек (~50 МБ)',
    paper: 'Тяжёлый стек + патчи',
    kvant: 'Ноль зависимостей (чистый JDK 21)',
  },
  {
    property: 'Сжатие сетевых пакетов',
    vanilla: 'Выделение объектов zlib',
    paper: 'Нативный / Velocity compressor',
    kvant: 'ThreadLocal-пулинг Deflater/Inflater',
  },
];

export function BenchmarksView() {
  const [report, setReport] = useState<BenchmarkReport | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [javaEngines, setJavaEngines] = useState<Java21EngineBench[]>([]);

  useEffect(() => {
    fetch('/api/build-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.java21Engines)) {
          setJavaEngines(data.java21Engines as Java21EngineBench[]);
        }
      })
      .catch(() => {});
  }, []);

  const runBenchmark = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch('/api/benchmark', { method: 'POST' });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.error || 'Не удалось выполнить замер.');
      }
      const data = (await res.json()) as BenchmarkReport;
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка выполнения замера.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-100">
            Живые замеры производительности
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Каждый запуск реально выполняет алгоритмы ядра (VarInt, PalettedChunk, SpatialHashGrid, NBT) на процессоре сервера и измеряет фактическое время и расход памяти.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void runBenchmark()}
          disabled={running}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap"
        >
          <Play className="h-4 w-4" />
          {running ? 'Выполняется замер...' : 'Запустить замер'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {!report && !running && (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#111720] px-6 py-14 text-center">
          <p className="text-sm text-slate-300">Нажмите «Запустить замер», чтобы снять реальные показатели.</p>
          <p className="mt-1 text-xs text-slate-500">Замер занимает менее секунды и сравнивает структуры KvantCore с наивными реализациями.</p>
        </div>
      )}

      {report && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400 font-mono tabular-nums">
            <span>Среда: {report.host.nodeVersion}</span>
            <span>·</span>
            <span>Ядер CPU: {report.host.cpuCount}</span>
            <span>·</span>
            <span>Платформа: {report.host.platform}</span>
            <span>·</span>
            <span>ОЗУ свободно: {report.host.freeMemMb} / {report.host.totalMemMb} МБ</span>
            <span>·</span>
            <span>Время теста: {report.durationMs.toFixed(1)} мс</span>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {report.metrics.map((m) => {
              const max = Math.max(m.kvantValue, m.baselineValue, 0.01);
              const kvantPct = Math.max(4, Math.min(100, (m.kvantValue / max) * 100));
              const basePct = Math.max(4, Math.min(100, (m.baselineValue / max) * 100));
              const showBaseline = m.id !== 'nbt-throughput';
              return (
                <div key={m.id} className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-100">{m.title}</h3>
                      <p className="mt-1 text-xs text-slate-400">{m.description}</p>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                      {m.improvementLabel}
                    </span>
                  </div>

                  {showBaseline ? (
                    <div className="space-y-3 pt-1">
                      <div>
                        <div className="mb-1 flex justify-between text-xs tabular-nums">
                          <span className="text-slate-200 font-medium">KvantCore</span>
                          <span className="font-mono text-emerald-400">{m.kvantLabel}</span>
                        </div>
                        <div className="h-2 w-full rounded bg-slate-800/80 overflow-hidden">
                          <div className="h-full rounded bg-emerald-500" style={{ width: `${kvantPct}%` }} />
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 flex justify-between text-xs tabular-nums">
                          <span className="text-slate-400">Наивная реализация</span>
                          <span className="font-mono text-slate-400">{m.baselineLabel}</span>
                        </div>
                        <div className="h-2 w-full rounded bg-slate-800/80 overflow-hidden">
                          <div className="h-full rounded bg-slate-500" style={{ width: `${basePct}%` }} />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-800/80 pt-3 font-mono text-xs tabular-nums">
                      <span className="text-emerald-400 text-sm font-semibold">{m.kvantLabel}</span>
                      <span className="text-slate-400">{m.baselineLabel}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Verified JDK 21 HotSpot C2 benchmarks for all rewritten ZERO-LIMITS engines */}
      {javaEngines.length > 0 && (
        <section className="rounded-xl border border-slate-800/80 bg-[#111720] overflow-hidden">
          <div className="border-b border-slate-800/80 px-5 py-4">
            <h3 className="font-display text-base font-semibold text-slate-100">
              Переписанные движки KvantCore (реальные замеры JDK 21, без ограничений)
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Все {javaEngines.length} подсистем скомпилированы в <span className="font-mono text-slate-300">kvantcore.jar</span> и проверены на побитовое совпадение результата с классическими алгоритмами.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800/80 text-slate-400">
                  <th className="px-5 py-3 font-medium">Модуль</th>
                  <th className="px-5 py-3 font-medium">Новая механика</th>
                  <th className="px-5 py-3 font-medium">Классика → Kvant</th>
                  <th className="px-5 py-3 font-medium text-right">Ускорение</th>
                  <th className="px-5 py-3 font-medium">Эффект</th>
                  <th className="px-5 py-3 font-medium">Точность</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50 text-slate-300">
                {javaEngines.map((eng) => (
                  <tr key={eng.id} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3 font-mono font-medium text-slate-100 whitespace-nowrap">{eng.name}</td>
                    <td className="px-5 py-3">
                      <div>{eng.mechanic}</div>
                      <div className="text-[11px] text-slate-500">{eng.workload}</div>
                    </td>
                    <td className="px-5 py-3 font-mono tabular-nums whitespace-nowrap text-slate-400">
                      {eng.baselineMs.toFixed(2)} → <span className="text-emerald-400">{eng.kvantMs.toFixed(2)} мс</span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold text-sky-400 tabular-nums whitespace-nowrap">
                      {eng.speedup.toFixed(2)}×
                    </td>
                    <td className="px-5 py-3 text-emerald-300 whitespace-nowrap">{eng.bonus}</td>
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">{eng.verified}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Architectural comparison table (factual, no fabricated numbers) */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111720] overflow-hidden">
        <div className="border-b border-slate-800/80 px-5 py-4">
          <h3 className="font-display text-base font-semibold text-slate-100">
            Архитектурное сравнение подходов
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Ключевые отличия реализации ядра KvantCore от классических однопоточных серверов.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800/80 text-slate-400">
                <th className="px-5 py-3 font-medium">Подсистема</th>
                <th className="px-5 py-3 font-medium">Vanilla</th>
                <th className="px-5 py-3 font-medium">Paper</th>
                <th className="px-5 py-3 font-medium text-emerald-400">KvantCore</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50 text-slate-300">
              {ARCH_COMPARISON.map((row) => (
                <tr key={row.property} className="hover:bg-slate-800/30">
                  <td className="px-5 py-3 font-medium text-slate-100">{row.property}</td>
                  <td className="px-5 py-3 text-slate-400">{row.vanilla}</td>
                  <td className="px-5 py-3 text-slate-400">{row.paper}</td>
                  <td className="px-5 py-3 text-emerald-300">{row.kvant}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
