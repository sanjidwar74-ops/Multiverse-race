import React, { useMemo, useState } from 'react';
import {
  Crosshair,
  Crown,
  Flag,
  Flame,
  Gauge,
  Lock,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import {
  TROPHY_DEFS,
  getTrophyProgressValue,
  type TrophyCategory,
  type TrophyIconKey,
  type TrophySnapshot,
  type TrophyTier,
} from '../game/trophies';

interface TrophyRoomModalProps {
  snapshot: TrophySnapshot;
  onClose: () => void;
  onReset: () => void;
}

const FILTER_TABS: { id: 'all' | TrophyCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'campaign', label: 'Campaign' },
  { id: 'flawless', label: 'Zero-Damage' },
  { id: 'flight', label: 'Flight & Speed' },
  { id: 'arena', label: 'Arena' },
];

const TIER_STYLE: Record<TrophyTier, { accent: string; iconBg: string; label: string; text: string }> = {
  bronze: {
    accent: '#d97706',
    iconBg: 'bg-amber-900/45 border-amber-600/50 text-amber-300',
    label: 'Bronze',
    text: 'text-amber-300',
  },
  silver: {
    accent: '#cbd5e1',
    iconBg: 'bg-slate-700/55 border-slate-400/50 text-slate-100',
    label: 'Silver',
    text: 'text-slate-200',
  },
  gold: {
    accent: '#f59e0b',
    iconBg: 'bg-amber-500/25 border-amber-400/70 text-amber-200',
    label: 'Gold',
    text: 'text-amber-300',
  },
  platinum: {
    accent: '#38bdf8',
    iconBg: 'bg-sky-500/25 border-sky-400/70 text-sky-200',
    label: 'Platinum',
    text: 'text-sky-300',
  },
};

function renderTrophyIcon(icon: TrophyIconKey, className: string) {
  switch (icon) {
    case 'shield':
      return <Shield className={className} />;
    case 'wind':
      return <Wind className={className} />;
    case 'gauge':
      return <Gauge className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'crosshair':
      return <Crosshair className={className} />;
    case 'flag':
      return <Flag className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'waves':
      return <Waves className={className} />;
    default:
      return <Trophy className={className} />;
  }
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '—';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return mins > 0 ? `${mins}:${rem.toFixed(1).padStart(4, '0')}` : `${rem.toFixed(1)}s`;
}

function formatUnlockDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return 'Unlocked';
  }
}

function formatMetricProgress(val: number, target: number, unit?: string): string {
  if (unit === 's') {
    return `${val.toFixed(val >= 10 ? 0 : 1)}s / ${target}s`;
  }
  if (unit) {
    return `${Math.floor(val)}${unit} / ${target}${unit}`;
  }
  if (target === 1) {
    return val >= 1 ? 'Complete' : `${Math.round(val * 100)}%`;
  }
  return `${Math.floor(val)} / ${target}`;
}

