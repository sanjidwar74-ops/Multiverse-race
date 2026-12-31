import { ACTS, LEVELS } from './levels';

export type TrophyTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export type TrophyCategory = 'campaign' | 'flawless' | 'flight' | 'arena';

export type TrophyIconKey =
  | 'trophy'
  | 'shield'
  | 'wind'
  | 'gauge'
  | 'flame'
  | 'crosshair'
  | 'flag'
  | 'crown'
  | 'sparkles'
  | 'waves';

export interface TrophyDefinition {
  id: string;
  title: string;
  description: string;
  category: TrophyCategory;
  tier: TrophyTier;
  icon: TrophyIconKey;
  target: number;
  unit?: string;
}

export interface TrophyStats {
  bestAirTimeSec: number;
  totalAirTimeSec: number;
  bestAltitudeM: number;
  bestSpeedKmh: number;
  totalWins: number;
  zeroDamageWins: number;
  podiumWins: number;
  bestArenaCombo: number;
  totalArenaFlips: number;
  totalHitsScored: number;
  totalDriftSec: number;
  completedLevels: number[];
  zeroDamageLevels: number[];
  actBestTimeSec: Record<number, number>;
  usedHeroes: string[];
}

export interface TrophySaveState {
  version: 1;
  stats: TrophyStats;
  unlocked: Record<string, number>; // trophyId -> epoch ms unlocked
}

export interface ActMasteryRow {
  actId: number;
  short: string;
  name: string;
  range: string;
  clearedCount: number;
  zeroDamageCount: number;
  totalCount: number;
  bestTimeSec: number | null;
}

export interface TrophySnapshot {
  stats: TrophyStats;
  unlocked: Record<string, number>;
  unlockedCount: number;
  totalCount: number;
  acts: ActMasteryRow[];
}

export interface TrophyToastInfo {
  id: string;
  title: string;
  tier: TrophyTier;
}

export interface LastRunSummary {
  levelIndex: number;
  zeroDamage: boolean;
  peakAirTimeSec: number;
  peakAltitudeM: number;
  peakSpeedKmh: number;
  arenaFlips: number;
  arenaComboPeak: number;
  newTrophies: TrophyToastInfo[];
}

const STORAGE_KEY = 'mgp_trophy_room_v1';

const LEVELS_BY_ACT = new Map<number, number[]>();
LEVELS.forEach((lvl, idx) => {
  const existing = LEVELS_BY_ACT.get(lvl.act) ?? [];
  existing.push(idx);
  LEVELS_BY_ACT.set(lvl.act, existing);
});

export function createDefaultStats(): TrophyStats {
  return {
    bestAirTimeSec: 0,
    totalAirTimeSec: 0,
    bestAltitudeM: 0,
    bestSpeedKmh: 0,
    totalWins: 0,
    zeroDamageWins: 0,
    podiumWins: 0,
    bestArenaCombo: 0,
    totalArenaFlips: 0,
    totalHitsScored: 0,
    totalDriftSec: 0,
    completedLevels: [],
    zeroDamageLevels: [],
    actBestTimeSec: {},
    usedHeroes: [],
  };
}

export function createDefaultTrophyState(): TrophySaveState {
  return {
    version: 1,
    stats: createDefaultStats(),
    unlocked: {},
  };
}

function getActLevelIndices(actId: number): number[] {
  return LEVELS_BY_ACT.get(actId) ?? [];
}

function countActCleared(stats: TrophyStats, actId: number): number {
  const indices = getActLevelIndices(actId);
  return indices.filter((idx) => stats.completedLevels.includes(idx)).length;
}

function countActZeroDamage(stats: TrophyStats, actId: number): number {
  const indices = getActLevelIndices(actId);
  return indices.filter((idx) => stats.zeroDamageLevels.includes(idx)).length;
}

function hasZeroDamageFullAct(stats: TrophyStats): number {
  let maxPct = 0;
  for (const act of ACTS) {
    const indices = getActLevelIndices(act.id);
    if (indices.length === 0) continue;
    const done = countActZeroDamage(stats, act.id);
    if (done === indices.length) return 1;
    maxPct = Math.max(maxPct, done / indices.length);
  }
  return maxPct;
}

