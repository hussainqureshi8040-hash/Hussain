/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { FullMapModal } from './components/FullMapModal';
import { GameHud } from './components/GameHud';
import { TitleScreen } from './components/TitleScreen';
import { ViceHorizonEngine } from './game/engine';
import { GameHudSnapshot, TimeOfDay, TouchInputState, VehicleKind } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ViceHorizonEngine | null>(null);
  const [hud, setHud] = useState<GameHudSnapshot | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    try {
      const engine = new ViceHorizonEngine(el, (snapshot) => {
        setHud(snapshot);
      });
      engineRef.current = engine;
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize 3D WebGL renderer.');
    }

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') {
        setMapOpen((prev) => !prev);
      } else if (e.code === 'Escape') {
        setMapOpen(false);
      } else if (e.code === 'KeyH') {
        setHudHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handlePlay = () => engineRef.current?.startGame();
  const handleSetTime = (t: TimeOfDay) => engineRef.current?.setTimeOfDay(t);
  const handleCycleCamera = () => engineRef.current?.cycleCamera();
  const handleSwitchVehicle = (kind: VehicleKind) => engineRef.current?.switchPlayerVehicle(kind);
  const handleEnterExit = () => engineRef.current?.triggerEnterExit();
  const handleRepair = () => engineRef.current?.repairPlayerVehicle();
  const handleToggleMute = () => engineRef.current?.toggleMute();
  const handleNextRadio = () => engineRef.current?.nextRadioTrack();
  const handleTouch = (partial: Partial<TouchInputState>) => engineRef.current?.setTouchInput(partial);
  const handleFastTravel = (x: number, z: number, heading: number, name: string) =>
    engineRef.current?.fastTravel(x, z, heading, name);
  const handleSetWaypoint = (x: number, z: number, name: string) =>
    engineRef.current?.setCustomWaypoint(x, z, name);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0b1120]">
      {/* Dedicated isolated WebGL canvas host */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1120] p-6 text-center">
          <div className="max-w-md rounded-xl border border-white/15 bg-white/5 p-6">
            <h1 className="font-display text-3xl font-bold text-white">3D Renderer Unavailable</h1>
            <p className="mt-2 text-sm text-slate-300">{webglError}</p>
          </div>
        </div>
      )}

      {hud && !hud.started && (
        <TitleScreen
          timeOfDay={hud.timeOfDay}
          onSelectTime={handleSetTime}
          onPlay={handlePlay}
        />
      )}

      {hud && hud.started && !hudHidden && (
        <GameHud
          hud={hud}
          onOpenMap={() => setMapOpen(true)}
          onCycleCamera={handleCycleCamera}
          onSetTime={handleSetTime}
          onSwitchVehicle={handleSwitchVehicle}
          onEnterExit={handleEnterExit}
          onRepair={handleRepair}
          onToggleMute={handleToggleMute}
          onNextRadio={handleNextRadio}
          onTouch={handleTouch}
        />
      )}

      {hud && hud.started && hudHidden && (
        <button
          type="button"
          onClick={() => setHudHidden(false)}
          className="fixed bottom-4 right-4 z-30 rounded-md border border-white/20 bg-black/60 px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-black/80"
        >
          Show HUD (H)
        </button>
      )}

      {hud && (
        <FullMapModal
          open={mapOpen}
          onClose={() => setMapOpen(false)}
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          checkpointX={hud.checkpointX}
          checkpointZ={hud.checkpointZ}
          stats={hud.stats}
          onFastTravel={handleFastTravel}
          onSetWaypoint={handleSetWaypoint}
        />
      )}
    </main>
  );
}
