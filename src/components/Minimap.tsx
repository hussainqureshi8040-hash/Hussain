import { useEffect, useRef } from 'react';
import { MinimapEntity, WORLD_CONFIG } from '../game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  entities: MinimapEntity[];
  checkpointX: number | null;
  checkpointZ: number | null;
  onClick: () => void;
}

export function Minimap({
  playerX,
  playerZ,
  playerHeading,
  entities,
  checkpointX,
  checkpointZ,
  onClick,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const scale = 0.56; // pixels per world meter

    ctx.clearRect(0, 0, w, h);

    // Ocean base
    ctx.fillStyle = '#0c3b4c';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);

    const toScreenX = (wx: number) => (wx - playerX) * scale;
    const toScreenY = (wz: number) => (wz - playerZ) * scale;

    // Island land mass
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(
      toScreenX(WORLD_CONFIG.islandMinX),
      toScreenY(WORLD_CONFIG.islandMinZ),
      (WORLD_CONFIG.islandMaxX - WORLD_CONFIG.islandMinX - 42) * scale,
      (WORLD_CONFIG.islandMaxZ - WORLD_CONFIG.islandMinZ) * scale,
    );

    // Golden beach strip
    ctx.fillStyle = '#a68c5c';
    ctx.fillRect(
      toScreenX(148),
      toScreenY(WORLD_CONFIG.islandMinZ),
      (215 - 148) * scale,
      (WORLD_CONFIG.islandMaxZ - WORLD_CONFIG.islandMinZ) * scale,
    );

    // Marina Pier
    const p = WORLD_CONFIG.pier;
    ctx.fillStyle = '#6f4e37';
    ctx.fillRect(
      toScreenX(p.startX),
      toScreenY(p.centerZ - p.halfWidth),
      (p.endX - p.startX) * scale,
      p.halfWidth * 2 * scale,
    );

    // Roads
    ctx.fillStyle = '#475569';
    const rw = WORLD_CONFIG.roadWidth * scale;
    for (const rx of WORLD_CONFIG.nsRoads) {
      ctx.fillRect(toScreenX(rx) - rw / 2, toScreenY(-310), rw, 620 * scale);
    }
    for (const rz of WORLD_CONFIG.ewRoads) {
      ctx.fillRect(toScreenX(-305), toScreenY(rz) - rw / 2, 470 * scale, rw);
    }

    // Downtown Plaza highlight
    ctx.fillStyle = '#2d5a3f';
    ctx.fillRect(toScreenX(-96), toScreenY(24), 72 * scale, 72 * scale);

    // Entities
    for (const e of entities) {
      const ex = toScreenX(e.x);
      const ey = toScreenY(e.z);
      if (Math.abs(ex) > w / 2 + 12 || Math.abs(ey) > h / 2 + 12) continue;

      if (e.type === 'traffic') {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      } else if (e.type === 'parked') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(ex - 2.5, ey - 2.5, 5, 5);
      } else if (e.type === 'repair') {
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'stunt') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(ex - 2.5, ey - 2.5, 5, 5);
      } else if (e.type === 'police') {
        ctx.fillStyle = e.flashing ? (Math.floor(performance.now() / 160) % 2 === 0 ? '#ef4444' : '#3b82f6') : '#60a5fa';
        ctx.beginPath();
        ctx.arc(ex, ey, e.flashing ? 4.5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Checkpoint beacon (clamped to rim so direction is always readable)
    if (checkpointX !== null && checkpointZ !== null) {
      let cx = toScreenX(checkpointX);
      let cy = toScreenY(checkpointZ);
      const maxX = w / 2 - 10;
      const maxY = h / 2 - 10;
      const d = Math.hypot(cx, cy);
      if (d > Math.min(maxX, maxY)) {
        const s = (Math.min(maxX, maxY) - 2) / d;
        cx *= s;
        cy *= s;
      }
      ctx.fillStyle = '#06b6d4';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player heading chevron
    ctx.rotate(-playerHeading);
    ctx.fillStyle = '#ff5a28';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }, [playerX, playerZ, playerHeading, entities, checkpointX, checkpointZ]);

  return (
    <button
      type="button"
      onClick={onClick}
      title="Open full map (M)"
      className="group relative block overflow-hidden rounded-lg border border-white/25 bg-[#0c2330] shadow-xl transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-cyan-400"
    >
      <canvas ref={canvasRef} width={176} height={140} className="block h-[140px] w-[176px]" />
      <span className="pointer-events-none absolute right-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-white/90">
        M
      </span>
    </button>
  );
}
