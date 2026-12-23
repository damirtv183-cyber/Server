import { useCallback, useEffect, useState } from 'react';
import { Download, Menu, Play, RotateCw, Square } from 'lucide-react';
import { BenchmarksView } from './components/BenchmarksView';
import { ConfigView } from './components/ConfigView';
import { ConsoleView } from './components/ConsoleView';
import { MechanicsView } from './components/MechanicsView';
import { OverviewView } from './components/OverviewView';
import { PaperForkView } from './components/PaperForkView';
import { ProtocolView } from './components/ProtocolView';
import { Sidebar } from './components/Sidebar';
import { SourceView } from './components/SourceView';
import type { AppTab, EngineSnapshot, KvantConfig } from './types';
import { downloadBinaryFile } from './utils/download';

const TAB_TITLES: Record<AppTab, string> = {
  overview: 'Обзор движка',
  paper: 'Paper Fork (100% механик)',
  mechanics: 'Игровые механики',
  console: 'Консоль сервера',
  benchmarks: 'Бенчмарки производительности',
  protocol: 'Лаборатория протокола и NBT',
  source: 'Исходный код Java 21',
  config: 'Настройки сервера',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<EngineSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error('Не удалось получить состояние сервера');
      const data = (await res.json()) as EngineSnapshot;
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка соединения с API');
    }
  }, []);

  useEffect(() => {
    void fetchState();
    const id = window.setInterval(() => {
      void fetchState();
    }, 1500);
    return () => window.clearInterval(id);
  }, [fetchState]);

  const handleControl = async (action: 'start' | 'stop' | 'restart' | 'tick' | 'save' | 'gc') => {
    setBusy(true);
    try {
      const res = await fetch('/api/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.state) setSnapshot(data.state);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSpawn = async (count: number) => {
    setBusy(true);
    try {
      const res = await fetch('/api/players/spawn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.state) setSnapshot(data.state);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleClearPlayers = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/players/clear', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data.state) setSnapshot(data.state);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCommand = async (command: string) => {
    setBusy(true);
    try {
      const res = await fetch('/api/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.state) setSnapshot(data.state);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async (patch: KvantConfig) => {
    setBusy(true);
    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.state) setSnapshot(data.state);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadCoreZip = async () => {
    setDownloadingZip(true);
    setError(null);
    try {
      await downloadBinaryFile('/api/download/kvantcore.zip', 'kvantcore-java21-1.21.4.zip');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось скачать архив ядра.');
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        serverStatus={snapshot?.status ?? 'running'}
        playerCount={snapshot?.playerCount ?? 0}
        maxPlayers={snapshot?.config.maxPlayers ?? 120}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-800/80 bg-[#0B0F14]/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Открыть меню"
              className="rounded-md p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate font-display text-base font-semibold text-slate-100 sm:text-lg">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!snapshot ? (
              <button
                type="button"
                disabled
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#111720] px-3 py-2 text-xs font-medium text-slate-500 whitespace-nowrap"
              >
                Загрузка...
              </button>
            ) : snapshot.status === 'running' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleControl('stop')}
                aria-label="Остановить сервер"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#111720] px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Остановить</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleControl('start')}
                aria-label="Запустить сервер"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 sm:px-3 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Запустить</span>
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleControl('restart')}
              aria-label="Перезапустить сервер"
              className="hidden items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#111720] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 sm:inline-flex whitespace-nowrap"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Рестарт
            </button>
            <button
              type="button"
              disabled={downloadingZip}
              onClick={() => void handleDownloadCoreZip()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{downloadingZip ? 'Загрузка...' : 'Скачать ядро (ZIP)'}</span>
              <span className="sm:hidden">{downloadingZip ? '...' : 'ZIP'}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {error && (
            <div className="mb-6 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          {!snapshot ? (
            <div className="space-y-6">
              <div className="h-28 rounded-xl border border-slate-800/80 bg-[#111720] animate-pulse" />
              <div className="h-80 rounded-xl border border-slate-800/80 bg-[#111720] animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  snapshot={snapshot}
                  busy={busy}
                  onSpawn={(n) => void handleSpawn(n)}
                  onClearPlayers={() => void handleClearPlayers()}
                  onControl={(a) => void handleControl(a)}
                  onOpenConsole={() => setActiveTab('console')}
                />
              )}
              {activeTab === 'paper' && <PaperForkView />}
              {activeTab === 'mechanics' && <MechanicsView />}
              {activeTab === 'console' && (
                <ConsoleView
                  logs={snapshot.logs}
                  busy={busy}
                  onRunCommand={handleCommand}
                />
              )}
              {activeTab === 'benchmarks' && <BenchmarksView />}
              {activeTab === 'protocol' && (
                <ProtocolView
                  defaultPort={snapshot.config.port}
                  defaultCompression={snapshot.config.compressionThreshold}
                />
              )}
              {activeTab === 'source' && <SourceView />}
              {activeTab === 'config' && (
                <ConfigView
                  config={snapshot.config}
                  busy={busy}
                  onSave={handleSaveConfig}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
