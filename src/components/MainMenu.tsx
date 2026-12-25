import { useState } from 'react';
import { Play, Volume2, VolumeX, BookOpen, X, Trophy, Crosshair } from 'lucide-react';
import { DIFFICULTIES, type DifficultyMode } from '../game/types';

interface MainMenuProps {
  difficulty: DifficultyMode;
  bestScore: number;
  muted: boolean;
  onSelectDifficulty: (mode: DifficultyMode) => void;
  onStart: () => void;
  onToggleMute: () => void;
}

const MODES: DifficultyMode[] = ['recruit', 'operator', 'veteran'];

export function MainMenu({
  difficulty,
  bestScore,
  muted,
  onSelectDifficulty,
  onStart,
  onToggleMute,
}: MainMenuProps) {
  const [showGuide, setShowGuide] = useState(false);
  const cfg = DIFFICULTIES[difficulty];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8 lg:p-12">
      {/* Top gradient scrim for clean title contrast over live 3D arena */}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(90deg, rgba(10,13,15,0.88) 0%, rgba(10,13,15,0.52) 48%, rgba(10,13,15,0.16) 100%)',
        }}
      />

      {/* Top Bar: Minimal Brand & Mute */}
      <div className="pointer-events-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs tracking-wider text-[#cbd5db]">
          <Crosshair className="h-4 w-4 text-[#f97316]" aria-hidden="true" />
          <span className="font-display font-semibold uppercase whitespace-nowrap">Sector-04 Arena</span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="inline-flex h-10 items-center gap-2 border border-white/15 bg-[#12171b]/90 px-3.5 text-xs font-medium text-[#e6edf0] transition-colors hover:border-[#22c55e] hover:text-[#4ade80] whitespace-nowrap shrink-0 cursor-pointer"
          aria-label={muted ? 'เปิดเสียง' : 'ปิดเสียง'}
        >
          {muted ? <VolumeX className="h-4 w-4 text-[#f97316]" /> : <Volume2 className="h-4 w-4 text-[#22c55e]" />}
          <span>{muted ? 'ปิดเสียง' : 'เปิดเสียง'}</span>
        </button>
      </div>

      {/* Main Left-Aligned Hero Anchor (leaves right side showing the live 3D battlefield!) */}
      <div className="pointer-events-auto my-auto flex max-w-xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-xs text-[#9ca8b0]">
            <span>First-Person Shooter</span>
            <span aria-hidden="true">·</span>
            <span>3D WebGL</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#4ade80]">Single Player</span>
          </div>

          <h1
            className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl"
            style={{ textWrap: 'balance', lineHeight: 1.05 }}
          >
            Tactical Strike:
            <span className="block text-[#f97316]">FPS Arena</span>
          </h1>

          <p className="max-w-md text-sm leading-relaxed text-[#c6d0d6] sm:text-base">
            เข้าสู่สนามรบ 3 มิติ เดิน วิ่ง กระโดด เล็งยิงศัตรูให้ครบตามเป้าหมายก่อนหมดเวลาเพื่อทำคะแนนสูงสุด
          </p>
        </div>

        {/* High Score readout (unboxed clean metadata) */}
        <div className="flex flex-wrap items-center gap-6 border-y border-white/12 py-3 text-sm">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#f97316]" aria-hidden="true" />
            <span className="text-[#9ca8b0]">คะแนนสูงสุด</span>
            <span className="font-mono-hud text-lg font-bold text-white">{bestScore.toLocaleString()}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#aeb9c0]">
            <span>เป้าหมาย {cfg.targetKills} คิล</span>
            <span aria-hidden="true">·</span>
            <span>เวลา {cfg.timeLimit} วินาที</span>
          </div>
        </div>

        {/* Difficulty Mode Selector */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[#9ca8b0]">เลือกระดับความท้าทาย</span>
          <div className="grid grid-cols-3 gap-2">
            {MODES.map((m) => {
              const info = DIFFICULTIES[m];
              const active = m === difficulty;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => onSelectDifficulty(m)}
                  className={`tac-corner-sm flex min-h-[48px] flex-col items-start justify-center border px-3 py-2 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#22c55e] bg-[#16271c] text-white'
                      : 'border-white/12 bg-[#141a1f]/90 text-[#b4c0c7] hover:border-white/30 hover:text-white'
                  }`}
                >
                  <span className="font-display text-sm font-semibold whitespace-nowrap">{info.labelTh}</span>
                  <span className="text-[11px] text-[#94a3ac] whitespace-nowrap">
                    {info.targetKills} คิล · {info.timeLimit}s
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary CTA + How To Play */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onStart}
            className="tac-corner inline-flex min-h-[52px] items-center justify-center gap-2.5 bg-[#f97316] px-8 py-3 font-display text-base font-bold text-[#0a0d0f] transition-colors hover:bg-[#fb923c] active:bg-[#ea580c] whitespace-nowrap cursor-pointer"
          >
            <Play className="h-5 w-5 fill-current" aria-hidden="true" />
            <span>เริ่มเกม</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="tac-corner-sm inline-flex min-h-[52px] items-center justify-center gap-2 border border-white/20 bg-[#141a1f]/90 px-5 py-3 text-sm font-medium text-[#e6edf0] transition-colors hover:border-[#22c55e] hover:text-[#4ade80] whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>{showGuide ? 'ซ่อนวิธีเล่น' : 'วิธีการเล่น'}</span>
          </button>
        </div>

        {/* Toggleable How-to-Play Drawer */}
        {showGuide && (
          <div className="border border-white/15 bg-[#0f1418]/95 p-4 text-sm text-[#cbd5db]">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
              <h2 className="font-display text-sm font-semibold text-white">การควบคุมและเป้าหมาย</h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 text-[#9ca8b0] hover:text-white cursor-pointer"
                aria-label="ปิดหน้าต่างวิธีเล่น"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-1.5">
                <span className="text-[#9ca8b0]">เดิน / เคลื่อนที่</span>
                <span className="font-mono-hud text-xs font-semibold text-white">W A S D</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-1.5">
                <span className="text-[#9ca8b0]">วิ่งเร็ว</span>
                <span className="font-mono-hud text-xs font-semibold text-[#4ade80]">Shift</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-1.5">
                <span className="text-[#9ca8b0]">กระโดด</span>
                <span className="font-mono-hud text-xs font-semibold text-white">Space</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-1.5">
                <span className="text-[#9ca8b0]">เล็งมุมมอง / ยิง</span>
                <span className="font-mono-hud text-xs font-semibold text-[#f97316]">Mouse / คลิกซ้าย</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-1.5">
                <span className="text-[#9ca8b0]">ซูมเล็ง (ADS)</span>
                <span className="font-mono-hud text-xs font-semibold text-white">คลิกขวา</span>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-1.5">
                <span className="text-[#9ca8b0]">เติมกระสุน / หยุดชั่วคราว</span>
                <span className="font-mono-hud text-xs font-semibold text-white">R / Esc</span>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#9ca8b0]">
              ยิงที่หัวศัตรู (Headshot) เพื่อสร้างความเสียหาย 2.2 เท่าและรับโบนัสคะแนน เดินผ่านกล่องเขียวเพื่อเพิ่มพลังชีวิต และกล่องส้มเพื่อเติมกระสุนสำรอง รองรับปุ่มสัมผัสบนมือถือโดยอัตโนมัติ
            </p>
          </div>
        )}
      </div>

      {/* Quiet Bottom Metadata Line */}
      <div className="pointer-events-none flex flex-wrap items-center justify-between gap-3 text-xs text-[#9ca8b0]">
        <span>บันทึกคะแนนสูงสุดอัตโนมัติในเบราว์เซอร์</span>
        <span>รองรับคอมพิวเตอร์และมือถือ</span>
      </div>
    </div>
  );
}