export const TROPHY_DEFS: TrophyDefinition[] = [
  {
    id: 'first_finish',
    title: 'First Breach',
    description: 'Complete any chapter from Earth-1 toward Earth-2.',
    category: 'campaign',
    tier: 'bronze',
    icon: 'flag',
    target: 1,
  },
  {
    id: 'zero_damage_run',
    title: 'Untouchable',
    description: 'Finish any racing or arena chapter with zero damage taken.',
    category: 'flawless',
    tier: 'silver',
    icon: 'shield',
    target: 1,
  },
  {
    id: 'zero_damage_trio',
    title: 'Surgical Line',
    description: 'Earn zero-damage finishes on 3 different chapters.',
    category: 'flawless',
    tier: 'gold',
    icon: 'shield',
    target: 3,
  },
  {
    id: 'zero_damage_act',
    title: 'Glass Shield',
    description: 'Clear every chapter of any single Act with zero damage.',
    category: 'flawless',
    tier: 'platinum',
    icon: 'crown',
    target: 1,
  },
  {
    id: 'air_time_10',
    title: 'Airborne Rookie',
    description: 'Stay continuously airborne for 10 seconds in flight or jumps.',
    category: 'flight',
    tier: 'bronze',
    icon: 'wind',
    target: 10,
    unit: 's',
  },
  {
    id: 'air_time_30',
    title: 'Cloud Surfer',
    description: 'Hold a single airborne streak for 30 seconds.',
    category: 'flight',
    tier: 'silver',
    icon: 'wind',
    target: 30,
    unit: 's',
  },
  {
    id: 'air_time_total_120',
    title: 'Stratosphere Veteran',
    description: 'Accumulate 120 seconds of total air time across runs.',
    category: 'flight',
    tier: 'gold',
    icon: 'sparkles',
    target: 120,
    unit: 's',
  },
  {
    id: 'max_altitude_55',
    title: 'Apex Ceiling',
    description: 'Climb to 55 meters or higher in flight mode.',
    category: 'flight',
    tier: 'silver',
    icon: 'wind',
    target: 55,
    unit: 'm',
  },
  {
    id: 'speed_240',
    title: 'Mach Chaser',
    description: 'Reach 240 km/h in any chapter.',
    category: 'flight',
    tier: 'silver',
    icon: 'gauge',
    target: 240,
    unit: ' km/h',
  },
  {
    id: 'arena_flip_5',
    title: 'Acrobatic Duelist',
    description: 'Pull off 5 flips inside showdown arenas.',
    category: 'arena',
    tier: 'bronze',
    icon: 'flame',
    target: 5,
  },
  {
    id: 'arena_combo_8',
    title: 'Chain Striker',
    description: 'Reach an 8x hit combo in a face-to-face showdown.',
    category: 'arena',
    tier: 'silver',
    icon: 'flame',
    target: 8,
  },
  {
    id: 'arena_flawless',
    title: 'Apex Brawler',
    description: 'Win an arena showdown chapter with zero HP damage taken.',
    category: 'arena',
    tier: 'gold',
    icon: 'shield',
    target: 1,
  },
  {
    id: 'sharpshooter_25',
    title: 'Deadeye Pilot',
    description: 'Land 25 gunfire or missile hits on rivals.',
    category: 'campaign',
    tier: 'silver',
    icon: 'crosshair',
    target: 25,
  },
  {
    id: 'act_one_clear',
    title: 'Hudson Survivor',
    description: 'Complete all 7 chapters of Act I (Manhattan Flood).',
    category: 'campaign',
    tier: 'bronze',
    icon: 'waves',
    target: 7,
  },
  {
    id: 'act_five_clear',
    title: 'Polar Hydro-Master',
    description: 'Complete all 7 chapters of Act V (Arctic Hydro-Run).',
    category: 'campaign',
    tier: 'gold',
    icon: 'waves',
    target: 7,
  },
  {
    id: 'earth2_champion',
    title: 'Earth-2 Champion',
    description: 'Complete the finale chapter (Level 50).',
    category: 'campaign',
    tier: 'platinum',
    icon: 'crown',
    target: 1,
  },
];

export function getTrophyProgressValue(def: TrophyDefinition, stats: TrophyStats): number {
  switch (def.id) {
    case 'first_finish':
      return Math.min(1, stats.totalWins);
    case 'zero_damage_run':
      return Math.min(1, stats.zeroDamageWins);
    case 'zero_damage_trio':
      return Math.min(3, stats.zeroDamageLevels.length);
    case 'zero_damage_act':
      return hasZeroDamageFullAct(stats);
    case 'air_time_10':
      return Math.min(10, stats.bestAirTimeSec);
    case 'air_time_30':
      return Math.min(30, stats.bestAirTimeSec);
    case 'air_time_total_120':
      return Math.min(120, stats.totalAirTimeSec);
    case 'max_altitude_55':
      return Math.min(55, stats.bestAltitudeM);
    case 'speed_240':
      return Math.min(240, stats.bestSpeedKmh);
    case 'arena_flip_5':
      return Math.min(5, stats.totalArenaFlips);
    case 'arena_combo_8':
      return Math.min(8, stats.bestArenaCombo);
    case 'arena_flawless': {
      const hasFlawlessArena = stats.zeroDamageLevels.some((idx) => LEVELS[idx]?.mode === 'arena');
      return hasFlawlessArena ? 1 : 0;
    }
    case 'sharpshooter_25':
      return Math.min(25, stats.totalHitsScored);
    case 'act_one_clear':
      return countActCleared(stats, 1);
    case 'act_five_clear':
      return countActCleared(stats, 5);
    case 'earth2_champion':
      return stats.completedLevels.includes(LEVELS.length - 1) ? 1 : 0;
    default:
      return 0;
  }
}

