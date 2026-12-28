import { useEffect, useRef } from 'react';
import { X, MapPin, Navigation } from 'lucide-react';
import {
  AUTHORED_WORLD_LOTS,
  BEACH_X1,
  BLOCK,
  CITY,
  CITY_LANDMARKS,
  CONTACTS,
  HALF,
  N,
  ROAD,
  blockStart,
  roadCenter,
} from '../game/worldData';

interface CityMapModalProps {
  open: boolean;
  playerX: number;
  playerZ: number;
  targetX: number | null;
  targetZ: number | null;
  onClose: () => void;
  onSetWaypoint: (x: number, z: number) => void;
  onFastTravel: (x: number, z: number, label: string) => void;
}

export function CityMapModal({
  open,
  playerX,
  playerZ,
  targetX,
  targetZ,
  onClose,
  onSetWaypoint,
  onFastTravel,
}: CityMapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const c = canvasRef.current;
    if (!c) return;
    const g = c.getContext('2d');
    if (!g) return;

    const size = c.width;
    const total = CITY + 240;
    const scale = size / total;
    const ox = size * 0.43;
    const oz = size * 0.5;

    g.fillStyle = '#070e18';
    g.fillRect(0, 0, size, size);

    // Sea Side Beach + Ocean + Pier
    g.fillStyle = '#0c3b56';
    g.fillRect(ox + BEACH_X1 * scale, 0, size, size);
    g.fillStyle = '#9c8353';
    g.fillRect(
      ox + HALF * scale,
      oz - HALF * scale,
      (BEACH_X1 - HALF) * scale,
      CITY * scale
    );
    g.fillStyle = '#a87443';
    g.fillRect(ox + HALF * scale, oz - 8 * scale, 132 * scale, 16 * scale);

    // City slab
    g.fillStyle = '#111926';
    g.fillRect(ox - HALF * scale, oz - HALF * scale, CITY * scale, CITY * scale);

    // Roads
    g.fillStyle = '#223045';
    for (let i = 0; i <= N; i++) {
      const rx = roadCenter(i);
      g.fillRect(
        ox + (rx - ROAD / 2) * scale,
        oz - HALF * scale,
        ROAD * scale,
        CITY * scale
      );
      g.fillRect(
        ox - HALF * scale,
        oz + (rx - ROAD / 2) * scale,
        CITY * scale,
        ROAD * scale
      );
    }

    const authoredSet = new Set(AUTHORED_WORLD_LOTS.map(([bi, bj]) => `${bi}:${bj}`));
    const luxurySet = new Set(['11:2', '12:2', '13:2', '11:3', '12:3', '13:3']);

    // Blocks colored by zone
    for (let bi = 0; bi < N; bi++) {
      for (let bj = 0; bj < N; bj++) {
        const bx = blockStart(bi);
        const bz = blockStart(bj);
        const key = `${bi}:${bj}`;
        const isRes = (bi <= 3 && bj <= 5) || (bi <= 2 && bj >= 6 && bj <= 10);
        const isDt = bi >= 4 && bi <= 7 && bj >= 5 && bj <= 9;

        let fill = '#192436';
        if (authoredSet.has(key)) fill = '#1e425e';
        else if (luxurySet.has(key)) fill = '#4d411c';
        else if (bi === 6 && bj === 7) fill = '#1c4d36';
        else if (isRes) fill = '#18362a';
        else if (isDt) fill = '#22304d';

        g.fillStyle = fill;
        g.fillRect(ox + bx * scale, oz + bz * scale, BLOCK * scale, BLOCK * scale);
      }
    }

    // All 25 Landmarks / GTA Locations
    g.font = '700 9px "Plus Jakarta Sans", sans-serif';
    g.textAlign = 'center';
    for (const lm of CITY_LANDMARKS) {
      const lx = ox + lm.x * scale;
      const lz = oz + lm.z * scale;
      g.fillStyle = lm.color;
      g.beginPath();
      g.arc(lx, lz, 3.6, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = '#e2e8f0';
      g.fillText(lm.shortLabel, lx, lz - 6);
    }

    // Contacts
    for (const ct of CONTACTS) {
      g.fillStyle = '#22d3ee';
      g.beginPath();
      g.arc(ox + ct.x * scale, oz + ct.z * scale, 3.2, 0, Math.PI * 2);
      g.fill();
    }

    // Target waypoint
    if (targetX !== null && targetZ !== null) {
      g.strokeStyle = '#f59e0b';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(ox + targetX * scale, oz + targetZ * scale, 8, 0, Math.PI * 2);
      g.stroke();
    }

    // Player
    g.fillStyle = '#f8fafc';
    g.beginPath();
    g.arc(ox + playerX * scale, oz + playerZ * scale, 6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ef4444';
    g.lineWidth = 2;
    g.stroke();
  }, [open, playerX, playerZ, targetX, targetZ]);

  if (!open) return null;

  const handleMapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * c.width;
    const pz = ((e.clientY - rect.top) / rect.height) * c.height;
    const total = CITY + 240;
    const scale = c.width / total;
    const ox = c.width * 0.43;
    const oz = c.height * 0.5;
    const worldX = (px - ox) / scale;
    const worldZ = (pz - oz) / scale;
    onSetWaypoint(worldX, worldZ);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4">
      <div className="w-full max-w-5xl bg-slate-900 border border-slate-700/80 rounded-xl shadow-2xl p-5 flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between mb-3 shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold tracking-wide text-slate-100">
              OpenCity Metropolis &amp; Sea Side Map
            </h2>
            <p className="text-xs text-slate-400">
              Click anywhere on the grid to place a GPS waypoint, or pick any destination to Fast Travel
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
            aria-label="Close Map"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 min-h-0 flex-1">
          <div className="flex items-center justify-center min-h-0">
            <canvas
              ref={canvasRef}
              width={640}
              height={640}
              onClick={handleMapClick}
              className="w-full max-w-[580px] aspect-square rounded-lg border border-slate-700 cursor-crosshair block"
            />
          </div>

          <div className="bg-slate-950/90 border border-slate-800 rounded-lg p-3 flex flex-col min-h-0">
            <div className="text-xs font-semibold text-slate-300 mb-2 shrink-0">
              City Destinations ({CITY_LANDMARKS.length})
            </div>
            <div className="overflow-y-auto space-y-1.5 pr-1 flex-1">
              {CITY_LANDMARKS.map((lm) => (
                <div
                  key={lm.id}
                  className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800/90 rounded px-2.5 py-1.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: lm.color }}
                    />
                    <span className="text-slate-200 font-medium truncate">{lm.name}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onSetWaypoint(lm.x, lm.z)}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300"
                      title="Set GPS Waypoint"
                    >
                      <MapPin className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => onFastTravel(lm.x, lm.z, lm.name)}
                      className="px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500 hover:text-slate-950 text-cyan-300 font-semibold flex items-center gap-1 transition-colors"
                      title={`Fast Travel to ${lm.name}`}
                    >
                      <Navigation className="w-3 h-3" />
                      Go
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 shrink-0">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-white border border-red-500 inline-block" />
              You
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block" />
              Contract Contacts
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              GPS Waypoint
            </span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-400 transition-colors"
          >
            Return to City
          </button>
        </div>
      </div>
    </div>
  );
}
