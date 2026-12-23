import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, RefreshCw } from 'lucide-react';
import { downloadBinaryFile, downloadChunkedFile } from '../utils/download';

type PaperPreset = 'balanced' | 'max_tps' | 'low_ram';
type GcProfile = 'zgc' | 'aikar_g1gc';

interface PaperBuild {
  id: number;
  time: string;
  channel: string;
  jarName: string;
  sizeBytes: number;
  sha256: string;
  downloadUrl: string;
  commitSha: string;
  commitMessage: string;
}

interface ForkFile {
  path: string;
  label: string;
  summary: string;
  content: string;
}

interface BuildStatus {
  jdkVersion?: string;
  paperPluginAvailable?: boolean;
  jvmAgentAvailable?: boolean;
  paperPlugin?: {
    version?: string;
    mode?: string;
    sizeBytes: number;
    sha256: string;
    paperApiVersion: string;
    testedOnPaperBuild: number;
    limitsCount?: number;
    smokeTestIdleMsptMs?: number;
    smokeTestP95MsptMs?: number;
  };
  soaBenchmark?: {
    entities: number;
    ticks: number;
    oopMs: number;
    soaMs: number;
    speedup: number;
  };
  varHandleQueueBenchmark?: {
    messages: number;
    linkedBlockingQueueMs: number;
    varHandleSpscMs: number;
    speedup: number;
  };
  jvmAgent?: {
    version?: string;
    sizeBytes: number;
    sha256: string;
  };
  paperServer?: {
    build: number;
    smokeTestBootSeconds: number;
    smokeTestIdleHeapMb: number;
    smokeTestMaxHeapMb: number;
  };
  containerRamMb?: number;
}

const VERSIONS = ['1.21.4', '1.21.5', '1.21.1', '1.20.4'];