export function loadTrophyState(): TrophySaveState {
  try {
    if (typeof window === 'undefined') return createDefaultTrophyState();
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultTrophyState();
    const parsed = JSON.parse(raw) as Partial<TrophySaveState>;
    const defaults = createDefaultStats();
    const s = (parsed.stats ?? {}) as Partial<TrophyStats>;
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
    const numArr = (v: unknown) =>
      Array.isArray(v)
        ? Array.from(new Set(v.filter((item): item is number => typeof item === 'number' && Number.isFinite(item) && item >= 0)))
        : [];
    const strArr = (v: unknown) =>
      Array.isArray(v)
        ? Array.from(new Set(v.filter((item): item is string => typeof item === 'string')))
        : [];
    const actBestTimeSec: Record<number, number> = {};
    if (s.actBestTimeSec && typeof s.actBestTimeSec === 'object') {
      for (const [k, val] of Object.entries(s.actBestTimeSec)) {
        const keyNum = Number(k);
        if (Number.isFinite(keyNum) && typeof val === 'number' && Number.isFinite(val) && val > 0) {
          actBestTimeSec[keyNum] = val;
        }
      }
    }
    const unlocked: Record<string, number> = {};
    if (parsed.unlocked && typeof parsed.unlocked === 'object') {
      for (const [k, val] of Object.entries(parsed.unlocked)) {
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          unlocked[k] = val;
        }
      }
    }
    return {
      version: 1,
      stats: {
        ...defaults,
        bestAirTimeSec: num(s.bestAirTimeSec),
        totalAirTimeSec: num(s.totalAirTimeSec),
        bestAltitudeM: num(s.bestAltitudeM),
        bestSpeedKmh: num(s.bestSpeedKmh),
        totalWins: num(s.totalWins),
        zeroDamageWins: num(s.zeroDamageWins),
        podiumWins: num(s.podiumWins),
        bestArenaCombo: num(s.bestArenaCombo),
        totalArenaFlips: num(s.totalArenaFlips),
        totalHitsScored: num(s.totalHitsScored),
        totalDriftSec: num(s.totalDriftSec),
        completedLevels: numArr(s.completedLevels),
        zeroDamageLevels: numArr(s.zeroDamageLevels),
        actBestTimeSec,
        usedHeroes: strArr(s.usedHeroes),
      },
      unlocked,
    };
  } catch {
    return createDefaultTrophyState();
  }
}

export function saveTrophyState(state: TrophySaveState): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota or privacy-mode errors
  }
}

export function resetTrophyState(): TrophySaveState {
  const fresh = createDefaultTrophyState();
  saveTrophyState(fresh);
  return fresh;
}

export function evaluateTrophies(state: TrophySaveState): TrophyToastInfo[] {
  const newlyUnlocked: TrophyToastInfo[] = [];
  const now = Date.now();
  for (const def of TROPHY_DEFS) {
    if (state.unlocked[def.id]) continue;
    const val = getTrophyProgressValue(def, state.stats);
    if (val >= def.target) {
      state.unlocked[def.id] = now;
      newlyUnlocked.push({
        id: def.id,
        title: def.title,
        tier: def.tier,
      });
    }
  }
  return newlyUnlocked;
}

export function buildActMasteryRows(stats: TrophyStats): ActMasteryRow[] {
  return ACTS.map((act) => {
    const indices = getActLevelIndices(act.id);
    return {
      actId: act.id,
      short: act.short,
      name: act.name,
      range: act.range,
      clearedCount: countActCleared(stats, act.id),
      zeroDamageCount: countActZeroDamage(stats, act.id),
      totalCount: indices.length,
      bestTimeSec: stats.actBestTimeSec[act.id] ?? null,
    };
  });
}

export function buildTrophySnapshot(state: TrophySaveState): TrophySnapshot {
  const unlockedCount = TROPHY_DEFS.filter((def) => Boolean(state.unlocked[def.id])).length;
  return {
    stats: {
      ...state.stats,
      completedLevels: [...state.stats.completedLevels],
      zeroDamageLevels: [...state.stats.zeroDamageLevels],
      actBestTimeSec: { ...state.stats.actBestTimeSec },
      usedHeroes: [...state.stats.usedHeroes],
    },
    unlocked: { ...state.unlocked },
    unlockedCount,
    totalCount: TROPHY_DEFS.length,
    acts: buildActMasteryRows(state.stats),
  };
}
