import type { SavedRecords } from './types';

const STORAGE_KEY = 'tactical_strike_fps_arena_v1';

const DEFAULT_RECORDS: SavedRecords = {
  bestScore: 0,
  bestKills: 0,
  bestHeadshots: 0,
  matchesPlayed: 0,
  muted: false,
  sensitivity: 1.0,
};

export function loadRecords(): SavedRecords {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RECORDS };
    const parsed = JSON.parse(raw) as Partial<SavedRecords>;
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      bestKills: typeof parsed.bestKills === 'number' && Number.isFinite(parsed.bestKills) ? Math.max(0, Math.floor(parsed.bestKills)) : 0,
      bestHeadshots: typeof parsed.bestHeadshots === 'number' && Number.isFinite(parsed.bestHeadshots) ? Math.max(0, Math.floor(parsed.bestHeadshots)) : 0,
      matchesPlayed: typeof parsed.matchesPlayed === 'number' && Number.isFinite(parsed.matchesPlayed) ? Math.max(0, Math.floor(parsed.matchesPlayed)) : 0,
      muted: Boolean(parsed.muted),
      sensitivity: typeof parsed.sensitivity === 'number' && parsed.sensitivity >= 0.4 && parsed.sensitivity <= 2.4 ? parsed.sensitivity : 1.0,
    };
  } catch {
    return { ...DEFAULT_RECORDS };
  }
}

export function saveRecords(records: SavedRecords): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota or sandbox errors
  }
}
