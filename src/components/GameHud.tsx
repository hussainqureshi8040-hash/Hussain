import { useState } from 'react';
import {
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Map as MapIcon,
  Radio,
  Star,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  GameHudSnapshot,
  TimeOfDay,
  TouchInputState,
  VehicleKind,
} from '../game/types';
import { Minimap } from './Minimap';

interface GameHudProps {
  hud: GameHudSnapshot;
  onOpenMap: () => void;
  onCycleCamera: () => void;
  onSetTime: (t: TimeOfDay) => void;
  onSwitchVehicle: (kind: VehicleKind) => void;
  onEnterExit: () => void;
  onRepair: () => void;
  onToggleMute: () => void;
  onNextRadio: () => void;
  onTouch: (partial: Partial<TouchInputState>) => void;
}

const TIME_OPTIONS: { id: TimeOfDay; label: string }[] = [
  { id: 'sunset', label: 'Sunset' },
  { id: 'day', label: 'Day' },
  { id: 'dawn', label: 'Dawn' },
  { id: 'night', label: 'Night' },
];

const GARAGE_OPTIONS: { kind: VehicleKind; label: string }[] = [
  { kind: 'supercar', label: 'Apex GT' },
  { kind: 'coupe', label: 'Ocean Coupe' },
  { kind: 'suv', label: 'Viper SUV' },
  { kind: 'police', label: 'Interceptor' },
];

