import {
  Activity,
  Blocks,
  Code2,
  Cpu,
  Network,
  Package,
  Settings,
  Terminal,
  X,
} from 'lucide-react';
import type { AppTab } from '../types';

interface SidebarProps {
  activeTab: AppTab;
  onSelect: (tab: AppTab) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  serverStatus: 'running' | 'stopped';
  playerCount: number;
  maxPlayers: number;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof Activity }[] = [
  { id: 'overview', label: 'Обзор', icon: Activity },
  { id: 'paper', label: 'Paper Fork', icon: Package },
  { id: 'mechanics', label: 'Механики', icon: Blocks },
  { id: 'console', label: 'Консоль', icon: Terminal },
  { id: 'benchmarks', label: 'Бенчмарки', icon: Cpu },
  { id: 'protocol', label: 'Протокол и NBT', icon: Network },
  { id: 'source', label: 'Исходный код', icon: Code2 },
  { id: 'config', label: 'Настройки', icon: Settings },
];

export function Sidebar({
  activeTab,
  onSelect,
  mobileOpen,
  onCloseMobile,
  serverStatus,
  playerCount,
  maxPlayers,
}: SidebarProps) {
  const handlePick = (id: AppTab) => {
    onSelect(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-slate-800/80 bg-[#0E141B] transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Основная навигация"
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-400">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 2L20 6.5V17.5L12 22L4 17.5V6.5L12 2Z" />
                <path d="M12 22V12" />
                <path d="M20 6.5L12 12L4 6.5" />
              </svg>
            </div>
            <span className="font-display text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap">
              KvantCore
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Закрыть меню"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handlePick(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-500/12 text-emerald-300'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 px-5 py-4 text-xs text-slate-400 space-y-1.5">
          <div className="flex items-center justify-between tabular-nums">
            <span>Состояние</span>
            <span className={serverStatus === 'running' ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
              {serverStatus === 'running' ? 'Запущен' : 'Остановлен'}
            </span>
          </div>
          <div className="flex items-center justify-between tabular-nums">
            <span>Игроки</span>
            <span className="text-slate-200 font-mono">
              {playerCount} / {maxPlayers}
            </span>
          </div>
          <div className="pt-1 text-[11px] text-slate-500">
            Java 21 · MC 1.21.4 · Протокол 769
          </div>
        </div>
      </aside>
    </>
  );
}
