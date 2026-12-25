import { RotateCcw, Home, Trophy, Play } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface GameOverModalProps {
  hud: HudSnapshot;
  onRestart: () => void;
  onResume: () => void;
  onMenu: () => void;
}

export function GameOverModal({ hud, onRestart, onResume, onMenu }: GameOverModalProps) {
  const isPaused = hud.phase === 'paused';
  const isVictory = hud.phase === 'victory';
  const accuracy = hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;

  let title = 'หยุดเกมชั่วคราว';
  let subtitle = 'พร้อมกลับเข้าสู่สนามรบได้ทุกเมื่อ';
  let accentColor = '#22c55e';

  if (!isPaused) {
    if (isVictory) {
      title = 'ภารกิจสำเร็จ';
      subtitle =
        hud.endReason === 'target'
          ? 'คุณกำจัดศัตรูครบตามเป้าหมายแล้ว'
          : 'คุณเอาชีวิตรอดได้จนหมดเวลา';
      accentColor = '#22c55e';
    } else {
      title = 'จบเกม';
      subtitle = 'พลังชีวิตของคุณหมดลงแล้ว';
      accentColor = '#f97316';
    }
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 13, 15, 0.80)' }}
    >
      <div className="tac-corner w-full max-w-md border border-white/15 bg-[#12181c] p-6 sm:p-8">
        <div className="mb-5 flex flex-col gap-1.5 border-b border-white/10 pb-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span style={{ color: accentColor }} className="font-display font-semibold tracking-wider">
              {isPaused ? 'PAUSED' : isVictory ? 'VICTORY' : 'DEFEAT'}
            </span>
            {!isPaused && hud.isNewBest && (
              <span className="inline-flex items-center gap-1 font-display font-semibold text-[#facc15]">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                สถิติใหม่
              </span>
            )}
          </div>
          <h2 className="font-display text-3xl font-bold text-white">{title}</h2>
          <p className="text-sm text-[#a8b4bc]">{subtitle}</p>
        </div>

        {/* Summary Stats Grid */}
        <div className="mb-6 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
          <div>
            <span className="block text-xs text-[#8f9ca4]">คะแนนรวม</span>
            <span className="font-mono-hud text-2xl font-bold text-[#f97316]">
              {hud.score.toLocaleString()}
            </span>
          </div>
          <div>
            <span className="block text-xs text-[#8f9ca4]">คะแนนสูงสุด</span>
            <span className="font-mono-hud text-2xl font-bold text-white">
              {hud.bestScore.toLocaleString()}
            </span>
          </div>
          <div>
            <span className="block text-xs text-[#8f9ca4]">ศัตรูที่กำจัด</span>
            <span className="font-mono-hud text-xl font-bold text-[#4ade80]">
              {hud.kills} <span className="text-xs font-normal text-[#8f9ca4]">/ {hud.targetKills}</span>
            </span>
          </div>
          <div>
            <span className="block text-xs text-[#8f9ca4]">Headshots</span>
            <span className="font-mono-hud text-xl font-bold text-[#facc15]">{hud.headshots}</span>
          </div>
          <div>
            <span className="block text-xs text-[#8f9ca4]">ความแม่นยำ</span>
            <span className="font-mono-hud text-lg font-semibold text-[#e6edf0]">{accuracy}%</span>
          </div>
          <div>
            <span className="block text-xs text-[#8f9ca4]">เวลาที่ใช้</span>
            <span className="font-mono-hud text-lg font-semibold text-[#e6edf0]">
              {Math.floor(hud.timeElapsed)} วินาที
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2.5">
          {isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="tac-corner-sm inline-flex min-h-[48px] w-full items-center justify-center gap-2 bg-[#22c55e] px-5 py-2.5 font-display text-sm font-bold text-[#0a0d0f] transition-colors hover:bg-[#4ade80] cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>เล่นต่อ</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onRestart}
            className={`tac-corner-sm inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-5 py-2.5 font-display text-sm font-bold transition-colors cursor-pointer ${
              isPaused
                ? 'border border-white/20 bg-[#1a2228] text-white hover:border-[#f97316]'
                : 'bg-[#f97316] text-[#0a0d0f] hover:bg-[#fb923c]'
            }`}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>เริ่มเล่นใหม่</span>
          </button>

          <button
            type="button"
            onClick={onMenu}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border border-white/15 bg-transparent px-5 py-2 text-sm font-medium text-[#cbd5db] transition-colors hover:border-white/40 hover:text-white cursor-pointer"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>กลับเมนูหลัก</span>
          </button>
        </div>
      </div>
    </div>
  );
}
