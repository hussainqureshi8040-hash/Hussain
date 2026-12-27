import { Play } from 'lucide-react';
import { TimeOfDay } from '../game/types';

interface TitleScreenProps {
  timeOfDay: TimeOfDay;
  onSelectTime: (t: TimeOfDay) => void;
  onPlay: () => void;
}

const TIME_OPTIONS: { id: TimeOfDay; label: string }[] = [
  { id: 'sunset', label: 'Sunset' },
  { id: 'day', label: 'Day' },
  { id: 'dawn', label: 'Dawn' },
  { id: 'night', label: 'Night' },
];

export function TitleScreen({ timeOfDay, onSelectTime, onPlay }: TitleScreenProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between bg-gradient-to-t from-black/75 via-black/15 to-black/35 p-6 sm:p-10">
      {/* Top quiet brand header */}
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium tracking-wide text-white/85">
          Ocean Drive · Downtown Vice · Marina Pier
        </div>
        <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-white/15 bg-black/55 p-1">
          {TIME_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectTime(opt.id)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                timeOfDay === opt.id
                  ? 'bg-[#ff5a28] text-white'
                  : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom-left heroic title & single crisp CTA */}
      <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-xl">
          <h1 className="font-display text-6xl font-extrabold leading-[0.9] tracking-tight text-white drop-shadow-2xl sm:text-8xl">
            Vice Horizon
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/85 sm:text-base">
            Open-world coastal drive across Art Deco hotels, glass skyscrapers, golden beach ramps, and the Atlantic marina pier.
          </p>
          <div className="pointer-events-auto mt-6 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onPlay}
              className="flex h-12 items-center gap-2.5 rounded-lg bg-[#ff5a28] px-8 text-sm font-bold tracking-wide text-white shadow-xl transition-transform hover:bg-[#ff6d3d] active:scale-95 focus-visible:outline-2 focus-visible:outline-white"
            >
              <Play className="h-4 w-4 fill-current" />
              Play
            </button>
            <div className="flex items-center gap-3 text-xs text-white/80">
              <span>WASD Drive</span>
              <span aria-hidden="true">·</span>
              <span>Shift Nitro</span>
              <span aria-hidden="true">·</span>
              <span>Space Drift</span>
              <span aria-hidden="true">·</span>
              <span>E Enter/Exit</span>
              <span aria-hidden="true">·</span>
              <span>M Map</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
