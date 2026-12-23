import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { ConsoleEntry, LogLevel } from '../types';

interface ConsoleViewProps {
  logs: ConsoleEntry[];
  busy: boolean;
  onRunCommand: (command: string) => Promise<void>;
}

const QUICK_COMMANDS = ['/help', '/tps', '/mspt', '/players', '/region', '/memory', '/save-all', '/gc'];

const FILTERS: { id: 'ALL' | LogLevel; label: string }[] = [
  { id: 'ALL', label: 'Все' },
  { id: 'INFO', label: 'Инфо' },
  { id: 'CHAT', label: 'Чат' },
  { id: 'CMD', label: 'Команды' },
  { id: 'WARN', label: 'Предупреждения' },
];

export function ConsoleView({ logs, busy, onRunCommand }: ConsoleViewProps) {
  const [filter, setFilter] = useState<'ALL' | LogLevel>('ALL');
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const visibleLogs = filter === 'ALL' ? logs : logs.filter((l) => l.level === filter);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [visibleLogs.length]);

  const submitCommand = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setHistory((prev) => [trimmed, ...prev.slice(0, 29)]);
    setHistoryIdx(-1);
    setInput('');
    await onRunCommand(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' && history.length > 0) {
      e.preventDefault();
      const next = Math.min(history.length - 1, historyIdx + 1);
      setHistoryIdx(next);
      setInput(history[next]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setInput('');
      } else {
        const next = historyIdx - 1;
        setHistoryIdx(next);
        setInput(history[next]);
      }
    }
  };

  const levelColor = (level: LogLevel) => {
    switch (level) {
      case 'WARN': return 'text-amber-400';
      case 'ERROR': return 'text-red-400';
      case 'CHAT': return 'text-sky-400';
      case 'CMD': return 'text-emerald-400';
      default: return 'text-slate-400';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#111720] p-1 border border-slate-800/80" role="tablist" aria-label="Фильтр журнала">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === f.id ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-400 tabular-nums">
          Записей показано: {visibleLogs.length}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800/80 bg-[#0B1016]">
        <div
          ref={scrollRef}
          data-testid="console-output"
          className="h-[440px] overflow-y-auto p-4 font-mono text-xs leading-relaxed"
        >
          {visibleLogs.length === 0 ? (
            <div className="flex h-full items-center justify-center text-slate-500">
              Нет записей для выбранного фильтра.
            </div>
          ) : (
            visibleLogs.map((entry) => (
              <div key={entry.id} className="flex gap-3 py-1 hover:bg-slate-900/50 rounded px-1.5">
                <span className="shrink-0 text-slate-500 tabular-nums">{entry.timestamp}</span>
                <span className={`w-12 shrink-0 font-medium ${levelColor(entry.level)}`}>
                  {entry.level}
                </span>
                <span className="break-words text-slate-200">{entry.message}</span>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCommand(input);
          }}
          className="flex items-center gap-2 border-t border-slate-800/80 bg-[#111720] p-3"
        >
          <label htmlFor="console-cmd-input" className="sr-only">
            Команда сервера
          </label>
          <span className="pl-2 font-mono text-sm text-emerald-400" aria-hidden="true">›</span>
          <input
            id="console-cmd-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Введите команду, например /tps или /say Привет..."
            className="flex-1 bg-transparent font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40 whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            Выполнить
          </button>
        </form>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500 mr-1">Быстрые команды:</span>
        {QUICK_COMMANDS.map((cmd) => (
          <button
            key={cmd}
            type="button"
            disabled={busy}
            onClick={() => void submitCommand(cmd)}
            className="rounded-md border border-slate-800 bg-[#111720] px-2.5 py-1.5 font-mono text-xs text-slate-300 hover:border-slate-700 hover:text-slate-100 disabled:opacity-50 whitespace-nowrap"
          >
            {cmd}
          </button>
        ))}
      </div>
    </div>
  );
}