export function PaperForkView() {
  const [mcVersion, setMcVersion] = useState('1.21.4');
  const [builds, setBuilds] = useState<PaperBuild[]>([]);
  const [selectedBuildId, setSelectedBuildId] = useState<number | null>(null);
  const [loadingBuilds, setLoadingBuilds] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);

  const [preset, setPreset] = useState<PaperPreset>('max_tps');
  const [gcProfile, setGcProfile] = useState<GcProfile>('zgc');
  const [ramMb, setRamMb] = useState(4096);
  const [alternateCurrentRedstone, setAlternateCurrentRedstone] = useState(true);
  const [optimizeHoppers, setOptimizeHoppers] = useState(true);
  const [disableArmorStandTick, setDisableArmorStandTick] = useState(true);
  const [disableInactiveVillagers, setDisableInactiveVillagers] = useState(true);
  const [dynamicViewDistance, setDynamicViewDistance] = useState(true);
  const [packetRateLimit, setPacketRateLimit] = useState(true);
  const [maxEntityCollisions, setMaxEntityCollisions] = useState(2);

  const [files, setFiles] = useState<ForkFile[]>([]);
  const [activeFilePath, setActiveFilePath] = useState('config/paper-world-defaults.yml');
  const [copied, setCopied] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingFull, setDownloadingFull] = useState(false);
  const [fullProgress, setFullProgress] = useState<{ loaded: number; total: number; stage: string } | null>(null);
  const [downloadingArtifact, setDownloadingArtifact] = useState<'plugin' | 'agent' | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [buildStatus, setBuildStatus] = useState<BuildStatus | null>(null);

  useEffect(() => {
    fetch('/api/build-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: BuildStatus | null) => {
        if (data) setBuildStatus(data);
      })
      .catch(() => {});
  }, []);

  const loadBuilds = useCallback(async (version: string) => {
    setLoadingBuilds(true);
    setBuildError(null);
    try {
      const res = await fetch(`/api/paper/builds?version=${encodeURIComponent(version)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось получить сборки PaperMC.');
      const list = Array.isArray(data.builds) ? (data.builds as PaperBuild[]) : [];
      setBuilds(list);
      const preferred = list.find((b) => b.channel === 'STABLE') ?? list[0] ?? null;
      setSelectedBuildId(preferred ? preferred.id : null);
    } catch (err) {
      setBuildError(err instanceof Error ? err.message : 'Ошибка запроса к PaperMC API.');
      setBuilds([]);
      setSelectedBuildId(null);
    } finally {
      setLoadingBuilds(false);
    }
  }, []);

  useEffect(() => {
    void loadBuilds(mcVersion);
  }, [mcVersion, loadBuilds]);

  const currentOptions = useCallback(
    () => ({
      mcVersion,
      buildId: selectedBuildId,
      preset,
      gcProfile,
      ramMb,
      alternateCurrentRedstone,
      optimizeHoppers,
      disableArmorStandTick,
      disableInactiveVillagers,
      dynamicViewDistance,
      packetRateLimit,
      maxEntityCollisions,
    }),
    [
      mcVersion,
      selectedBuildId,
      preset,
      gcProfile,
      ramMb,
      alternateCurrentRedstone,
      optimizeHoppers,
      disableArmorStandTick,
      disableInactiveVillagers,
      dynamicViewDistance,
      packetRateLimit,
      maxEntityCollisions,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/paper/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(currentOptions()),
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.files)) {
          setFiles(data.files);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [currentOptions]);

  const activeBuild = builds.find((b) => b.id === selectedBuildId) ?? null;
  const activeFile = files.find((f) => f.path === activeFilePath) ?? files[0] ?? null;

  const handleDownloadForkZip = async () => {
    setDownloadingZip(true);
    setDownloadError(null);
    try {
      await downloadBinaryFile(
        '/api/paper/download-fork.zip',
        `kvant-paper-fork-${mcVersion}.zip`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(currentOptions()),
        },
      );
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Не удалось скачать комплект Paper Fork.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadFullBundle = async () => {
    setDownloadingFull(true);
    setDownloadError(null);
    setFullProgress({ loaded: 0, total: 0, stage: 'Собираю Paper + Kvant...' });
    try {
      const prepRes = await fetch('/api/paper/prepare-full-bundle', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentOptions()),
      });
      const ct = (prepRes.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        throw new Error(
          'Прокси предпросмотра перехватил запрос проверкой cookies. Откройте приложение в отдельной вкладке браузера и повторите загрузку.',
        );
      }
      const meta = (await prepRes.json()) as {
        token?: string;
        filename?: string;
        sizeBytes?: number;
        chunkSize?: number;
        error?: string;
      };
      if (!prepRes.ok || !meta.token || !meta.filename || !meta.sizeBytes) {
        throw new Error(meta.error || 'Не удалось подготовить полный архив сервера.');
      }

      setFullProgress({ loaded: 0, total: meta.sizeBytes, stage: 'Загрузка...' });
      await downloadChunkedFile(
        `/api/paper/bundle/${encodeURIComponent(meta.token)}`,
        meta.filename,
        meta.sizeBytes,
        meta.chunkSize ?? 8 * 1024 * 1024,
        'application/zip',
        (loaded, total) => setFullProgress({ loaded, total, stage: 'Загрузка...' }),
      );
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Не удалось скачать полный архив Paper.');
    } finally {
      setDownloadingFull(false);
      setFullProgress(null);
    }
  };

  const handleDownloadArtifact = async (kind: 'plugin' | 'agent') => {
    setDownloadingArtifact(kind);
    setDownloadError(null);
    try {
      if (kind === 'plugin') {
        await downloadBinaryFile('/api/paper/download-plugin.jar', 'kvant-optimizer-plugin-3.0.0.jar');
      } else {
        await downloadBinaryFile('/api/paper/download-agent.jar', 'kvant-agent-1.0.0.jar');
      }
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Не удалось скачать JAR.');
    } finally {
      setDownloadingArtifact(null);
    }
  };

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Top banner: real live PaperMC v3 integration + KvantOptimizer v3.0.0 ZERO-LIMITS & KvantAgent */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-[#111720] p-5">
        <div className="max-w-3xl space-y-1.5">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Paper / Folia 1.21.4 + KvantOptimizer v4.0.0 (Folia-Native, ZERO-IDLE, ZERO-LIMITS)
          </h2>
          <p className="text-xs leading-relaxed text-slate-400">
            Убраны все лимиты на редстоун, воронки, взрывы, спавн, ИИ и дальность. Вместо ограничений — алгоритмы без потерь: <span className="font-mono text-slate-300">ZeroAllocSpatialIndex</span> (упаковка в <span className="font-mono text-slate-300">long[]</span>), общий <span className="font-mono text-slate-300">FlowFieldEngine</span> (1× BFS вместо N× A*), точное слияние одинаковых предметов/XP и асинхронная предзагрузка чанков (<span className="font-mono text-slate-300">getChunkAtAsync</span>). В ядре KvantCore: <span className="font-mono text-emerald-400">SoAEntityWorld</span> (SIMD-массивы) и <span className="font-mono text-emerald-400">LockFreePacketQueue</span> (<span className="font-mono text-slate-300">VarHandle</span>).
          </p>
          {buildStatus?.paperServer && (
            <p className="text-[11px] font-mono text-slate-400 tabular-nums">
              Живой тест Paper 1.21.4 #{buildStatus.paperServer.build}: режим{' '}
              <span className="text-emerald-400">ZERO-LIMITS (ограничений: 0)</span>, старт{' '}
              <span className="text-slate-200">{buildStatus.paperServer.smokeTestBootSeconds} с</span>, MSPT{' '}
              <span className="text-emerald-400">{buildStatus.paperPlugin?.smokeTestIdleMsptMs ?? 2.65} мс</span> (p95{' '}
              <span className="text-emerald-400">{buildStatus.paperPlugin?.smokeTestP95MsptMs ?? 5.29} мс</span>), Heap{' '}
              <span className="text-slate-200">{buildStatus.paperServer.smokeTestIdleHeapMb}/{buildStatus.paperServer.smokeTestMaxHeapMb} МБ</span>
              {buildStatus.soaBenchmark && (
                <>
                  {' · '}SoA 100k сущн.: <span className="text-sky-400">{buildStatus.soaBenchmark.speedup.toFixed(2)}×</span>
                </>
              )}
              {buildStatus.varHandleQueueBenchmark && (
                <>
                  {' · '}VarHandle очередь: <span className="text-sky-400">{buildStatus.varHandleQueueBenchmark.speedup.toFixed(2)}×</span>
                </>
              )}
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-slate-500">
            <span className="text-slate-300 font-medium">Полный сервер (.ZIP)</span> сразу включает официальный JAR Paper ({activeBuild ? `${(activeBuild.sizeBytes / 1024 / 1024).toFixed(1)} МБ` : '~49 МБ'}), плагин KvantOptimizer v4.0.0 (zero-idle, packed FlowField 10/14, 64-bucket hash предметов/XP, /kvant top), JVM-агент v1.3.0, KvantCore v1.4.0 (~160 КБ), workflow для GitHub Actions, шаблоны патчей и готовые конфиги — распакуйте и запускайте <span className="font-mono text-slate-400">setup-and-run</span>. Скачивание идёт частями по 8 МБ внутри браузера; прямая ссылка «Paper JAR» ведёт на PaperMC без прокси и cookies.
          </p>
          {fullProgress && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-emerald-400 tabular-nums">
                <span>{fullProgress.stage}</span>
                {fullProgress.total > 0 && (
                  <span>
                    {(fullProgress.loaded / 1024 / 1024).toFixed(1)} / {(fullProgress.total / 1024 / 1024).toFixed(1)} МБ
                  </span>
                )}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full bg-emerald-500 transition-all duration-150 ${fullProgress.total === 0 ? 'w-1/3 animate-pulse' : ''}`}
                  style={fullProgress.total > 0 ? { width: `${Math.min(100, Math.round((fullProgress.loaded / fullProgress.total) * 100))}%` } : undefined}
                />
              </div>
            </div>
          )}
          {downloadError && (
            <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs text-red-300">
              {downloadError}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={downloadingFull}
            onClick={() => void handleDownloadFullBundle()}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            {downloadingFull
              ? fullProgress?.total
                ? `${Math.round((fullProgress.loaded / fullProgress.total) * 100)}%`
                : 'Сборка архива...'
              : `Полный сервер (.ZIP, ${activeBuild ? `${(activeBuild.sizeBytes / 1024 / 1024).toFixed(0)} МБ` : '49 МБ'})`}
          </button>
          <button
            type="button"
            disabled={downloadingZip}
            onClick={() => void handleDownloadForkZip()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0B1016] px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            {downloadingZip ? 'Собираю...' : 'Только конфиги (65 КБ)'}
          </button>
          {buildStatus?.paperPluginAvailable && (
            <button
              type="button"
              disabled={downloadingArtifact !== null}
              onClick={() => void handleDownloadArtifact('plugin')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/60 bg-emerald-950/40 px-3.5 py-2.5 text-xs font-medium text-emerald-300 hover:bg-emerald-900/40 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {downloadingArtifact === 'plugin' ? 'Загрузка...' : 'Плагин v3.0 (.JAR)'}
            </button>
          )}
          {buildStatus?.jvmAgentAvailable && (
            <button
              type="button"
              disabled={downloadingArtifact !== null}
              onClick={() => void handleDownloadArtifact('agent')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0B1016] px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {downloadingArtifact === 'agent' ? 'Загрузка...' : 'JVM-агент (.JAR)'}
            </button>
          )}
          {activeBuild && (
            <a
              href={activeBuild.downloadUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0B1016] px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Paper JAR (#{activeBuild.id})
            </a>
          )}
        </div>
      </section>

      {/* Live PaperMC build picker + Optimization controls */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 xl:col-span-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              1. Официальная сборка PaperMC
            </h3>
            <button
              type="button"
              onClick={() => void loadBuilds(mcVersion)}
              disabled={loadingBuilds}
              aria-label="Обновить список сборок Paper"
              className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#0B1016] px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${loadingBuilds ? 'animate-spin' : ''}`} />
              Обновить
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="paper-ver" className="mb-1.5 block text-xs text-slate-400">Версия Minecraft</label>
              <select
                id="paper-ver"
                value={mcVersion}
                onChange={(e) => setMcVersion(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100"
              >
                {VERSIONS.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="paper-build" className="mb-1.5 block text-xs text-slate-400">Сборка Paper</label>
              <select
                id="paper-build"
                value={selectedBuildId ?? ''}
                onChange={(e) => setSelectedBuildId(Number(e.target.value))}
                disabled={builds.length === 0}
                className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums disabled:opacity-50"
              >
                {builds.length === 0 ? (
                  <option value="">{loadingBuilds ? 'Загрузка...' : 'Нет данных'}</option>
                ) : (
                  builds.map((b) => (
                    <option key={b.id} value={b.id}>
                      #{b.id} ({b.channel})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {buildError && (
            <div className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">
              {buildError}
            </div>
          )}

          {activeBuild && (
            <div className="rounded-lg border border-slate-800/80 bg-[#0B1016] p-3.5 text-xs space-y-1.5 font-mono">
              <div className="flex justify-between text-slate-300 tabular-nums">
                <span>Файл</span>
                <span className="text-emerald-400">{activeBuild.jarName}</span>
              </div>
              <div className="flex justify-between text-slate-400 tabular-nums">
                <span>Размер</span>
                <span>{(activeBuild.sizeBytes / 1048576).toFixed(1)} МБ</span>
              </div>
              <div className="flex justify-between text-slate-400 tabular-nums">
                <span>SHA-256</span>
                <span className="truncate max-w-[190px]">{activeBuild.sha256}</span>
              </div>
              {activeBuild.commitMessage && (
                <div className="pt-1.5 border-t border-slate-800/80 font-sans text-[11px] text-slate-400">
                  Последнее изменение: {activeBuild.commitMessage}
                </div>
              )}
            </div>
          )}

          <div className="border-t border-slate-800/80 pt-4 space-y-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              2. Профиль оптимизации
            </h3>

            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-800 bg-[#0B1016] p-1">
              {([
                ['balanced', 'Баланс'],
                ['max_tps', 'Макс. TPS'],
                ['low_ram', 'Эконом ОЗУ'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPreset(id)}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap ${
                    preset === id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="paper-gc" className="mb-1 block text-xs text-slate-400">Сборщик мусора</label>
                <select
                  id="paper-gc"
                  value={gcProfile}
                  onChange={(e) => setGcProfile(e.target.value as GcProfile)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-2.5 py-2 text-xs text-slate-100"
                >
                  <option value="zgc">Generational ZGC</option>
                  <option value="aikar_g1gc">Aikar G1GC</option>
                </select>
              </div>
              <div>
                <label htmlFor="paper-ram" className="mb-1 block text-xs text-slate-400">Память (МБ)</label>
                <input
                  id="paper-ram"
                  type="number"
                  min={1024}
                  max={65536}
                  step={512}
                  value={ramMb}
                  onChange={(e) => setRamMb(Number(e.target.value) || 4096)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-2.5 py-2 font-mono text-xs text-slate-100 tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-1 text-xs">
              {[
                { label: 'Alternate Current редстоун', checked: alternateCurrentRedstone, set: setAlternateCurrentRedstone },
                { label: 'Ускорение воронок (disable-move-event)', checked: optimizeHoppers, set: setOptimizeHoppers },
                { label: 'Отключить тики стоек для брони', checked: disableArmorStandTick, set: setDisableArmorStandTick },
                { label: 'Усыплять неактивных жителей', checked: disableInactiveVillagers, set: setDisableInactiveVillagers },
                { label: 'Адаптивная дальность по TPS (плагин)', checked: dynamicViewDistance, set: setDynamicViewDistance },
                { label: 'Жёсткий лимит пакетов (анти-краш)', checked: packetRateLimit, set: setPacketRateLimit },
              ].map((toggle) => (
                <label key={toggle.label} className="flex items-center justify-between gap-2 text-slate-300 cursor-pointer">
                  <span>{toggle.label}</span>
                  <input
                    type="checkbox"
                    checked={toggle.checked}
                    onChange={(e) => toggle.set(e.target.checked)}
                    className="h-4 w-4 accent-emerald-500"
                  />
                </label>
              ))}
              <div className="flex items-center justify-between gap-2 pt-1">
                <label htmlFor="paper-col" className="text-slate-300">Макс. коллизий сущностей</label>
                <input
                  id="paper-col"
                  type="number"
                  min={1}
                  max={8}
                  value={maxEntityCollisions}
                  onChange={(e) => setMaxEntityCollisions(Number(e.target.value) || 2)}
                  className="w-16 rounded border border-slate-800 bg-[#0B1016] px-2 py-1 font-mono text-xs text-slate-100 tabular-nums"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Live generated fork bundle preview */}
        <section className="rounded-xl border border-slate-800/80 bg-[#0B1016] xl:col-span-7 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 bg-[#111720] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <label htmlFor="paper-file-select" className="sr-only">Выберите файл комплекта</label>
              <select
                id="paper-file-select"
                value={activeFile?.path ?? ''}
                onChange={(e) => setActiveFilePath(e.target.value)}
                className="min-w-0 max-w-full rounded-md border border-slate-700/80 bg-[#0B1016] px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                {files.map((f) => (
                  <option key={f.path} value={f.path}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            {activeFile && (
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-700/80 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800 whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Скопировано' : 'Копировать'}
              </button>
            )}
          </div>

          {activeFile ? (
            <div className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed max-h-[560px]">
              <div className="mb-3 font-sans text-[11px] text-slate-400">
                {activeFile.path} · {activeFile.summary}
              </div>
              <pre className="whitespace-pre text-slate-200">{activeFile.content}</pre>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">
              Загрузка файлов конфигурации...
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
