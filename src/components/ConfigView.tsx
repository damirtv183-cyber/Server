import { useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import type { KvantConfig } from '../types';

interface ConfigViewProps {
  config: KvantConfig;
  busy: boolean;
  onSave: (patch: KvantConfig) => Promise<void>;
}

export function ConfigView({ config, busy, onSave }: ConfigViewProps) {
  const [draft, setDraft] = useState<KvantConfig>(config);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave(draft);
    const now = new Date();
    setSavedAt(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`);
  };

  const updateNum = (key: keyof KvantConfig, value: string) => {
    const n = Number(value);
    if (Number.isFinite(n)) {
      setDraft((prev) => ({ ...prev, [key]: n }));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Конфигурация ядра (server.properties + kvant.properties)
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Изменения мгновенно применяются к запущенному движку и автоматически попадают в скачиваемый ZIP-архив.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {savedAt && (
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 tabular-nums">
              <CheckCircle2 className="h-4 w-4" />
              Применено в {savedAt}
            </span>
          )}
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-4 w-4" />
            Сохранить и применить
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-100">Основные параметры (server.properties)</h3>

          <div>
            <label htmlFor="cfg-motd" className="mb-1.5 block text-xs font-medium text-slate-400">
              Описание сервера (MOTD)
            </label>
            <input
              id="cfg-motd"
              type="text"
              value={draft.motd}
              onChange={(e) => setDraft((p) => ({ ...p, motd: e.target.value }))}
              className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="cfg-bind" className="mb-1.5 block text-xs font-medium text-slate-400">
                IP-адрес
              </label>
              <input
                id="cfg-bind"
                type="text"
                value={draft.bindAddress}
                onChange={(e) => setDraft((p) => ({ ...p, bindAddress: e.target.value }))}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="cfg-port" className="mb-1.5 block text-xs font-medium text-slate-400">
                Порт TCP
              </label>
              <input
                id="cfg-port"
                type="number"
                min={1}
                max={65535}
                value={draft.port}
                onChange={(e) => updateNum('port', e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="cfg-max" className="mb-1.5 block text-xs font-medium text-slate-400">
                Макс. игроков
              </label>
              <input
                id="cfg-max"
                type="number"
                min={1}
                max={50000}
                value={draft.maxPlayers}
                onChange={(e) => updateNum('maxPlayers', e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="cfg-view" className="mb-1.5 block text-xs font-medium text-slate-400">
                Прорисовка
              </label>
              <input
                id="cfg-view"
                type="number"
                min={2}
                max={32}
                value={draft.viewDistance}
                onChange={(e) => updateNum('viewDistance', e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="cfg-sim" className="mb-1.5 block text-xs font-medium text-slate-400">
                Симуляция
              </label>
              <input
                id="cfg-sim"
                type="number"
                min={2}
                max={32}
                value={draft.simulationDistance}
                onChange={(e) => updateNum('simulationDistance', e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-800/80 pt-4">
            <div>
              <div className="text-xs font-medium text-slate-200">Проверка лицензии (online-mode)</div>
              <div className="text-[11px] text-slate-500">Выключите для локального теста и Offline UUID v3.</div>
            </div>
            <input
              type="checkbox"
              aria-label="Проверка лицензии online-mode"
              checked={draft.onlineMode}
              onChange={(e) => setDraft((p) => ({ ...p, onlineMode: e.target.checked }))}
              className="h-4 w-4 accent-emerald-500"
            />
          </div>
        </section>

        <section className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-100">Тюнинг движка (kvant.properties)</h3>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="cfg-threads" className="mb-1.5 block text-xs font-medium text-slate-400">
                Потоков регионов
              </label>
              <input
                id="cfg-threads"
                type="number"
                min={1}
                max={64}
                value={draft.regionThreads}
                onChange={(e) => updateNum('regionThreads', e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="cfg-budget" className="mb-1.5 block text-xs font-medium text-slate-400">
                Бюджет тика (мс)
              </label>
              <input
                id="cfg-budget"
                type="number"
                min={10}
                max={200}
                value={draft.tickBudgetMs}
                onChange={(e) => updateNum('tickBudgetMs', e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="cfg-comp" className="mb-1.5 block text-xs font-medium text-slate-400">
                Порог zlib (Б)
              </label>
              <input
                id="cfg-comp"
                type="number"
                min={-1}
                max={65536}
                value={draft.compressionThreshold}
                onChange={(e) => updateNum('compressionThreshold', e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-800/80 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-slate-200">Фоновая генерация чанков</div>
                <div className="text-[11px] text-slate-500">Выносить NoiseWorldGen за пределы тик-потоков регионов.</div>
              </div>
              <input
                type="checkbox"
                aria-label="Фоновая генерация чанков"
                checked={draft.asyncChunkGen}
                onChange={(e) => setDraft((p) => ({ ...p, asyncChunkGen: e.target.checked }))}
                className="h-4 w-4 accent-emerald-500"
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-slate-200">Пулинг буферов (zero-copy)</div>
                <div className="text-[11px] text-slate-500">Переиспользовать ThreadLocal ByteBuffer и Deflater/Inflater.</div>
              </div>
              <input
                type="checkbox"
                aria-label="Пулинг буферов zero-copy"
                checked={draft.zeroCopyBuffers}
                onChange={(e) => setDraft((p) => ({ ...p, zeroCopyBuffers: e.target.checked }))}
                className="h-4 w-4 accent-emerald-500"
              />
            </div>
          </div>
        </section>
      </div>
    </form>
  );
}
