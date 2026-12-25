export type GamePhase = 'menu' | 'playing' | 'paused' | 'victory' | 'defeat';

export type DifficultyMode = 'recruit' | 'operator' | 'veteran';

export interface DifficultyConfig {
  id: DifficultyMode;
  labelTh: string;
  labelEn: string;
  targetKills: number;
  timeLimit: number;
  maxEnemies: number;
  enemyDamageScale: number;
  enemyHpScale: number;
  enemySpeedScale: number;
  scoreMultiplier: number;
}

export const DIFFICULTIES: Record<DifficultyMode, DifficultyConfig> = {
  recruit: {
    id: 'recruit',
    labelTh: 'ฝึกซ้อม',
    labelEn: 'Recruit',
    targetKills: 15,
    timeLimit: 120,
    maxEnemies: 4,
    enemyDamageScale: 0.75,
    enemyHpScale: 0.85,
    enemySpeedScale: 0.88,
    scoreMultiplier: 1.0,
  },
  operator: {
    id: 'operator',
    labelTh: 'ยุทธวิธี',
    labelEn: 'Operator',
    targetKills: 25,
    timeLimit: 120,
    maxEnemies: 6,
    enemyDamageScale: 1.0,
    enemyHpScale: 1.0,
    enemySpeedScale: 1.0,
    scoreMultiplier: 1.35,
  },
  veteran: {
    id: 'veteran',
    labelTh: 'จู่โจมหนัก',
    labelEn: 'Veteran',
    targetKills: 35,
    timeLimit: 150,
    maxEnemies: 8,
    enemyDamageScale: 1.35,
    enemyHpScale: 1.25,
    enemySpeedScale: 1.15,
    scoreMultiplier: 1.75,
  },
};

export interface RadarBlip {
  x: number; // normalized -1..1 relative to player facing up
  z: number; // normalized -1..1 relative to player facing up
  kind: 'enemy' | 'heavy' | 'health' | 'ammo';
}

export interface KillFeedItem {
  id: number;
  label: string;
  headshot: boolean;
  points: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  difficulty: DifficultyMode;
  health: number;
  maxHealth: number;
  stamina: number;
  ammo: number;
  magSize: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadProgress: number; // 0..1
  score: number;
  bestScore: number;
  isNewBest: boolean;
  kills: number;
  targetKills: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  combo: number;
  comboTimer: number; // 0..1
  timeRemaining: number;
  timeLimit: number;
  timeElapsed: number;
  pointerLocked: boolean;
  isSprinting: boolean;
  isAiming: boolean;
  crosshairSpread: number; // px offset
  hitMarker: 'none' | 'hit' | 'headshot' | 'kill';
  damageFlash: number; // 0..1
  damageAngle: number; // radians relative to forward (0 = front, PI = back)
  pickupNotice: string | null;
  muted: boolean;
  enemiesAlive: number;
  radarBlips: RadarBlip[];
  killFeed: KillFeedItem[];
  endReason: 'target' | 'timeout' | 'eliminated' | null;
  playerHeading: number; // radians
  playerPos: { x: number; z: number };
}

export interface SavedRecords {
  bestScore: number;
  bestKills: number;
  bestHeadshots: number;
  matchesPlayed: number;
  muted: boolean;
  sensitivity: number;
}

export interface MobileInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (forward positive)
  firing: boolean;
  sprinting: boolean;
}
