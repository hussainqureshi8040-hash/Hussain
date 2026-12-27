import { X, Navigation, Zap } from 'lucide-react';
import { LANDMARKS, LandmarkDef, RAMP_DEFS, SavedStats, WORLD_CONFIG } from '../game/types';

interface FullMapModalProps {
  open: boolean;
  onClose: () => void;
  playerX: number;
  playerZ: number;
  checkpointX: number | null;
  checkpointZ: number | null;
  stats: SavedStats;
  onFastTravel: (x: number, z: number, heading: number, name: string) => void;
  onSetWaypoint: (x: number, z: number, name: string) => void;
}

const MAP_MIN_X = -350;
const MAP_MAX_X = 365;
const MAP_MIN_Z = -350;
const MAP_MAX_Z = 350;

function toPctX(x: number): number {
  return ((x - MAP_MIN_X) / (MAP_MAX_X - MAP_MIN_X)) * 100;
}
function toPctY(z: number): number {
  return ((z - MAP_MIN_Z) / (MAP_MAX_Z - MAP_MIN_Z)) * 100;
}

const KIND_COLOR: Record<LandmarkDef['kind'], string> = {
  spawn: '#ff5a28',
  stunt: '#f59e0b',
  repair: '#22c55e',
  garage: '#06b6d4',
  pier: '#a855f7',
  plaza: '#e2e8f0',
  beach: '#facc15',
};