export function GameHud({
  hud,
  onOpenMap,
  onCycleCamera,
  onSetTime,
  onSwitchVehicle,
  onEnterExit,
  onRepair,
  onToggleMute,
  onNextRadio,
  onTouch,
}: GameHudProps) {
  const [dockOpen, setDockOpen] = useState(true);
  const [garageOpen, setGarageOpen] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Bar: District & Radio on Left, Cash & Wanted & Actions on Right */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-xs font-medium text-white/90 drop-shadow">
            <span>{hud.district}</span>
            <span aria-hidden="true" className="text-white/50">·</span>
            <span className="font-mono-num text-cyan-300">
              GPS {hud.checkpointDistance}m
            </span>
          </div>
          {hud.inVehicle && (
            <button
              type="button"
              onClick={onNextRadio}
              className="pointer-events-auto flex w-fit items-center gap-1.5 rounded-md bg-black/50 px-2.5 py-1 text-[11px] font-medium text-white/85 hover:bg-black/70"
            >
              <Radio className="h-3 w-3 text-[#ff5a28]" />
              <span className="whitespace-nowrap">{hud.radioOn ? hud.radioTrack : 'Radio Off'}</span>
            </button>
          )}
        </div>

        {/* Top Right: Cash, Wanted Stars, Quick Utility Buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <div className="rounded-md bg-black/60 px-3 py-1.5 font-mono-num text-lg font-bold tracking-tight text-emerald-400">
              ${hud.cash.toLocaleString()}
            </div>
            <button
              type="button"
              onClick={onOpenMap}
              title="Open Map (M)"
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-md bg-black/60 text-white hover:bg-black/80"
            >
              <MapIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-md bg-black/60 text-white hover:bg-black/80"
            >
              {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          {hud.wantedStars > 0 && (
            <div className="flex items-center gap-1 rounded-md bg-black/65 px-2.5 py-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`h-4 w-4 ${
                    s <= hud.wantedStars
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-white/25'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Center floating toast / stunt / drift / context prompt */}
      <div className="flex flex-col items-center gap-2 self-center">
        {hud.driftScore >= 40 && (
          <div className="rounded-md bg-black/70 px-4 py-1.5 text-center">
            <span className="font-display text-2xl font-bold tracking-wide text-cyan-300">
              Drift {hud.driftScore.toLocaleString()}
            </span>
          </div>
        )}
        {hud.airTime >= 0.45 && (
          <div className="rounded-md bg-black/70 px-4 py-1.5 text-center">
            <span className="font-display text-2xl font-bold tracking-wide text-amber-300">
              Air {hud.airTime.toFixed(1)}s
            </span>
          </div>
        )}
        {hud.toast && (
          <div
            key={hud.toast.id}
            className="animate-toast rounded-lg border border-white/15 bg-black/75 px-4 py-2 text-center shadow-xl"
          >
            <div className="font-display text-xl font-bold tracking-wide" style={{ color: hud.toast.accent ?? '#fff' }}>
              {hud.toast.title}
            </div>
            {hud.toast.subtitle && (
              <div className="text-xs text-white/80">{hud.toast.subtitle}</div>
            )}
          </div>
        )}
        {!hud.inVehicle && hud.nearbyVehicleName && (
          <button
            type="button"
            onClick={onEnterExit}
            className="pointer-events-auto rounded-lg border border-white/20 bg-black/80 px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff5a28]"
          >
            Press E to enter {hud.nearbyVehicleName}
          </button>
        )}
        {hud.nearbyRepair && (hud.health < 100 || hud.wantedStars > 0) && (
          <button
            type="button"
            onClick={onRepair}
            className="pointer-events-auto flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Wrench className="h-3.5 w-3.5" />
            Repair &amp; Clear Heat
          </button>
        )}
      </div>

      {/* Bottom Row: Minimap Left | Collapsible Dock Center | Speedometer Right */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom Left: Minimap + Health / Nitro */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <Minimap
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            playerHeading={hud.playerHeading}
            entities={hud.entities}
            checkpointX={hud.checkpointX}
            checkpointZ={hud.checkpointZ}
            onClick={onOpenMap}
          />
          <div className="grid grid-cols-2 gap-1.5">
            <div className="h-1.5 overflow-hidden rounded-full bg-black/60">
              <div
                className="h-full bg-emerald-400 transition-all duration-150"
                style={{ width: `${hud.health}%` }}
              />
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-black/60">
              <div
                className="h-full bg-cyan-400 transition-all duration-100"
                style={{ width: `${hud.nitro}%` }}
              />
            </div>
          </div>
        </div>

        {/* Bottom Center: Collapsible Control Dock (desktop) */}
        <div className="hidden flex-col items-center lg:flex">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="pointer-events-auto mb-1 flex items-center gap-1 rounded-t-md bg-black/55 px-3 py-0.5 text-[11px] font-medium text-white/75 hover:text-white"
          >
            {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            <span>{dockOpen ? 'Hide Controls' : 'Controls'}</span>
          </button>

          {dockOpen && (
            <div className="pointer-events-auto relative flex items-center gap-2 rounded-lg border border-white/15 bg-black/70 px-3 py-2 shadow-xl">
              {/* Time of Day */}
              <div className="flex items-center gap-0.5 rounded-md bg-white/5 p-0.5">
                {TIME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSetTime(t.id)}
                    className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium transition-colors ${
                      hud.timeOfDay === t.id
                        ? 'bg-[#ff5a28] text-white'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <span className="h-5 w-px bg-white/15" aria-hidden="true" />

              <button
                type="button"
                onClick={onCycleCamera}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium text-white/85 hover:bg-white/10"
              >
                <Camera className="h-3.5 w-3.5" />
                <span className="capitalize">{hud.cameraMode}</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setGarageOpen((v) => !v)}
                  className="flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium text-white/85 hover:bg-white/10"
                >
                  <Car className="h-3.5 w-3.5" />
                  <span>{hud.inVehicle ? hud.vehicleName : 'Garage'}</span>
                </button>
                {garageOpen && (
                  <div className="absolute bottom-full left-1/2 mb-2 flex -translate-x-1/2 flex-col gap-1 rounded-lg border border-white/15 bg-[#0f172a] p-1.5 shadow-2xl">
                    {GARAGE_OPTIONS.map((g) => (
                      <button
                        key={g.kind}
                        type="button"
                        onClick={() => {
                          onSwitchVehicle(g.kind);
                          setGarageOpen(false);
                        }}
                        className={`whitespace-nowrap rounded-md px-3 py-1.5 text-left text-xs font-medium ${
                          hud.vehicleKind === g.kind
                            ? 'bg-[#ff5a28] text-white'
                            : 'text-white/85 hover:bg-white/10'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onEnterExit}
                className="whitespace-nowrap rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20"
              >
                {hud.inVehicle ? 'Exit (E)' : 'Enter (E)'}
              </button>

              <button
                type="button"
                onClick={onRepair}
                title="Repair vehicle & clear wanted level"
                className="flex h-7 w-7 items-center justify-center rounded-md text-emerald-400 hover:bg-emerald-500/20"
              >
                <Wrench className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Bottom Right: Speedometer */}
        <div className="flex flex-col items-end">
          {hud.inVehicle ? (
            <div className="rounded-lg border border-white/15 bg-black/65 px-4 py-2 text-right">
              <div className="flex items-baseline justify-end gap-2">
                <span className="font-mono-num text-4xl font-bold leading-none text-white sm:text-5xl">
                  {hud.speedKmh}
                </span>
                <div className="flex flex-col items-start text-[10px] font-semibold uppercase tracking-wider text-white/65">
                  <span>km/h</span>
                  <span className="text-[#ff5a28]">G{hud.gear}</span>
                </div>
              </div>
              <div className="mt-1 flex items-center justify-end gap-2 text-[11px] text-white/75">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: hud.vehicleColor }}
                />
                <span>{hud.vehicleName}</span>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-white/15 bg-black/65 px-4 py-2.5 text-right">
              <div className="font-display text-2xl font-bold text-white">On Foot</div>
              <div className="text-[11px] text-white/70">WASD Move · Space Jump</div>
            </div>
          )}

          {/* Compact mobile touch buttons (shown on small screens) */}
          <div className="pointer-events-auto mt-2 flex items-center gap-1.5 lg:hidden">
            <button
              type="button"
              onPointerDown={() => onTouch({ left: true })}
              onPointerUp={() => onTouch({ left: false })}
              onPointerLeave={() => onTouch({ left: false })}
              className="flex h-11 w-11 items-center justify-center rounded-lg bg-black/70 text-sm font-bold text-white"
            >
              L
            </button>
            <button
              type="button"
              onPointerDown={() => onTouch({ right: true })}
              onPointerUp={() => onTouch({ right: false })}
              onPointerLeave={() => onTouch({ right: false })}
              className="flex h-11 w-11 items-center justify-center rounded-lg bg-black/70 text-sm font-bold text-white"
            >
              R
            </button>
            <button
              type="button"
              onPointerDown={() => onTouch({ brake: true })}
              onPointerUp={() => onTouch({ brake: false })}
              onPointerLeave={() => onTouch({ brake: false })}
              className="flex h-11 w-12 items-center justify-center rounded-lg bg-rose-600/85 text-xs font-bold text-white"
            >
              BRK
            </button>
            <button
              type="button"
              onPointerDown={() => onTouch({ throttle: true })}
              onPointerUp={() => onTouch({ throttle: false })}
              onPointerLeave={() => onTouch({ throttle: false })}
              className="flex h-11 w-14 items-center justify-center rounded-lg bg-[#ff5a28] text-xs font-bold text-white"
            >
              GAS
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