export const TrophyRoomModal: React.FC<TrophyRoomModalProps> = ({ snapshot, onClose, onReset }) => {
  const [filter, setFilter] = useState<'all' | TrophyCategory>('all');
  const [confirmReset, setConfirmReset] = useState(false);

  const visibleTrophies = useMemo(() => {
    const list = filter === 'all' ? TROPHY_DEFS : TROPHY_DEFS.filter((t) => t.category === filter);
    return [...list].sort((a, b) => {
      const aUnlocked = snapshot.unlocked[a.id] ? 1 : 0;
      const bUnlocked = snapshot.unlocked[b.id] ? 1 : 0;
      if (aUnlocked !== bUnlocked) return bUnlocked - aUnlocked;
      return 0;
    });
  }, [filter, snapshot.unlocked]);

  const completionPct = Math.round((snapshot.unlockedCount / Math.max(1, snapshot.totalCount)) * 100);
  const { stats } = snapshot;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060d]/92 p-3 md:p-6 safe-hud"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trophy-room-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-[#090e1a] border border-white/15 text-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 md:px-6 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
              <h2 id="trophy-room-title" className="font-display text-xl md:text-2xl font-bold text-white tracking-tight">
                Trophy Room
              </h2>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
              <span className="font-mono-hud text-amber-300 font-semibold">
                {snapshot.unlockedCount} / {snapshot.totalCount} unlocked
              </span>
              <span aria-hidden="true">·</span>
              <span>{completionPct}% complete</span>
              <span aria-hidden="true">·</span>
              <span>{stats.zeroDamageLevels.length} flawless chapters</span>
              <span aria-hidden="true">·</span>
              <span>{stats.completedLevels.length} / 50 chapters cleared</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Trophy Room"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 border border-white/10 cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 md:px-6 space-y-5">
          {/* Personal Records Summary Strip (unboxed hairline metrics) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-y-3 border-b border-white/10 pb-4">
            <div className="pr-4 md:border-r border-white/10">
              <div className="text-[11px] text-slate-400">Best Air Time</div>
              <div className="font-mono-hud text-xl font-bold text-sky-300 mt-0.5">
                {stats.bestAirTimeSec > 0 ? `${stats.bestAirTimeSec.toFixed(1)}s` : '0.0s'}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {Math.round(stats.totalAirTimeSec)}s cumulative
              </div>
            </div>
            <div className="md:px-4 md:border-r border-white/10">
              <div className="text-[11px] text-slate-400">Peak Altitude &amp; Speed</div>
              <div className="font-mono-hud text-xl font-bold text-white mt-0.5">
                {Math.round(stats.bestAltitudeM)}m
                <span className="text-slate-500 mx-1.5 text-sm">/</span>
                {Math.round(stats.bestSpeedKmh)}
                <span className="text-xs font-normal text-slate-400 ml-1">km/h</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {Math.round(stats.totalDriftSec)}s drifted
              </div>
            </div>
            <div className="pr-4 md:px-4 md:border-r border-white/10">
              <div className="text-[11px] text-slate-400">Zero-Damage Wins</div>
              <div className="font-mono-hud text-xl font-bold text-emerald-300 mt-0.5">
                {stats.zeroDamageWins}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {stats.totalWins} total finishes
              </div>
            </div>
            <div className="md:pl-4">
              <div className="text-[11px] text-slate-400">Best Arena Combo</div>
              <div className="font-mono-hud text-xl font-bold text-amber-300 mt-0.5">
                {stats.bestArenaCombo}x
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {stats.totalArenaFlips} flips · {stats.totalHitsScored} hits
              </div>
            </div>
          </div>

          {/* Act-by-Act Mastery Rail */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-slate-200 tracking-wide">
                Act Mastery (Acts I–VIII)
              </h3>
              <span className="text-[11px] text-slate-500">Cleared · Zero-Damage · Best Time</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {snapshot.acts.map((act) => {
                const isComplete = act.totalCount > 0 && act.clearedCount >= act.totalCount;
                const isFlawless = act.totalCount > 0 && act.zeroDamageCount >= act.totalCount;
                return (
                  <div
                    key={act.actId}
                    className={`px-2.5 py-2 border-t-2 ${
                      isFlawless
                        ? 'bg-sky-950/35 border-t-sky-400'
                        : isComplete
                          ? 'bg-amber-950/30 border-t-amber-400'
                          : 'bg-white/[0.03] border-t-white/15'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-white truncate">{act.short}</div>
                    <div className="text-[10px] text-slate-400 truncate" title={act.name}>
                      {act.name}
                    </div>
                    <div className="mt-1.5 font-mono-hud text-[11px] text-slate-200 flex items-center justify-between">
                      <span>
                        {act.clearedCount}/{act.totalCount}
                      </span>
                      <span className={act.zeroDamageCount > 0 ? 'text-emerald-300' : 'text-slate-600'}>
                        {act.zeroDamageCount}◈
                      </span>
                    </div>
                    <div className="text-[10px] font-mono-hud text-slate-500 mt-0.5">
                      {formatDuration(act.bestTimeSec ?? 0)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-white/[0.04] border border-white/10">
              {FILTER_TABS.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-3 py-1.5 min-h-[36px] text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="w-full sm:w-44 h-1.5 bg-white/10 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>

          {/* Trophy Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-2">
            {visibleTrophies.map((def) => {
              const unlockedAt = snapshot.unlocked[def.id];
              const isUnlocked = Boolean(unlockedAt);
              const tier = TIER_STYLE[def.tier];
              const rawVal = getTrophyProgressValue(def, stats);
              const pct = Math.min(100, Math.round((rawVal / Math.max(0.001, def.target)) * 100));

              return (
                <div
                  key={def.id}
                  className={`flex flex-col justify-between p-4 border-t-2 border-b border-x ${
                    isUnlocked
                      ? 'bg-[#0e1526] border-white/15'
                      : 'bg-white/[0.02] border-white/[0.07]'
                  }`}
                  style={{ borderTopColor: isUnlocked ? tier.accent : 'rgba(255,255,255,0.12)' }}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`w-10 h-10 flex items-center justify-center border shrink-0 ${
                          isUnlocked ? tier.iconBg : 'bg-white/[0.04] border-white/10 text-slate-500'
                        }`}
                      >
                        {isUnlocked ? renderTrophyIcon(def.icon, 'w-5 h-5') : <Lock className="w-4 h-4" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <span className={isUnlocked ? tier.text : 'text-slate-500'}>{tier.label}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{def.category === 'flight' ? 'Flight' : def.category === 'flawless' ? 'Flawless' : def.category}</span>
                        </div>
                        <h4
                          className={`font-display text-sm font-bold leading-snug mt-0.5 ${
                            isUnlocked ? 'text-white' : 'text-slate-300'
                          }`}
                        >
                          {def.title}
                        </h4>
                      </div>
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-400">{def.description}</p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-white/[0.07]">
                    {isUnlocked ? (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-emerald-300 font-semibold">Unlocked</span>
                        <span className="text-slate-400">{formatUnlockDate(unlockedAt)}</span>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>Progress</span>
                          <span className="font-mono-hud text-slate-300">
                            {formatMetricProgress(rawVal, def.target, def.unit)}
                          </span>
                        </div>
                        <div className="w-full h-1 bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-slate-400 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-6 border-t border-white/10 bg-[#070b14] shrink-0">
          <span className="text-[11px] text-slate-400">
            Progress is saved locally on this device.
          </span>

          <div className="flex items-center gap-2">
            {confirmReset ? (
              <>
                <span className="text-xs text-rose-300">Clear all trophies and records?</span>
                <button
                  type="button"
                  onClick={() => {
                    onReset();
                    setConfirmReset(false);
                  }}
                  className="px-3 py-1.5 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 border border-white/10 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Records
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