export function FullMapModal({
  open,
  onClose,
  playerX,
  playerZ,
  checkpointX,
  checkpointZ,
  stats,
  onFastTravel,
  onSetWaypoint,
}: FullMapModalProps) {
  if (!open) return null;

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const wx = MAP_MIN_X + px * (MAP_MAX_X - MAP_MIN_X);
    const wz = MAP_MIN_Z + py * (MAP_MAX_Z - MAP_MIN_Z);
    onSetWaypoint(wx, wz, 'Custom GPS Pin');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 sm:p-6"
      role="dialog"
      aria-label="Vice Horizon Open Map"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0f172a] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-white">Vice Horizon Open Map</h2>
            <p className="text-xs text-slate-400">
              Click anywhere on the map to set a GPS waypoint, or select a district to fast travel.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white hover:bg-white/15"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-0 lg:grid-cols-[1.45fr_1fr]">
          {/* Interactive Map Canvas */}
          <div className="relative aspect-square w-full overflow-hidden bg-[#0a3647] lg:aspect-auto lg:min-h-[480px]">
            <div
              onClick={handleMapClick}
              className="relative h-full w-full cursor-crosshair"
              title="Click to place GPS waypoint"
            >
              {/* Island Land */}
              <div
                className="absolute bg-[#243040]"
                style={{
                  left: `${toPctX(WORLD_CONFIG.islandMinX)}%`,
                  top: `${toPctY(WORLD_CONFIG.islandMinZ)}%`,
                  width: `${toPctX(158) - toPctX(WORLD_CONFIG.islandMinX)}%`,
                  height: `${toPctY(WORLD_CONFIG.islandMaxZ) - toPctY(WORLD_CONFIG.islandMinZ)}%`,
                }}
              />
              {/* Golden Beach */}
              <div
                className="absolute bg-[#b49661]"
                style={{
                  left: `${toPctX(148)}%`,
                  top: `${toPctY(WORLD_CONFIG.islandMinZ)}%`,
                  width: `${toPctX(218) - toPctX(148)}%`,
                  height: `${toPctY(WORLD_CONFIG.islandMaxZ) - toPctY(WORLD_CONFIG.islandMinZ)}%`,
                }}
              />
              {/* Marina Pier */}
              <div
                className="absolute bg-[#7c5636]"
                style={{
                  left: `${toPctX(WORLD_CONFIG.pier.startX)}%`,
                  top: `${toPctY(WORLD_CONFIG.pier.centerZ - WORLD_CONFIG.pier.halfWidth)}%`,
                  width: `${toPctX(WORLD_CONFIG.pier.endX) - toPctX(WORLD_CONFIG.pier.startX)}%`,
                  height: `${toPctY(WORLD_CONFIG.pier.centerZ + WORLD_CONFIG.pier.halfWidth) - toPctY(WORLD_CONFIG.pier.centerZ - WORLD_CONFIG.pier.halfWidth)}%`,
                }}
              />

              {/* NS Roads */}
              {WORLD_CONFIG.nsRoads.map((rx) => (
                <div
                  key={`ns-${rx}`}
                  className="pointer-events-none absolute bg-[#516072]"
                  style={{
                    left: `${toPctX(rx - 10)}%`,
                    top: `${toPctY(-310)}%`,
                    width: `${toPctX(rx + 10) - toPctX(rx - 10)}%`,
                    height: `${toPctY(310) - toPctY(-310)}%`,
                  }}
                />
              ))}
              {/* EW Roads */}
              {WORLD_CONFIG.ewRoads.map((rz) => (
                <div
                  key={`ew-${rz}`}
                  className="pointer-events-none absolute bg-[#516072]"
                  style={{
                    left: `${toPctX(-305)}%`,
                    top: `${toPctY(rz - 10)}%`,
                    width: `${toPctX(165) - toPctX(-305)}%`,
                    height: `${toPctY(rz + 10) - toPctY(rz - 10)}%`,
                  }}
                />
              ))}

              {/* Stunt ramps */}
              {RAMP_DEFS.map((r) => (
                <div
                  key={r.id}
                  className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-amber-400 ring-1 ring-black"
                  style={{ left: `${toPctX(r.x)}%`, top: `${toPctY(r.z)}%` }}
                  title={r.name}
                />
              ))}

              {/* Checkpoint / GPS */}
              {checkpointX !== null && checkpointZ !== null && (
                <div
                  className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-cyan-400 shadow-lg"
                  style={{ left: `${toPctX(checkpointX)}%`, top: `${toPctY(checkpointZ)}%` }}
                />
              )}

              {/* District Labels */}
              <div className="pointer-events-none absolute text-[11px] font-semibold tracking-wider text-white/75" style={{ left: '22%', top: '44%' }}>
                DOWNTOWN
              </div>
              <div className="pointer-events-none absolute text-[11px] font-semibold tracking-wider text-white/80" style={{ left: '57%', top: '34%' }}>
                OCEAN DRIVE
              </div>
              <div className="pointer-events-none absolute text-[11px] font-semibold tracking-wider text-slate-900/80" style={{ left: '72%', top: '26%' }}>
                BEACH
              </div>
              <div className="pointer-events-none absolute text-[11px] font-semibold tracking-wider text-white/85" style={{ left: '78%', top: '80%' }}>
                PIER
              </div>
              <div className="pointer-events-none absolute text-[11px] font-semibold tracking-wider text-white/70" style={{ left: '7%', top: '60%' }}>
                PALMS WEST
              </div>

              {/* Player Position */}
              <div
                className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#ff5a28] shadow-lg"
                style={{ left: `${toPctX(playerX)}%`, top: `${toPctY(playerZ)}%` }}
              />
            </div>
          </div>

          {/* Right Sidebar: Landmarks & Stats */}
          <div className="flex flex-col justify-between overflow-y-auto border-t border-white/10 bg-[#0b1220] p-5 lg:border-l lg:border-t-0">
            <div className="space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Fast Travel &amp; Landmarks
              </div>
              <div className="space-y-2">
                {LANDMARKS.map((lm) => (
                  <div
                    key={lm.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: KIND_COLOR[lm.kind] }}
                        />
                        <span className="truncate text-sm font-semibold text-white">{lm.name}</span>
                      </div>
                      <p className="truncate text-xs text-slate-400">{lm.description}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSetWaypoint(lm.x, lm.z, lm.name);
                          onClose();
                        }}
                        title="Set GPS"
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-white/5 text-cyan-300 hover:bg-cyan-500/20"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onFastTravel(lm.x, lm.z, lm.heading, lm.name);
                          onClose();
                        }}
                        className="flex h-8 items-center gap-1 rounded-md bg-white/10 px-2.5 text-xs font-medium text-white hover:bg-[#ff5a28]"
                      >
                        <Zap className="h-3 w-3" />
                        Go
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Best Records */}
            <div className="mt-5 border-t border-white/10 pt-4">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Career Records
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-400">Peak Cash</div>
                  <div className="font-mono-num text-sm font-semibold text-emerald-400">
                    ${stats.bestCash.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Checkpoints</div>
                  <div className="font-mono-num text-sm font-semibold text-cyan-300">
                    {stats.checkpointsCleared}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Best Jump</div>
                  <div className="font-mono-num text-sm font-semibold text-amber-300">
                    {stats.bestJumpMeters}m ({stats.totalJumps} total)
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Best Drift</div>
                  <div className="font-mono-num text-sm font-semibold text-white">
                    {stats.bestDrift.toLocaleString()} pts
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
