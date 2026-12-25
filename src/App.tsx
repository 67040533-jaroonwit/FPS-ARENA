/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameOverModal } from './components/GameOverModal';
import { MainMenu } from './components/MainMenu';
import { FpsGameEngine } from './game/engine';
import { loadRecords } from './game/storage';
import { DIFFICULTIES, type DifficultyMode, type HudSnapshot, type MobileInputState } from './game/types';

function createInitialSnapshot(): HudSnapshot {
  const rec = loadRecords();
  const diff: DifficultyMode = 'operator';
  const cfg = DIFFICULTIES[diff];
  return {
    phase: 'menu',
    difficulty: diff,
    health: 100,
    maxHealth: 100,
    stamina: 100,
    ammo: 30,
    magSize: 30,
    reserveAmmo: 150,
    reloading: false,
    reloadProgress: 0,
    score: 0,
    bestScore: rec.bestScore,
    isNewBest: false,
    kills: 0,
    targetKills: cfg.targetKills,
    headshots: 0,
    shotsFired: 0,
    shotsHit: 0,
    combo: 0,
    comboTimer: 0,
    timeRemaining: cfg.timeLimit,
    timeLimit: cfg.timeLimit,
    timeElapsed: 0,
    pointerLocked: false,
    isSprinting: false,
    isAiming: false,
    crosshairSpread: 9,
    hitMarker: 'none',
    damageFlash: 0,
    damageAngle: 0,
    pickupNotice: null,
    muted: rec.muted,
    enemiesAlive: 0,
    radarBlips: [],
    killFeed: [],
    endReason: null,
    playerHeading: 0,
    playerPos: { x: 0, z: 22 },
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FpsGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialSnapshot());

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new FpsGameEngine(mount, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectDifficulty = useCallback((mode: DifficultyMode) => {
    engineRef.current?.setDifficulty(mode);
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.startGame();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleMenu = useCallback(() => {
    engineRef.current?.returnToMenu();
  }, []);

  const handleReload = useCallback(() => {
    engineRef.current?.triggerReload();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleLockAim = useCallback(() => {
    engineRef.current?.requestPointerLockSafe();
  }, []);

  const handleMobileInput = useCallback((patch: Partial<MobileInputState>) => {
    engineRef.current?.setMobileInput(patch);
  }, []);

  const handleMobileLook = useCallback((dx: number, dy: number) => {
    engineRef.current?.addLookDelta(dx, dy);
  }, []);

  const handleMobileJump = useCallback(() => {
    engineRef.current?.triggerJump();
  }, []);

  const handleMobileFireOnce = useCallback(() => {
    engineRef.current?.triggerFireOnce();
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0a0d0f]">
      {/* Isolated WebGL canvas mount — React never re-renders or tears down this element */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {hud.phase === 'menu' && (
        <MainMenu
          difficulty={hud.difficulty}
          bestScore={hud.bestScore}
          muted={hud.muted}
          onSelectDifficulty={handleSelectDifficulty}
          onStart={handleStart}
          onToggleMute={handleToggleMute}
        />
      )}

      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          onReload={handleReload}
          onPause={handlePause}
          onRestart={handleRestart}
          onToggleMute={handleToggleMute}
          onLockAim={handleLockAim}
          onMobileInput={handleMobileInput}
          onMobileLook={handleMobileLook}
          onMobileJump={handleMobileJump}
          onMobileFireOnce={handleMobileFireOnce}
        />
      )}

      {(hud.phase === 'paused' || hud.phase === 'victory' || hud.phase === 'defeat') && (
        <GameOverModal
          hud={hud}
          onRestart={handleRestart}
          onResume={handleResume}
          onMenu={handleMenu}
        />
      )}
    </div>
  );
}
