import { useEffect, useRef } from 'react';
import type { RegionSnapshot, SimPlayer } from '../types';

interface RegionCanvasMapProps {
  regions: RegionSnapshot[];
  players: SimPlayer[];
  selectedRegionKey: string | null;
  onSelectRegion: (key: string | null) => void;
}

const THREAD_COLORS = [
  'rgba(16, 185, 129, 0.28)', // emerald
  'rgba(56, 189, 248, 0.26)', // sky
  'rgba(245, 158, 11, 0.26)', // amber
  'rgba(167, 139, 250, 0.26)', // violet
];

const THREAD_STROKES = [
  'rgba(16, 185, 129, 0.72)',
  'rgba(56, 189, 248, 0.72)',
  'rgba(245, 158, 11, 0.72)',
  'rgba(167, 139, 250, 0.72)',
];

const WORLD_MIN = -384;
const WORLD_SPAN = 768; // 6x6 regions of 128 blocks each

export function RegionCanvasMap({
  regions,
  players,
  selectedRegionKey,
  onSelectRegion,
}: RegionCanvasMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Background
    ctx.fillStyle = '#0B1016';
    ctx.fillRect(0, 0, width, height);

    const cells = 6; // rx, rz in -3..2
    const cellW = width / cells;
    const cellH = height / cells;

    // Subtle chunk grid inside regions
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= cells * 2; i++) {
      const gx = (i / (cells * 2)) * width;
      const gy = (i / (cells * 2)) * height;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }

    // Active regions shaded by assigned worker thread
    for (const r of regions) {
      const col = r.rx + 3;
      const row = r.rz + 3;
      if (col < 0 || col >= cells || row < 0 || row >= cells) continue;
      const x = col * cellW;
      const y = row * cellH;
      const threadIdx = r.workerThread % THREAD_COLORS.length;
      const isSelected = selectedRegionKey === r.key;

      ctx.fillStyle = THREAD_COLORS[threadIdx];
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);

      ctx.strokeStyle = isSelected ? '#F8FAFC' : THREAD_STROKES[threadIdx];
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeRect(x + 2, y + 2, cellW - 4, cellH - 4);

      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.font = cellW < 64 ? '500 9px "JetBrains Mono", monospace' : '500 10px "JetBrains Mono", monospace';
      ctx.fillText(`${r.rx},${r.rz}`, x + 5, y + 12);
      if (cellW >= 64) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.9)';
        ctx.fillText(`T${r.workerThread} · ${r.players}`, x + 5, y + cellH - 6);
      }
    }

    // Major region boundaries
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= cells; i++) {
      const px = i * cellW;
      const py = i * cellH;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
      ctx.stroke();
    }

    // Spawn origin crosshair (0, 0)
    const originX = ((0 - WORLD_MIN) / WORLD_SPAN) * width;
    const originY = ((0 - WORLD_MIN) / WORLD_SPAN) * height;
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.35)';
    ctx.beginPath();
    ctx.moveTo(originX - 6, originY);
    ctx.lineTo(originX + 6, originY);
    ctx.moveTo(originX, originY - 6);
    ctx.lineTo(originX, originY + 6);
    ctx.stroke();

    // Players
    for (const p of players) {
      const px = ((p.x - WORLD_MIN) / WORLD_SPAN) * width;
      const py = ((p.z - WORLD_MIN) / WORLD_SPAN) * height;
      const highlighted = selectedRegionKey === p.regionKey;
      ctx.beginPath();
      ctx.arc(px, py, highlighted ? 4 : 3, 0, Math.PI * 2);
      ctx.fillStyle = highlighted ? '#F8FAFC' : '#34D399';
      ctx.fill();
      ctx.strokeStyle = '#0B0F14';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }, [regions, players, selectedRegionKey]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const col = Math.floor((x / rect.width) * 6);
    const row = Math.floor((y / rect.height) * 6);
    const rx = col - 3;
    const rz = row - 3;
    const key = `${rx}:${rz}`;
    const exists = regions.some((r) => r.key === key);
    if (!exists) {
      onSelectRegion(null);
      return;
    }
    onSelectRegion(selectedRegionKey === key ? null : key);
  };

  return (
    <canvas
      ref={canvasRef}
      data-testid="region-map-canvas"
      onClick={handleClick}
      aria-label="Интерактивная карта активных регионов мира"
      className="h-[300px] w-full cursor-pointer rounded-lg border border-slate-800/80 block"
    />
  );
}
