import { useEffect, useRef, useState, type TouchEvent } from 'react';
import {
  RotateCw,
  Volume2,
  VolumeX,
  Pause,
  Crosshair,
  Heart,
  Zap,
  ArrowUp,
  RotateCcw,
} from 'lucide-react';
import type { HudSnapshot, MobileInputState } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onReload: () => void;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onLockAim: () => void;
  onMobileInput: (patch: Partial<MobileInputState>) => void;
  onMobileLook: (dx: number, dy: number) => void;
  onMobileJump: () => void;
  onMobileFireOnce: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export function GameHud({
  hud,
  onReload,
  onPause,
  onRestart,
  onToggleMute,
  onLockAim,
  onMobileInput,
  onMobileLook,
  onMobileJump,
  onMobileFireOnce,
}: GameHudProps) {
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyTouchId = useRef<number | null>(null);
  const joyOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const lookTouchId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const check = () => setIsTouchDevice(mq.matches || 'ontouchstart' in window || window.innerWidth < 820);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const lowHealth = hud.health <= 30;
  const lowTime = hud.timeRemaining <= 15;
  const lowAmmo = hud.ammo <= 6;

  // Virtual Joystick handlers
  const handleJoyStart = (e: TouchEvent<HTMLDivElement>) => {
    if (joyTouchId.current !== null) return;
    const t = e.changedTouches[0];
    joyTouchId.current = t.identifier;
    const rect = joyRef.current?.getBoundingClientRect();
    joyOrigin.current = {
      x: rect ? rect.left + rect.width / 2 : t.clientX,
      y: rect ? rect.top + rect.height / 2 : t.clientY,
    };
  };

  const handleJoyMove = (e: TouchEvent<HTMLDivElement>) => {
    if (joyTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId.current) {
        const dx = t.clientX - joyOrigin.current.x;
        const dy = t.clientY - joyOrigin.current.y;
        const maxR = 40;
        const d = Math.hypot(dx, dy);
        const clamped = d > maxR ? maxR / d : 1;
        const kx = dx * clamped;
        const ky = dy * clamped;
        setJoyKnob({ x: kx, y: ky });
        onMobileInput({ moveX: kx / maxR, moveY: -ky / maxR });
      }
    }
  };

  const handleJoyEnd = (e: TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId.current) {
        joyTouchId.current = null;
        setJoyKnob({ x: 0, y: 0 });
        onMobileInput({ moveX: 0, moveY: 0 });
      }
    }
  };

  // Look Touch Pad handlers (right half behind buttons)
  const handleLookStart = (e: TouchEvent<HTMLDivElement>) => {
    if (lookTouchId.current !== null) return;
    const t = e.changedTouches[0];
    lookTouchId.current = t.identifier;
    lookLast.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookMove = (e: TouchEvent<HTMLDivElement>) => {
    if (lookTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId.current) {
        const dx = t.clientX - lookLast.current.x;
        const dy = t.clientY - lookLast.current.y;
        lookLast.current = { x: t.clientX, y: t.clientY };
        onMobileLook(dx, dy);
      }
    }
  };

  const handleLookEnd = (e: TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        lookTouchId.current = null;
      }
    }
  };

  const hitColor =
    hud.hitMarker === 'headshot'
      ? '#facc15'
      : hud.hitMarker === 'kill'
      ? '#f97316'
      : '#ffffff';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Damage Vignette Flash */}
      {hud.damageFlash > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            opacity: hud.damageFlash * 0.65,
            boxShadow: 'inset 0 0 120px 32px rgba(239, 68, 68, 0.85)',
          }}
        />
      )}

      {/* Directional Damage Indicator Ring around Center */}
      {hud.damageFlash > 0.08 && (
        <div
          className="pointer-events-none fixed left-1/2 top-1/2 h-36 w-36 -translate-x-1/2 -translate-y-1/2"
          style={{
            transform: `translate(-50%, -50%) rotate(${hud.damageAngle}rad)`,
            opacity: hud.damageFlash,
          }}
        >
          <div className="mx-auto h-3 w-10 bg-[#ef4444]" />
        </div>
      )}

      {/* Mobile Touch Look Area (right half) */}
      {isTouchDevice && (
        <div
          className="pointer-events-auto fixed bottom-0 right-0 top-16 w-1/2"
          onTouchStart={handleLookStart}
          onTouchMove={handleLookMove}
          onTouchEnd={handleLookEnd}
          onTouchCancel={handleLookEnd}
        />
      )}

      {/* Dynamic Tactical Crosshair */}
      <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="relative h-24 w-24">
          {/* Center dot */}
          <div
            className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ backgroundColor: hud.isAiming ? '#22c55e' : '#f97316' }}
          />
          {/* 4 Reticle ticks */}
          <div
            className="absolute left-1/2 top-1/2 h-3 w-[2px] -translate-x-1/2 bg-[#e6edf0]"
            style={{ transform: `translate(-50%, calc(-100% - ${hud.crosshairSpread}px))` }}
          />
          <div
            className="absolute left-1/2 top-1/2 h-3 w-[2px] -translate-x-1/2 bg-[#e6edf0]"
            style={{ transform: `translate(-50%, ${hud.crosshairSpread}px)` }}
          />
          <div
            className="absolute left-1/2 top-1/2 h-[2px] w-3 -translate-y-1/2 bg-[#e6edf0]"
            style={{ transform: `translate(calc(-100% - ${hud.crosshairSpread}px), -50%)` }}
          />
          <div
            className="absolute left-1/2 top-1/2 h-[2px] w-3 -translate-y-1/2 bg-[#e6edf0]"
            style={{ transform: `translate(${hud.crosshairSpread}px, -50%)` }}
          />

          {/* Hitmarker X */}
          {hud.hitMarker !== 'none' && (
            <div className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2">
              <div
                className="absolute left-1/2 top-1/2 h-[2.5px] w-6 -translate-x-1/2 -translate-y-1/2 rotate-45"
                style={{ backgroundColor: hitColor }}
              />
              <div
                className="absolute left-1/2 top-1/2 h-[2.5px] w-6 -translate-x-1/2 -translate-y-1/2 -rotate-45"
                style={{ backgroundColor: hitColor }}
              />
            </div>
          )}

          {/* Reloading Progress Bar directly beneath reticle */}
          {hud.reloading && (
            <div className="absolute left-1/2 top-[68%] flex -translate-x-1/2 flex-col items-center gap-1">
              <div className="h-1.5 w-20 bg-black/70">
                <div
                  className="h-full bg-[#f97316]"
                  style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                />
              </div>
              <span className="font-mono-hud text-[10px] font-semibold tracking-wider text-[#f97316]">
                กำลังรีโหลด
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Pickup Notice Toast */}
      {hud.pickupNotice && (
        <div className="pointer-events-none fixed left-1/2 top-[60%] -translate-x-1/2 border border-[#22c55e]/60 bg-[#0d1610]/90 px-4 py-1.5 font-display text-sm font-semibold text-[#4ade80]">
          {hud.pickupNotice}
        </div>
      )}

      {/* TOP BAR: Health (Left) | Timer & Kills (Center) | Score & Controls (Right) */}
      <div className="fixed inset-x-0 top-0 flex items-start justify-between gap-3 p-3 sm:p-5">
        {/* Top-Left: Health & Stamina */}
        <div className="w-[180px] border border-white/12 bg-[#0d1216]/88 p-2.5 sm:w-[230px] sm:p-3">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-[#c8d2d8]">
              <Heart
                className="h-3.5 w-3.5"
                style={{ color: lowHealth ? '#ef4444' : '#22c55e' }}
                aria-hidden="true"
              />
              <span>พลังชีวิต</span>
            </span>
            <span
              className="font-mono-hud text-base font-bold"
              style={{ color: lowHealth ? '#ef4444' : '#e6edf0' }}
            >
              {hud.health}
            </span>
          </div>
          <div className="h-2.5 w-full bg-[#1f272c]">
            <div
              className="h-full transition-transform duration-150 origin-left"
              style={{
                width: `${healthPct}%`,
                backgroundColor: lowHealth ? '#ef4444' : hud.health < 60 ? '#f97316' : '#22c55e',
              }}
            />
          </div>
          {/* Stamina slim bar */}
          <div className="mt-2 flex items-center gap-2">
            <Zap className="h-3 w-3 text-[#f97316] shrink-0" aria-hidden="true" />
            <div className="h-1 flex-1 bg-[#1f272c]">
              <div
                className="h-full bg-[#f97316]/90"
                style={{ width: `${hud.stamina}%` }}
              />
            </div>
          </div>
        </div>

        {/* Top-Center: Timer & Elimination Progress */}
        <div className="flex items-center gap-4 border border-white/12 bg-[#0d1216]/88 px-3.5 py-2 sm:gap-6 sm:px-5 sm:py-2.5">
          <div className="flex flex-col items-center">
            <span className="text-[10px] text-[#9aa7af]">เวลาที่เหลือ</span>
            <span
              className="font-mono-hud text-lg font-bold leading-tight sm:text-2xl"
              style={{ color: lowTime ? '#ef4444' : '#ffffff' }}
            >
              {formatClock(hud.timeRemaining)}
            </span>
          </div>
          <div className="h-7 w-px bg-white/15" />
          <div className="flex flex-col items-center">
            <span className="text-[10px] text-[#9aa7af]">กำจัดแล้ว</span>
            <span className="font-mono-hud text-lg font-bold leading-tight text-[#4ade80] sm:text-2xl">
              {hud.kills}
              <span className="text-xs font-medium text-[#8b99a2]">/{hud.targetKills}</span>
            </span>
          </div>
        </div>

        {/* Top-Right: Score + Action Buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-3 border border-white/12 bg-[#0d1216]/88 px-3 py-2 sm:px-4">
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-[#9aa7af]">คะแนน</span>
              <span className="font-mono-hud text-lg font-bold leading-tight text-[#f97316] sm:text-2xl">
                {hud.score.toLocaleString()}
              </span>
            </div>
            {hud.combo > 1 && (
              <div className="border-l border-white/15 pl-2.5 text-center">
                <span className="block font-display text-sm font-bold text-[#4ade80]">x{hud.combo}</span>
                <span className="block text-[9px] text-[#9aa7af]">Combo</span>
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              className="flex h-9 w-9 items-center justify-center border border-white/15 bg-[#0d1216]/88 text-[#cbd5db] hover:border-[#22c55e] hover:text-white cursor-pointer"
              aria-label={hud.muted ? 'เปิดเสียง' : 'ปิดเสียง'}
            >
              {hud.muted ? <VolumeX className="h-4 w-4 text-[#f97316]" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="flex h-9 w-9 items-center justify-center border border-white/15 bg-[#0d1216]/88 text-[#cbd5db] hover:border-[#f97316] hover:text-white cursor-pointer"
              aria-label="เริ่มเล่นใหม่"
              title="เริ่มเล่นใหม่"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onPause}
              className="flex h-9 w-9 items-center justify-center border border-white/15 bg-[#0d1216]/88 text-[#cbd5db] hover:border-white hover:text-white cursor-pointer"
              aria-label="หยุดชั่วคราว"
              title="หยุดชั่วคราว (Esc)"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Kill Feed (Right flank subtle stack) */}
      {hud.killFeed.length > 0 && (
        <div className="pointer-events-none fixed right-3 top-32 hidden flex-col items-end gap-1 sm:right-5 sm:flex">
          {hud.killFeed.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-2 bg-[#0d1216]/82 px-2.5 py-1 text-xs"
            >
              <span className={item.headshot ? 'font-semibold text-[#facc15]' : 'text-[#e6edf0]'}>
                {item.label}
              </span>
              <span className="font-mono-hud font-semibold text-[#4ade80]">+{item.points}</span>
            </div>
          ))}
        </div>
      )}

      {/* Desktop Aim-Lock Hint (only if unlocked & not touch) */}
      {!isTouchDevice && !hud.pointerLocked && (
        <div className="pointer-events-auto fixed left-1/2 top-[72%] -translate-x-1/2">
          <button
            type="button"
            onClick={onLockAim}
            className="inline-flex items-center gap-2 border border-[#f97316]/60 bg-[#0d1216]/90 px-4 py-2 text-xs font-medium text-[#f8fafc] hover:bg-[#192026] cursor-pointer"
          >
            <Crosshair className="h-3.5 w-3.5 text-[#f97316]" />
            <span>คลิกบนสนามเพื่อล็อกเมาส์เล็งยิง</span>
          </button>
        </div>
      )}

      {/* BOTTOM HUD: Radar (Left) | Weapon Ammo & Reload (Right) */}
      <div className="fixed inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3 sm:p-5">
        {/* Bottom-Left: Compact Mini Radar (desktop) */}
        {!isTouchDevice && (
          <div className="flex items-end gap-3">
            <div className="relative h-28 w-28 overflow-hidden border border-white/15 bg-[#0a0f12]/88 sm:h-32 sm:w-32">
              <div className="absolute inset-0 rounded-full border border-[#22c55e]/20 m-3" />
              <div className="absolute inset-0 rounded-full border border-[#22c55e]/12 m-7" />
              <div className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
              <div className="absolute inset-y-0 left-1/2 w-px bg-white/10" />
              {/* Player center triangle */}
              <div
                className="absolute left-1/2 top-1/2 h-0 w-0 -translate-x-1/2 -translate-y-1/2"
                style={{
                  borderLeft: '4px solid transparent',
                  borderRight: '4px solid transparent',
                  borderBottom: '8px solid #22c55e',
                }}
              />
              {/* Blips */}
              {hud.radarBlips.map((b, idx) => {
                const left = 50 + b.x * 44;
                const top = 50 + b.z * 44;
                const color =
                  b.kind === 'heavy'
                    ? '#ef4444'
                    : b.kind === 'enemy'
                    ? '#f97316'
                    : b.kind === 'health'
                    ? '#4ade80'
                    : '#facc15';
                const size = b.kind === 'heavy' ? 8 : b.kind === 'enemy' ? 6 : 5;
                return (
                  <div
                    key={idx}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${left}%`,
                      top: `${top}%`,
                      width: size,
                      height: size,
                      backgroundColor: color,
                      borderRadius: b.kind === 'enemy' || b.kind === 'heavy' ? '9999px' : '1px',
                    }}
                  />
                );
              })}
            </div>
            <div className="hidden flex-col gap-0.5 text-[11px] text-[#9aa7af] md:flex">
              <span>WASD เดิน · Shift วิ่ง</span>
              <span>Space กระโดด · R รีโหลด</span>
              <span>คลิกขวา ซูมเล็ง</span>
            </div>
          </div>
        )}

        {/* Mobile Left Virtual Joystick */}
        {isTouchDevice && (
          <div
            ref={joyRef}
            onTouchStart={handleJoyStart}
            onTouchMove={handleJoyMove}
            onTouchEnd={handleJoyEnd}
            onTouchCancel={handleJoyEnd}
            className="pointer-events-auto relative flex h-28 w-28 items-center justify-center rounded-full border border-white/25 bg-[#0d1216]/65"
          >
            <div
              className="h-12 w-12 rounded-full border-2 border-[#22c55e] bg-[#22c55e]/35"
              style={{
                transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
              }}
            />
          </div>
        )}

        {/* Bottom-Right: Ammo Counter + Reload Button + Mobile Action Buttons */}
        <div className="flex flex-col items-end gap-2.5">
          {/* Mobile Action Buttons */}
          {isTouchDevice && (
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onMobileJump();
                }}
                onClick={onMobileJump}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-[#12181d]/85 text-white active:bg-[#22c55e]"
                aria-label="กระโดด"
              >
                <ArrowUp className="h-5 w-5" />
              </button>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onMobileInput({ sprinting: true });
                }}
                onTouchEnd={() => onMobileInput({ sprinting: false })}
                onTouchCancel={() => onMobileInput({ sprinting: false })}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-[#12181d]/85 text-[#4ade80] active:bg-[#22c55e] active:text-black"
                aria-label="วิ่งเร็ว"
              >
                <Zap className="h-5 w-5" />
              </button>
              <button
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  onMobileInput({ firing: true });
                  onMobileFireOnce();
                }}
                onTouchEnd={() => onMobileInput({ firing: false })}
                onTouchCancel={() => onMobileInput({ firing: false })}
                className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#f97316] bg-[#f97316]/85 text-[#0a0d0f] font-display text-xs font-bold active:bg-[#fb923c]"
                aria-label="ยิงปืน"
              >
                ยิง
              </button>
            </div>
          )}

          {/* Weapon Ammo Panel */}
          <div className="pointer-events-auto flex items-center gap-3 border border-white/12 bg-[#0d1216]/88 px-3.5 py-2.5 sm:px-4">
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-[#9aa7af]">M4-X · กระสุน</span>
              <div className="flex items-baseline gap-1 font-mono-hud">
                <span
                  className="text-2xl font-bold leading-none sm:text-3xl"
                  style={{ color: lowAmmo ? '#f97316' : '#ffffff' }}
                >
                  {hud.ammo}
                </span>
                <span className="text-sm text-[#8b99a2]">/ {hud.reserveAmmo}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onReload}
              disabled={hud.reloading || hud.ammo >= hud.magSize || hud.reserveAmmo <= 0}
              className="tac-corner-sm inline-flex min-h-[42px] items-center gap-1.5 border border-[#f97316]/60 bg-[#25170e] px-3 py-2 text-xs font-semibold text-[#fb923c] transition-colors hover:bg-[#f97316] hover:text-[#0a0d0f] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              <RotateCw className={`h-3.5 w-3.5 ${hud.reloading ? 'animate-spin' : ''}`} />
              <span>รีโหลด</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
