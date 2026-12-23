import { useState } from 'react';
import { CheckCircle2, Play } from 'lucide-react';
import type { NbtRoundTripResult, ProtocolRoundTripResult } from '../types';

interface ProtocolViewProps {
  defaultPort: number;
  defaultCompression: number;
}

export function ProtocolView({ defaultPort, defaultCompression }: ProtocolViewProps) {
  const [host, setHost] = useState('play.example.local');
  const [port, setPort] = useState(String(defaultPort));
  const [username, setUsername] = useState('SteveDev');
  const [protocolVersion, setProtocolVersion] = useState('769');
  const [compression, setCompression] = useState(String(defaultCompression));
  const [result, setResult] = useState<ProtocolRoundTripResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nbtHealth, setNbtHealth] = useState('20');
  const [nbtX, setNbtX] = useState('128.5');
  const [nbtY, setNbtY] = useState('65');
  const [nbtZ, setNbtZ] = useState('-42.25');
  const [nbtResult, setNbtResult] = useState<NbtRoundTripResult | null>(null);
  const [nbtLoading, setNbtLoading] = useState(false);

  const runProtocolTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/protocol/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host,
          port: Number(port),
          username,
          protocolVersion: Number(protocolVersion),
          compressionThreshold: Number(compression),
        }),
      });
      if (!res.ok) throw new Error('Не удалось проверить пакеты.');
      setResult((await res.json()) as ProtocolRoundTripResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка проверки протокола.');
    } finally {
      setLoading(false);
    }
  };

  const runNbtTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setNbtLoading(true);
    try {
      const res = await fetch('/api/protocol/nbt-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          health: Number(nbtHealth),
          x: Number(nbtX),
          y: Number(nbtY),
          z: Number(nbtZ),
        }),
      });
      if (res.ok) {
        setNbtResult((await res.json()) as NbtRoundTripResult);
      }
    } finally {
      setNbtLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Binary Protocol Tester */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Проверка бинарного протокола Minecraft 1.21.4 (769)
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Реально кодирует Handshake, Status Response (SLP), Login Start и Login Success в бинарные фреймы VarInt + zlib, затем декодирует обратно и вычисляет точный Offline UUID v3.
          </p>
        </div>

        <form onSubmit={runProtocolTest} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label htmlFor="proto-host" className="mb-1.5 block text-xs font-medium text-slate-400">
              Адрес сервера
            </label>
            <input
              id="proto-host"
              type="text"
              value={host}
              onChange={(e) => setHost(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="proto-port" className="mb-1.5 block text-xs font-medium text-slate-400">
              Порт
            </label>
            <input
              id="proto-port"
              type="number"
              value={port}
              onChange={(e) => setPort(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="proto-user" className="mb-1.5 block text-xs font-medium text-slate-400">
              Никнейм
            </label>
            <input
              id="proto-user"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="proto-ver" className="mb-1.5 block text-xs font-medium text-slate-400">
              Порог zlib (Б)
            </label>
            <input
              id="proto-ver"
              type="number"
              value={compression}
              onChange={(e) => setCompression(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              {loading ? 'Кодирую...' : 'Проверить пакеты'}
            </button>
          </div>
          <input type="hidden" value={protocolVersion} onChange={(e) => setProtocolVersion(e.target.value)} />
        </form>

        {error && (
          <div className="rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-slate-800/80 py-3 text-xs font-mono tabular-nums">
              <span className="text-slate-400">Offline UUID v3: <span className="text-emerald-400">{result.offlineUuid}</span></span>
              <span className="text-slate-400">Без сжатия: <span className="text-slate-200">{result.totalRawBytes} Б</span></span>
              <span className="text-slate-400">В сети: <span className="text-slate-200">{result.totalWireBytes} Б</span></span>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {result.packets.map((pkt) => (
                <div key={pkt.name} className="rounded-lg border border-slate-800/80 bg-[#0B1016] p-4 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="font-medium text-sm text-slate-100">
                      {pkt.name} <span className="ml-1 font-mono text-xs text-slate-500">{pkt.packetId}</span>
                    </div>
                    <div className="font-mono text-xs text-slate-400 tabular-nums">
                      {pkt.bytesCompressed} Б {pkt.savedPercent > 0 ? `(−${pkt.savedPercent}%)` : ''}
                    </div>
                  </div>
                  <pre className="overflow-x-auto rounded bg-[#111720] p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                    {pkt.hex}
                  </pre>
                  <pre className="overflow-x-auto rounded bg-[#111720]/60 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
                    {JSON.stringify(pkt.decoded, null, 2)}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Binary NBT Round-trip Lab */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111720] p-5 space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Кодек NBT (Named Binary Tag)
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Упаковывает профиль игрока в бинарный CompoundTag (String, Int, Short, Long, Double, Byte, IntArray) и сверяет точное обратное декодирование.
          </p>
        </div>

        <form onSubmit={runNbtTest} className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <div>
            <label htmlFor="nbt-health" className="mb-1.5 block text-xs font-medium text-slate-400">Здоровье (0–20)</label>
            <input id="nbt-health" type="number" value={nbtHealth} onChange={(e) => setNbtHealth(e.target.value)} className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums" />
          </div>
          <div>
            <label htmlFor="nbt-x" className="mb-1.5 block text-xs font-medium text-slate-400">X</label>
            <input id="nbt-x" type="number" step="0.25" value={nbtX} onChange={(e) => setNbtX(e.target.value)} className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums" />
          </div>
          <div>
            <label htmlFor="nbt-y" className="mb-1.5 block text-xs font-medium text-slate-400">Y</label>
            <input id="nbt-y" type="number" step="0.25" value={nbtY} onChange={(e) => setNbtY(e.target.value)} className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums" />
          </div>
          <div>
            <label htmlFor="nbt-z" className="mb-1.5 block text-xs font-medium text-slate-400">Z</label>
            <input id="nbt-z" type="number" step="0.25" value={nbtZ} onChange={(e) => setNbtZ(e.target.value)} className="w-full rounded-lg border border-slate-800 bg-[#0B1016] px-3 py-2 font-mono text-sm text-slate-100 tabular-nums" />
          </div>
          <div className="col-span-2 flex items-end sm:col-span-1">
            <button
              type="submit"
              disabled={nbtLoading}
              className="w-full rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap"
            >
              {nbtLoading ? 'Проверка...' : 'Тест NBT'}
            </button>
          </div>
        </form>

        {nbtResult && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-800/80 bg-[#0B1016] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">Бинарный дамп ({nbtResult.rootName})</span>
                <span className="font-mono text-slate-400 tabular-nums">{nbtResult.bytes} байт</span>
              </div>
              <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-slate-300">
                {nbtResult.hex}
              </pre>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-[#0B1016] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">Декодированное дерево</span>
                <span className={`inline-flex items-center gap-1 font-medium ${nbtResult.lossless ? 'text-emerald-400' : 'text-red-400'}`}>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {nbtResult.lossless ? 'Без потерь' : 'Расхождение'}
                </span>
              </div>
              <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-emerald-300 max-h-64">
                {JSON.stringify(nbtResult.decoded, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
