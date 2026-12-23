import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileArchive, FileCode2, Search } from 'lucide-react';
import type { SourceFileFull, SourceSummary } from '../types';
import { downloadBinaryFile } from '../utils/download';

interface BuildStatus {
  jdkVersion?: string;
  kvantcoreAvailable?: boolean;
  kvantcore?: {
    sizeBytes: number;
    sha256: string;
    smokeTestBootMs: number;
    smokeTestIdleHeapMb: number;
    smokeTestMaxHeapMb: number;
    smokeTestMsptMs: number;
  };
}

const CATEGORY_LABELS: Record<string, string> = {
  build: 'Сборка и конфиги',
  core: 'Ядро сервера',
  protocol: 'Сетевой протокол',
  world: 'Мир и чанки',
  engine: 'Планировщик регионов',
  nbt: 'Формат NBT',
  plugin: 'API плагинов',
};

export function SourceView() {
  const [files, setFiles] = useState<SourceSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('kvant-server');
  const [activeFile, setActiveFile] = useState<SourceFileFull | null>(null);
  const [search, setSearch] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [copied, setCopied] = useState(false);
  const [buildStatus, setBuildStatus] = useState<BuildStatus | null>(null);
  const [downloading, setDownloading] = useState<'jar' | 'zip' | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/sources')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.files)) {
          setFiles(data.files);
        }
      })
      .catch(() => {});
    fetch('/api/build-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: BuildStatus | null) => {
        if (data) setBuildStatus(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setLoadingFile(true);
    fetch(`/api/sources/${encodeURIComponent(selectedId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: SourceFileFull | null) => {
        if (data) setActiveFile(data);
      })
      .finally(() => setLoadingFile(false));
  }, [selectedId]);

  const filtered = files.filter(
    (f) =>
      f.name.toLowerCase().includes(search.toLowerCase()) ||
      f.path.toLowerCase().includes(search.toLowerCase()) ||
      f.summary.toLowerCase().includes(search.toLowerCase())
  );

  const grouped = filtered.reduce<Record<string, SourceSummary[]>>((acc, item) => {
    (acc[item.category] ??= []).push(item);
    return acc;
  }, {});

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSingle = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadArtifact = async (kind: 'jar' | 'zip') => {
    setDownloading(kind);
    setDownloadError(null);
    try {
      if (kind === 'jar') {
        await downloadBinaryFile('/api/download/kvantcore.jar', 'kvantcore.jar');
      } else {
        await downloadBinaryFile('/api/download/kvantcore.zip', 'kvantcore-java21-1.21.4.zip');
      }
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Не удалось скачать файл.');
    } finally {
      setDownloading(null);
    }
  };

  const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
  const totalLines = files.reduce((sum, f) => sum + f.lines, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-[#111720] p-5">
        <div className="max-w-2xl">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Полный исходный код ядра KvantCore (Java 21)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400 tabular-nums">
            {files.length} файлов · {totalLines.toLocaleString('ru-RU')} строк · {(totalBytes / 1024).toFixed(1)} КБ · автономный движок без библиотек Mojang/Paper.
            {buildStatus?.kvantcoreAvailable && buildStatus.kvantcore ? (
              <>
                {' '}Скомпилирован на <span className="text-emerald-400 font-mono">JDK 21</span>: запуск{' '}
                <span className="text-slate-200 font-mono">{buildStatus.kvantcore.smokeTestBootMs} мс</span>, idle Heap{' '}
                <span className="text-slate-200 font-mono">{buildStatus.kvantcore.smokeTestIdleHeapMb} МБ</span>, MSPT{' '}
                <span className="text-slate-200 font-mono">{buildStatus.kvantcore.smokeTestMsptMs} мс</span>.
              </>
            ) : null}
          </p>
          {downloadError && (
            <p className="mt-2 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs text-red-300">
              {downloadError}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {buildStatus?.kvantcoreAvailable && (
            <button
              type="button"
              disabled={downloading !== null}
              onClick={() => void handleDownloadArtifact('jar')}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              {downloading === 'jar' ? 'Загрузка...' : 'Скачать kvantcore.jar'}
              {buildStatus.kvantcore && (
                <span className="font-mono text-[11px] opacity-85">
                  ({Math.round(buildStatus.kvantcore.sizeBytes / 1024)} КБ)
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void handleDownloadArtifact('zip')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium disabled:opacity-50 whitespace-nowrap ${
              buildStatus?.kvantcoreAvailable
                ? 'border border-slate-700/80 bg-[#0B1016] text-slate-200 hover:bg-slate-800'
                : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
          >
            <FileArchive className="h-4 w-4" />
            {downloading === 'zip' ? 'Загрузка...' : 'Исходники + JAR (.ZIP)'}
          </button>
        </div>
      </div>

      {/* Run & build one-liner */}
      <div className="rounded-lg border border-slate-800/80 bg-[#0B1016] px-4 py-3 font-mono text-xs text-slate-300 overflow-x-auto">
        <span className="text-slate-500">Запуск готового JAR: </span>
        <code className="text-emerald-300">java -Xmx512M -jar kvantcore.jar</code>
        {buildStatus?.kvantcore?.sha256 && (
          <span className="ml-4 text-slate-500">
            SHA-256: <span className="text-slate-400">{buildStatus.kvantcore.sha256.slice(0, 16)}…</span>
          </span>
        )}
      </div>

      {/* Split IDE explorer */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <aside className="rounded-xl border border-slate-800/80 bg-[#111720] p-4 lg:col-span-4 space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <label htmlFor="source-search" className="sr-only">Поиск файла</label>
            <input
              id="source-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Найти файл..."
              className="w-full rounded-lg border border-slate-800 bg-[#0B1016] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="max-h-[520px] space-y-4 overflow-y-auto pr-1">
            {Object.entries(grouped).map(([category, items]) => (
              <div key={category}>
                <div className="mb-1.5 px-2 text-[11px] font-medium text-slate-500">
                  {CATEGORY_LABELS[category] ?? category}
                </div>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const active = selectedId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'bg-emerald-500/12 text-emerald-300'
                            : 'text-slate-300 hover:bg-slate-800/60'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-70" />
                          <span className="truncate font-mono">{item.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-500 tabular-nums">
                          {item.lines} с.
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        <div className="rounded-xl border border-slate-800/80 bg-[#0B1016] lg:col-span-8 flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#111720] px-4 py-3">
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-medium text-slate-100">
                {activeFile?.path ?? 'Выберите файл'}
              </div>
              {activeFile && (
                <div className="mt-0.5 truncate text-[11px] text-slate-400">
                  {activeFile.summary}
                </div>
              )}
            </div>
            {activeFile && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Скопировано' : 'Копировать'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSingle}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Файл
                </button>
              </div>
            )}
          </div>

          <div className="max-h-[560px] flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed">
            {loadingFile && !activeFile ? (
              <div className="py-12 text-center text-slate-500">Загрузка исходного кода...</div>
            ) : activeFile ? (
              <table className="w-full border-collapse">
                <tbody>
                  {activeFile.content.split('\n').map((line, i) => (
                    <tr key={i} className="hover:bg-slate-900/60">
                      <td className="w-10 select-none pr-4 text-right text-slate-600 tabular-nums align-top">
                        {i + 1}
                      </td>
                      <td className="whitespace-pre text-slate-200">{line || ' '}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
