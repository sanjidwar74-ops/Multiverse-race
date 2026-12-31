import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Crosshair,
  Film,
  Flag,
  Flame,
  GraduationCap,
  Lock,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  Waves,
  Zap,
} from 'lucide-react';
import { GameDownloadButton } from './components/GameDownloadButton';
import { LoadingScreen } from './components/LoadingScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TouchControls, type SteeringControlMode, type TouchKey } from './components/TouchControls';
import { TrophyRoomModal } from './components/TrophyRoomModal';
import { MultiverseRaceEngine } from './game/engine';
import { ACTS, HERO_ROSTER, LEVELS, RACER_MAP, VICTORY_GALLERY } from './game/roster';
import { loadTrophyState, buildTrophySnapshot, type TrophySnapshot } from './game/trophies';
import type { CameraMode, CharacterId, GraphicsQuality, HudSnapshot, MinimapPoint, TimeOfDayPreset } from './game/types';

const TIME_OF_DAY_LABEL: Record<TimeOfDayPreset, string> = {
  dawn: 'Dawn',
  golden_hour: 'Golden Hour',
  midday: 'Midday',
  dusk: 'Dusk',
  night_neon: 'Night Neon',
  storm: 'Storm',
  arctic_aurora: 'Arctic Aurora',
  eclipse: 'Eclipse',
  deep_space: 'Deep Space',
};

const CAMERA_LABELS: { id: CameraMode; label: string }[] = [
  { id: 'chase', label: 'Chase' },
  { id: 'hero', label: 'Driver' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'hood', label: 'Hood' },
  { id: 'aerial', label: 'Aerial' },
];

function formatCountdown(hoursRemaining: number): string {
  const clamped = Math.max(0, hoursRemaining);
  const totalSeconds = Math.floor(clamped * 3600);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatRaceTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
}

function buildMinimapPath(points: MinimapPoint[]) {
  if (!points.length) return { path: '', toSvg: () => ({ sx: 64, sy: 64 }) };
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const pad = 12;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const size = 128 - pad * 2;
  const scale = size / Math.max(spanX, spanZ);
  const offX = pad + (size - spanX * scale) / 2;
  const offY = pad + (size - spanZ * scale) / 2;
  const toSvg = (x: number, z: number) => ({ sx: offX + (x - minX) * scale, sy: offY + (z - minZ) * scale });
  const parts = points.map((p, i) => {
    const { sx, sy } = toSvg(p.x, p.z);
    return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
  });
  return { path: `${parts.join(' ')} Z`, toSvg };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MultiverseRaceEngine | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [selectedLevelIdx, setSelectedLevelIdx] = useState(0);
  const [selectedAct, setSelectedAct] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [victorySlide, setVictorySlide] = useState(0);
  const [trophyOpen, setTrophyOpen] = useState(false);
  const [trophySnapshot, setTrophySnapshot] = useState<TrophySnapshot>(() =>
    buildTrophySnapshot(loadTrophyState()),
  );
  const [controlMode, setControlMode] = useState<SteeringControlMode>(() => {
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem('mgp_control_mode') : null;
      if (saved === 'tilt' || saved === 'wheel' || saved === 'arrows') return saved;
    } catch {
      // ignore storage errors
    }
    return 'arrows';
  });
  const handleControlModeChange = useCallback((next: SteeringControlMode) => {
    setControlMode(next);
    try {
      window.localStorage.setItem('mgp_control_mode', next);
    } catch {
      // ignore storage errors
    }
  }, []);
  const handleTouchKey = useCallback((key: TouchKey, pressed: boolean) => {
    engineRef.current?.setTouchControl(key, pressed);
  }, []);
  const handleTouchSteer = useCallback((value: number) => {
    engineRef.current?.setTouchSteer(value);
  }, []);
  const [showFirstTimerBanner, setShowFirstTimerBanner] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('mgp_training_done') !== '1';
    } catch {
      return false;
    }
  });

  const shareUrl = useMemo(() => (typeof window === 'undefined' ? '' : window.location.href), []);

  const handleDismissTrainingPrompt = () => {
    setShowFirstTimerBanner(false);
    try {
      window.localStorage.setItem('mgp_training_done', '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleStartTraining = () => {
    setShowFirstTimerBanner(false);
    engineRef.current?.startTraining();
  };

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new MultiverseRaceEngine(mountRef.current, (snapshot) => setHud(snapshot));
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const openTrophyRoom = useCallback(() => {
    const snap = engineRef.current?.getTrophySnapshot() ?? buildTrophySnapshot(loadTrophyState());
    setTrophySnapshot(snap);
    setTrophyOpen(true);
  }, []);

  const handleResetTrophies = useCallback(() => {
    if (engineRef.current) {
      setTrophySnapshot(engineRef.current.resetTrophies());
    }
  }, []);

  useEffect(() => {
    if (!trophyOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTrophyOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [trophyOpen]);

  const isGrandFinaleVictory = Boolean(hud?.phase === 'finished' && hud.levelIndex === LEVELS.length - 1);

  useEffect(() => {
    if (!isGrandFinaleVictory) {
      setVictorySlide(0);
      return;
    }
    const timer = window.setInterval(() => {
      setVictorySlide((prev) => (prev + 1) % VICTORY_GALLERY.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isGrandFinaleVictory]);

  const minimap = useMemo(() => buildMinimapPath(hud?.minimapTrack ?? []), [hud?.minimapTrack]);
  const selectedHero = hud ? RACER_MAP[hud.playerId] : HERO_ROSTER[0];
  const selectedLevel = LEVELS[selectedLevelIdx] ?? LEVELS[0];
  const highestUnlocked = hud?.highestUnlockedLevel ?? 0;
  const isSelectedLocked = selectedLevelIdx > highestUnlocked;
  const actLevels = useMemo(
    () => LEVELS.map((lvl, idx) => ({ lvl, idx })).filter(({ lvl }) => lvl.act === selectedAct),
    [selectedAct],
  );
  const handleSelectAct = (actId: number) => {
    setSelectedAct(actId);
    const firstInAct = LEVELS.findIndex((l) => l.act === actId);
    if (firstInAct >= 0 && firstInAct <= highestUnlocked && selectedLevel.act !== actId) {
      setSelectedLevelIdx(firstInAct);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(false);
    }
  };

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#07090f] text-slate-100">
      {/* Isolated full-screen WebGL canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full z-0 touch-none" />

      {/* Cinematic real-time 3D loading screen */}
      <LoadingScreen />

      {/* Offline indicator badge */}
      <OfflineIndicator />

      {/* Live Trophy Unlocked notification toast */}
      {hud?.trophyToast && (
        <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 bg-[#090e1a] border border-amber-400/70 px-4 py-2.5 shadow-xl">
          <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-semibold text-amber-300 tracking-wide">
              Trophy Unlocked
            </div>
            <div className="font-display text-sm font-bold text-white whitespace-nowrap">
              {hud.trophyToast.title}
            </div>
          </div>
        </div>
      )}

      {/* Damage screen border flash */}
      {hud && hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-10 border-[10px] border-red-500/80"
          style={{ opacity: Math.min(0.88, hud.damageFlash) }}
        />
      )}

      {/* Crosshair during active racing, training & arena combat */}
      {(hud?.phase === 'racing' || hud?.phase === 'training' || hud?.phase === 'arena') && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <Crosshair
            className="w-6 h-6 opacity-55"
            style={{ color: hud.hitMarkerTimer > 0 ? '#facc15' : '#e2e8f0' }}
          />
        </div>
      )}

      {/* =========================================================
          CINEMATIC STORY DIALOGUE SCENE (2-CHARACTER CONVERSATION)
         ========================================================= */}
      {hud?.phase === 'story' && hud.story && (
        <div
          className="absolute inset-0 z-30 flex flex-col justify-between bg-[#05070c]"
          onClick={() => engineRef.current?.advanceStoryLine()}
        >
          {/* Full-bleed photorealistic movie still for every level & line (zero 3D talking rigs) */}
          <div className="absolute inset-0 z-0 overflow-hidden bg-[#05070c]">
            {hud.story.storyImage && (
              <img
                key={`${hud.story.levelIndex}-${hud.story.lineIndex}-${hud.story.storyImage}`}
                src={hud.story.storyImage}
                alt={`${hud.story.scriptTitle} — ${hud.story.speakerName} speaking`}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.style.visibility = 'hidden';
                }}
                className={`w-full h-full object-cover object-center ${
                  hud.story.shot === 'speaker_a' || hud.story.shot === 'closeup_a'
                    ? 'cinema-shot-a'
                    : hud.story.shot === 'speaker_b' || hud.story.shot === 'closeup_b'
                      ? 'cinema-shot-b'
                      : 'cinema-shot-two'
                }`}
              />
            )}
            {/* Subtle speaker spotlight & film grade tint */}
            <div
              className="pointer-events-none absolute inset-0 transition-opacity duration-500 cinema-haze"
              style={{
                background:
                  hud.story.speakerId === hud.story.actorAId
                    ? 'radial-gradient(ellipse 60% 70% at 32% 45%, rgba(255,205,130,0.16), transparent 65%)'
                    : 'radial-gradient(ellipse 60% 70% at 68% 45%, rgba(120,200,255,0.16), transparent 65%)',
              }}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#05070c]/96 via-[#05070c]/15 to-[#05070c]/75" />
          </div>

          {/* Film LUT grade & atmospheric rain overlay matched per timeOfDay */}
          <div
            className={`pointer-events-none absolute inset-0 z-[1] ${
              hud.timeOfDay === 'storm' || hud.timeOfDay === 'night_neon'
                ? 'cinema-lut-storm'
                : hud.timeOfDay === 'arctic_aurora'
                  ? 'cinema-lut-ice'
                  : hud.timeOfDay === 'deep_space' || hud.timeOfDay === 'eclipse'
                    ? 'cinema-lut-space'
                    : 'cinema-lut-warm'
            }`}
          />
          {hud.timeOfDay === 'storm' && (
            <div className="pointer-events-none absolute inset-0 z-[1] cinema-rain opacity-45" />
          )}

          {/* Top Cinema Letterbox Bar */}
          <div
            className="relative z-10 h-14 md:h-16 bg-[#04060c]/92 border-b border-white/12 px-5 md:px-8 flex items-center justify-between gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Film className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="font-display text-xs md:text-sm font-bold text-white truncate">
                  {hud.story.levelTitle} · {hud.story.scriptTitle}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {hud.levelHourRange}
                  <span className="mx-1.5">·</span>
                  {hud.levelWeather}
                  <span className="mx-1.5">·</span>
                  {RACER_MAP[hud.story.actorAId].name} &amp; {RACER_MAP[hud.story.actorBId].name}
                  <span className="mx-1.5">·</span>
                  Frame {hud.story.lineIndex + 1} / {hud.story.totalLines}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:flex items-center gap-1.5 mr-2">
                {Array.from({ length: hud.story.totalLines }).map((_, i) => (
                  <button
                    key={i}
                    onClick={() => engineRef.current?.goToStoryLine(i)}
                    aria-label={`Jump to frame ${i + 1}`}
                    className={`h-1.5 transition-all cursor-pointer ${
                      i === hud.story?.lineIndex ? 'w-6 bg-amber-400' : 'w-2.5 bg-white/30 hover:bg-white/55'
                    }`}
                  />
                ))}
              </div>
              <button
                onClick={() => engineRef.current?.skipStory()}
                className="px-3 py-1.5 text-[11px] font-semibold bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 cursor-pointer whitespace-nowrap"
              >
                Skip to Action
              </button>
            </div>
          </div>

          {/* Bottom Cinema Dialogue Subtitle Bar */}
          <div
            className="relative z-10 bg-[#04060c]/94 border-t border-white/12 px-5 md:px-10 py-4 md:py-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-display font-bold tracking-wide text-sm md:text-base" style={{ color: hud.story.speakerColor }}>
                    {hud.story.speakerName}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-300 font-medium">{hud.story.speakerTitle}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400 capitalize">{hud.story.emotion}</span>
                </div>
                <p className="mt-2 text-sm md:text-base leading-relaxed text-white max-w-3xl">
                  “{hud.story.text}”
                </p>
                <div className="mt-2 text-[11px] text-slate-400">
                  Tap anywhere for next frame
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => engineRef.current?.previousStoryLine()}
                  disabled={hud.story.lineIndex === 0}
                  className="px-3 py-2.5 text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/15 text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  aria-label="Previous line"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => engineRef.current?.advanceStoryLine()}
                  className="font-display px-6 py-2.5 text-sm font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
                >
                  {hud.story.lineIndex < hud.story.totalLines - 1 ? 'Next Frame' : 'Start Mission'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          CINEMATIC TRANSFORMATION CUTSCENE (FLY / WATER)
         ========================================================= */}
      {hud?.phase === 'transforming' && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between">
          <div className="h-16 bg-[#04060c]/95 border-b border-white/10 flex items-center justify-between px-8">
            <span className="font-display text-sm font-bold tracking-wider text-sky-400">
              {hud.transformTarget === 'fly'
                ? 'Aventador SVJ Roadster — Aero Jet-Wing Conversion'
                : 'Aventador SVJ Roadster — Hydro-Pontoon Water Conversion'}
            </span>
            <span className="font-mono-hud text-xs text-slate-300">
              {Math.round(hud.transformProgress * 100)}%
            </span>
          </div>
          <div className="bg-[#04060c]/95 border-t border-white/10 px-8 py-4 flex flex-col items-center gap-2">
            <div className="w-full max-w-xl h-1.5 bg-white/10">
              <div
                className="h-full bg-sky-400 transition-all duration-75"
                style={{ width: `${Math.min(100, hud.transformProgress * 100)}%` }}
              />
            </div>
            <div className="text-xs text-slate-300 text-center">{hud.levelObjective}</div>
          </div>
        </div>
      )}

      {/* =========================================================
          TITLE SCREEN & 6-LEVEL STORY CAMPAIGN SELECTOR
         ========================================================= */}
      {hud?.phase === 'title' && (
        <div className="pointer-events-auto absolute inset-0 z-20 flex flex-col justify-between gap-4 overflow-y-auto safe-hud p-4 md:p-8">
          <div className="flex flex-col lg:flex-row items-start justify-between gap-4 md:gap-5">
            {/* Hero Briefing & Start Actions */}
            <div className="pointer-events-auto max-w-xl bg-[#070b14]/86 border border-white/12 p-6">
              <div className="text-xs font-medium tracking-wider text-amber-400">
                Earth-1 to Earth-2 · Aventador SVJ Roadster Edition
              </div>
              <h1 className="font-display mt-1.5 text-4xl md:text-5xl font-bold tracking-tight text-white leading-none">
                Multiverse GP
              </h1>
              <p className="mt-2.5 text-xs md:text-sm leading-relaxed text-slate-300">
                <span className="text-white font-semibold">{selectedLevel.scriptTitle}:</span>{' '}
                {selectedLevel.scriptQuote}
              </p>
              <div className="mt-2 text-[11px] text-slate-400 leading-snug">
                <span className="font-mono-hud text-amber-300">{selectedLevel.hourRange}</span>
                <span className="mx-1.5">·</span>
                <span className="capitalize text-slate-200">{selectedLevel.mode.replace('_', ' ')}</span>
                <span className="mx-1.5">·</span>
                <span>{selectedLevel.weather}</span>
                <span className="mx-1.5">·</span>
                <span>{selectedLevel.landmark}</span>
                <span className="mx-1.5">·</span>
                <span className="text-rose-300">{selectedLevel.hazard}</span>
                <span className="mx-1.5">·</span>
                <span className="font-mono-hud text-sky-300">Diff {selectedLevel.difficulty}/10</span>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => engineRef.current?.startLevel(selectedLevelIdx)}
                  disabled={isSelectedLocked}
                  className="font-display px-6 py-2.5 text-sm font-bold tracking-wide bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  {isSelectedLocked && <Lock className="w-3.5 h-3.5" />}
                  {isSelectedLocked ? `Locked ${selectedLevel.code}` : `Play ${selectedLevel.code}`}
                </button>
                <button
                  onClick={handleStartTraining}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold bg-sky-500/20 hover:bg-sky-500/32 border border-sky-400/50 text-sky-200 cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-sky-300" />
                  Training
                </button>
                <button
                  onClick={() => engineRef.current?.openStory(selectedLevelIdx)}
                  disabled={isSelectedLocked}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Film className="w-3.5 h-3.5 text-amber-400" />
                  Story Scene
                </button>
                <button
                  onClick={openTrophyRoom}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold bg-amber-500/18 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 cursor-pointer whitespace-nowrap"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-300" />
                  <span>Trophies</span>
                  <span className="font-mono-hud text-amber-100/90">
                    {hud.trophyUnlockedCount}/{hud.trophyTotalCount}
                  </span>
                </button>
                <button
                  onClick={() => engineRef.current?.toggleRealtimeClock()}
                  className="px-3 py-2 text-xs font-semibold bg-white/8 hover:bg-white/16 border border-white/15 text-slate-200 cursor-pointer"
                >
                  Clock: {hud.realtimeClockMode ? '1 Hr Real-Time' : 'Story Scale'}
                </button>
                <div className="flex items-center border border-white/15 bg-white/6">
                  <span className="flex items-center gap-1 px-2 text-[10px] text-amber-300 font-semibold border-r border-white/10">
                    <Sparkles className="w-3 h-3" />
                  </span>
                  {([
                    { id: 'smooth', label: 'Smooth' },
                    { id: 'balanced', label: 'Balanced' },
                    { id: 'ultra', label: '4K' },
                  ] as { id: GraphicsQuality; label: string }[]).map((g) => (
                    <button
                      key={g.id}
                      onClick={() => engineRef.current?.setGraphicsQuality(g.id)}
                      className={`px-2 py-2 text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        hud.graphicsQuality === g.id
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center border border-white/15 bg-white/6">
                  {([
                    { id: 'tilt', label: 'Tilt' },
                    { id: 'wheel', label: 'Wheel' },
                    { id: 'arrows', label: 'Arrows' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => handleControlModeChange(opt.id)}
                      className={`px-2.5 py-2 text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        controlMode === opt.id
                          ? 'bg-amber-500 text-slate-950 font-bold'
                          : 'text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <GameDownloadButton />
                <button
                  onClick={handleCopyLink}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white/8 hover:bg-white/16 border border-white/15 text-slate-200 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedLink ? 'Copied' : 'Link'}
                </button>
                <button
                  onClick={() => engineRef.current?.toggleMute()}
                  className="px-3 py-2 bg-white/8 hover:bg-white/16 border border-white/15 text-slate-200 cursor-pointer"
                  aria-label="Toggle Sound"
                >
                  {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <input
                  ref={glbInputRef}
                  type="file"
                  accept=".glb,.gltf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) engineRef.current?.loadCustomCarFile(file);
                    e.currentTarget.value = '';
                  }}
                />
                <button
                  onClick={() => glbInputRef.current?.click()}
                  disabled={hud.customCarLoading}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-500/18 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-300" />
                  {hud.customCarLoading ? 'Loading…' : hud.customCarName ? 'Swap Car' : 'Custom Car'}
                </button>
              </div>

              {(hud.customCarName || hud.customCarError) && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  {hud.customCarError ? (
                    <span className="text-rose-300">{hud.customCarError}</span>
                  ) : (
                    <span className="text-emerald-300 truncate">
                      Active 3D Model: <span className="text-white font-semibold">{hud.customCarName}</span>
                    </span>
                  )}
                  {hud.customCarName && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => engineRef.current?.flipCustomCar()}
                        className="px-2 py-1 bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 cursor-pointer"
                      >
                        Flip 180°
                      </button>
                      <button
                        onClick={() => engineRef.current?.resetCustomCar()}
                        className="px-2 py-1 bg-white/10 hover:bg-white/20 border border-white/15 text-slate-300 cursor-pointer"
                      >
                        Default SVJ
                      </button>
                    </div>
                  )}
                </div>
              )}

              {showFirstTimerBanner && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 bg-sky-950/65 border border-sky-400/40 px-3.5 py-2.5">
                  <div className="text-xs text-sky-100">
                    <span className="font-semibold text-white">New pilot?</span> Try the quick 6-step driving &amp; combat training track first.
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={handleStartTraining}
                      className="px-3 py-1 text-[11px] font-bold bg-sky-400 text-slate-950 hover:bg-sky-300 cursor-pointer"
                    >
                      Start Training
                    </button>
                    <button
                      onClick={handleDismissTrainingPrompt}
                      className="px-2.5 py-1 text-[11px] font-medium bg-white/10 text-slate-200 hover:bg-white/20 cursor-pointer"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 50-Level / 8-Act Campaign Selector */}
            <div className="pointer-events-auto bg-[#070b14]/88 border border-white/12 p-4 w-full lg:w-[440px]">
              <div className="flex items-center justify-between mb-2">
                <span className="font-display text-sm font-bold text-white">
                  Story Campaign ({LEVELS.length} Levels)
                </span>
                <span className="text-[11px] font-mono-hud text-emerald-300">
                  Unlocked {highestUnlocked + 1}/{LEVELS.length}
                </span>
              </div>
              <div className="flex flex-wrap gap-1 mb-2.5 border-b border-white/10 pb-2">
                {ACTS.map((act) => {
                  const isActActive = act.id === selectedAct;
                  const firstActIdx = LEVELS.findIndex((l) => l.act === act.id);
                  const isActLocked = firstActIdx > highestUnlocked;
                  return (
                    <button
                      key={act.id}
                      onClick={() => handleSelectAct(act.id)}
                      className={`flex items-center gap-1 px-2 py-1 text-[10px] font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                        isActActive
                          ? 'bg-amber-500 text-slate-950 font-bold'
                          : isActLocked
                            ? 'bg-white/4 text-slate-500 hover:bg-white/8'
                            : 'bg-white/6 text-slate-300 hover:bg-white/14'
                      }`}
                    >
                      {isActLocked && <Lock className="w-2.5 h-2.5 opacity-75" />}
                      {act.short}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                <span className="font-semibold text-amber-300">
                  {ACTS.find((a) => a.id === selectedAct)?.name}
                </span>
                <span className="font-mono-hud">
                  {ACTS.find((a) => a.id === selectedAct)?.range}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 max-h-[210px] overflow-y-auto pr-1">
                {actLevels.map(({ lvl, idx }) => {
                  const active = idx === selectedLevelIdx;
                  const isLocked = idx > highestUnlocked;
                  const isCompleted = idx < highestUnlocked;
                  return (
                    <button
                      key={lvl.id}
                      disabled={isLocked}
                      onClick={() => {
                        if (isLocked) return;
                        setSelectedLevelIdx(idx);
                        setSelectedAct(lvl.act);
                      }}
                      className={`text-left px-3 py-2 border transition-colors ${
                        isLocked
                          ? 'bg-white/[0.02] border-white/8 text-slate-500 opacity-60 cursor-not-allowed'
                          : active
                            ? 'bg-amber-500/18 border-amber-400 text-white cursor-pointer'
                            : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/10 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold truncate">
                          {isLocked ? (
                            <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                          ) : isCompleted ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          ) : null}
                          <span className="truncate">{lvl.title}</span>
                        </span>
                        <span className={`text-[10px] font-mono-hud shrink-0 ${isLocked ? 'text-slate-500' : 'text-amber-400'}`}>
                          {lvl.code}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {isLocked ? `Complete ${LEVELS[idx - 1].code} to unlock forever` : lvl.subtitle}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                        <span className="font-mono-hud text-slate-400">{lvl.hourRange}</span>
                        <span className="mx-1">·</span>
                        <span>{TIME_OF_DAY_LABEL[lvl.timeOfDay]}</span>
                        <span className="mx-1">·</span>
                        <span>{lvl.weather}</span>
                        <span className="mx-1">·</span>
                        <span className="font-mono-hud text-sky-300/90">D{lvl.difficulty}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Driver & SVJ Color Variant Selector */}
          <div className="pointer-events-auto bg-[#070b14]/88 border border-white/12 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-xs">
              <div>
                <span className="text-white font-semibold">{selectedHero.name}</span>
                <span className="mx-2 text-slate-500">·</span>
                <span className="text-sky-300">{selectedHero.carName}</span>
                <span className="mx-2 text-slate-500">·</span>
                <span className="text-slate-300">{selectedHero.paintVariantName}</span>
              </div>
              <div className="text-[11px] text-amber-300 font-medium">
                Mobile Touch Edition · Tilt / Steering Wheel / Virtual Arrows
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-1.5">
              {HERO_ROSTER.map((r) => {
                const active = r.id === hud.playerId;
                return (
                  <button
                    key={r.id}
                    onClick={() => engineRef.current?.selectDriver(r.id as CharacterId)}
                    className={`text-left px-3 py-2 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-white/15 border-amber-400 text-white'
                        : 'bg-white/4 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-2.5 h-2.5 shrink-0" style={{ backgroundColor: r.primaryColor }} />
                      <span className="text-xs font-semibold truncate">{r.name}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{r.heroTitle}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          SKIPPABLE FIRST-TIMER TRAINING & GUIDANCE LEVEL HUD
         ========================================================= */}
      {hud?.phase === 'training' && hud.training && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            {/* 6-Step Interactive Training Checklist */}
            <div className="pointer-events-auto bg-[#070b14]/90 border border-sky-400/35 p-4 w-full max-w-sm">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-sky-400" />
                  <span className="font-display text-sm font-bold text-white">Pilot Training Track</span>
                </div>
                <span className="font-mono-hud text-xs text-sky-300">
                  {hud.training.steps.filter((s) => s.done).length}/{hud.training.totalSteps}
                </span>
              </div>
              <div className="space-y-1.5">
                {hud.training.steps.map((step, idx) => {
                  const isCurrent = !step.done && idx === hud.training?.stepIndex;
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center justify-between px-2.5 py-1.5 border text-xs ${
                        step.done
                          ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-200'
                          : isCurrent
                            ? 'bg-sky-500/18 border-sky-400/60 text-white'
                            : 'bg-white/4 border-white/10 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {step.done ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Circle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        )}
                        <span className="font-medium">{step.label}</span>
                      </div>
                      <span className="font-mono-hud text-[10px] opacity-85">{step.hint}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={() => engineRef.current?.skipTraining()}
                  className={`flex-1 font-display py-2 text-xs font-bold cursor-pointer ${
                    hud.training.allDone
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  }`}
                >
                  {hud.training.allDone ? 'Start Act I Now' : 'Skip Training → Act I'}
                </button>
                <button
                  onClick={() => engineRef.current?.returnToTitle()}
                  className="px-3 py-2 text-xs bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                >
                  Menu
                </button>
              </div>
            </div>

            {hud.radio && (
              <div className="bg-[#070b14]/88 border border-white/15 px-4 py-2 max-w-md">
                <div className="text-[11px] font-semibold" style={{ color: hud.radio.color }}>
                  {hud.radio.speaker} · Guidance
                </div>
                <div className="text-xs text-slate-200 mt-0.5">{hud.radio.text}</div>
              </div>
            )}
          </div>

          <div className="flex items-end justify-between">
            <div className="bg-[#070b14]/86 border border-white/12 px-4 py-3 min-w-[160px]">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-mono-hud text-4xl font-bold leading-none text-white">{hud.speedKmh}</span>
                <span className="font-display text-lg font-bold text-amber-400">
                  {hud.gear === -1 ? 'R' : `G${hud.gear}`}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">km/h · Free Practice Highway</div>
            </div>
            <div className="bg-[#070b14]/86 border border-white/12 px-3.5 py-2 text-xs text-slate-300">
              No enemies or flood during training · Use touch controls to complete all 6 steps
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          LEVEL 5: FACE-TO-FACE 3D SUPERPOWER ARENA HUD
         ========================================================= */}
      {hud?.phase === 'arena' && hud.arena && (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-5"
          onContextMenu={(e) => e.preventDefault()}
        >
          {/* Villain Boss Health Bars */}
          <div className="flex flex-col items-center gap-2">
            <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-amber-400 bg-[#070b14]/88 border border-white/12 px-4 py-1">
              <span>{hud.levelTitle} · {hud.arena.waveMessage}</span>
              {hud.arena.comboCount > 0 && (
                <span className="font-mono-hud text-sky-300">{hud.arena.comboCount}× Combo</span>
              )}
              {hud.arena.lastAttackLabel && (
                <span className="text-white">{hud.arena.lastAttackLabel}</span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3 w-full max-w-3xl">
              {hud.arena.enemies.map((e) => (
                <div key={e.id} className="bg-[#070b14]/85 border border-white/12 p-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white truncate">{e.name}</span>
                    <span className="font-mono-hud text-slate-300">
                      {e.defeated ? 'KO' : `${e.hp}/${e.maxHp}`}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full bg-white/10">
                    <div
                      className="h-full transition-all duration-150"
                      style={{
                        width: `${(e.hp / e.maxHp) * 100}%`,
                        backgroundColor: e.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Arena Bottom Player Bar & Clickable Move Controls */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="bg-[#070b14]/88 border border-white/12 px-4 py-3 min-w-[240px]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">{selectedHero.name}</span>
                <span className="font-mono-hud text-emerald-400">{hud.arena.playerHp}/{hud.arena.playerMaxHp} HP</span>
              </div>
              <div className="mt-1 h-2.5 w-full bg-white/10">
                <div
                  className="h-full bg-emerald-500 transition-all duration-150"
                  style={{ width: `${(hud.arena.playerHp / hud.arena.playerMaxHp) * 100}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-300">
                <span>{selectedHero.powerName} Nova</span>
                <span className="font-mono-hud text-sky-300">{hud.arena.playerPowerCharge}%</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full bg-white/10">
                <div className="h-full bg-sky-400" style={{ width: `${hud.arena.playerPowerCharge}%` }} />
              </div>
            </div>
          </div>
          <button
            onClick={() => engineRef.current?.returnToTitle()}
            className="pointer-events-auto fixed top-3 right-3 z-30 px-3 py-1.5 text-xs font-semibold bg-[#070b14]/85 border border-white/20 text-slate-100 cursor-pointer"
          >
            Menu
          </button>
        </div>
      )}

      {/* =========================================================
          ACTIVE RACING / FLYING / WATER HUD
         ========================================================= */}
      {hud?.phase === 'racing' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between safe-hud p-3 md:p-5">
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-2 md:gap-4">
            <div className="bg-[#070b14]/85 border border-white/12 px-4 py-2.5 flex items-center gap-4">
              <div>
                <div className="text-[10px] text-slate-400">Pos</div>
                <div className="font-display text-2xl font-bold leading-none text-white">
                  {hud.position}<span className="text-sm text-slate-400">/{hud.totalRacers}</span>
                </div>
              </div>
              <div className="h-8 w-px bg-white/12" />
              <div>
                <div className="text-[10px] text-amber-400">
                  {hud.realtimeClockMode ? '72H Real-Time' : '72H Clock'}
                </div>
                <div className="font-mono-hud text-xl font-bold leading-none text-white">
                  {formatCountdown(hud.hoursRemaining)}
                </div>
              </div>
              <div className="hidden sm:block h-8 w-px bg-white/12" />
              <div className="hidden sm:block">
                <div className="text-[10px]" style={{ color: hud.biomeAccent }}>
                  {hud.levelTitle} · {hud.biomeName}
                </div>
                <div className="text-xs font-medium text-slate-200 mt-0.5">
                  {hud.levelHourRange} · {hud.levelWeather} · {hud.progressPct.toFixed(0)}% ·{' '}
                  {hud.vehicleMode === 'fly' ? 'Flight Mode' : hud.vehicleMode === 'water' ? 'Hydro Mode' : 'Road Mode'}
                </div>
              </div>
            </div>

            {/* Right Status Stack */}
            <div className="flex flex-col items-end gap-2">
              <div className="bg-[#070b14]/85 border border-white/12 px-4 py-2.5 flex items-center gap-4">
                {hud.floodDistanceM !== null && (
                  <>
                    <div className="flex items-center gap-1.5 text-xs">
                      <Waves className="w-4 h-4 text-sky-400" />
                      <div>
                        <div className="text-[10px] text-sky-300">Tsunami Gap</div>
                        <div className="font-mono-hud font-bold text-white">{hud.floodDistanceM}m</div>
                      </div>
                    </div>
                    <div className="h-8 w-px bg-white/12" />
                  </>
                )}
                <div>
                  <div className="text-[10px] text-slate-400">Missiles</div>
                  <div className="flex items-center gap-1 mt-1">
                    {Array.from({ length: hud.maxMissiles }).map((_, i) => (
                      <span
                        key={i}
                        className="block w-3.5 h-2"
                        style={{ backgroundColor: i < hud.missiles ? '#f59e0b' : 'rgba(255,255,255,0.14)' }}
                      />
                    ))}
                  </div>
                </div>
                <div className="h-8 w-px bg-white/12" />
                <div className="min-w-[120px]">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-300">{hud.powerName}</span>
                    <span className="font-mono-hud text-sky-300">{hud.powerActive ? 'ON' : `${hud.powerCharge}%`}</span>
                  </div>
                  <div className="mt-1 h-2 w-full bg-white/10">
                    <div
                      className="h-full"
                      style={{
                        width: `${hud.powerActive ? 100 : hud.powerCharge}%`,
                        backgroundColor: hud.powerActive ? '#38bdf8' : '#f59e0b',
                      }}
                    />
                  </div>
                </div>
              </div>

              {hud.incomingMissileWarning && (
                <div className="bg-red-600/92 border border-red-300 px-3 py-1 text-xs font-bold text-white flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" /> Missile Lock Incoming
                </div>
              )}
              {hud.onFire && (
                <div className="bg-orange-600/92 border border-amber-200 px-3 py-1 text-xs font-bold text-white flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5" /> Engine On Fire — Heavy Damage
                </div>
              )}
            </div>
          </div>

          {hud.radio && (
            <div className="self-center max-w-lg bg-[#070b14]/88 border border-white/15 px-4 py-2 text-center animate-radio">
              <div className="text-[11px] font-semibold" style={{ color: hud.radio.color }}>
                {hud.radio.speaker} · {hud.radio.heroTitle}
              </div>
              <div className="text-xs text-slate-200 mt-0.5">{hud.radio.text}</div>
            </div>
          )}

          {/* Bottom Row */}
          <div className="flex items-end justify-between gap-4 mb-36 sm:mb-32 md:mb-0">
            <div className="flex items-end gap-3">
              <div className="bg-[#070b14]/86 border border-white/12 px-3.5 py-2.5 min-w-[132px] md:px-4 md:py-3 md:min-w-[160px]">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono-hud text-4xl font-bold leading-none text-white">{hud.speedKmh}</span>
                  <span className="font-display text-lg font-bold text-amber-400">
                    {hud.vehicleMode === 'fly' ? `${hud.altitudeM}m` : hud.gear === -1 ? 'R' : `G${hud.gear}`}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {hud.vehicleMode === 'fly' ? 'km/h · Flight Altitude' : hud.vehicleMode === 'water' ? 'km/h · Hydro-Foil' : `km/h · ${hud.drifting ? 'Drift' : 'Grip'}`}
                </div>
                <div className="mt-2 h-1.5 w-full bg-white/10">
                  <div
                    className="h-full"
                    style={{
                      width: `${Math.min(100, Math.max(8, hud.rpmRatio * 100))}%`,
                      backgroundColor: hud.rpmRatio > 0.82 ? '#ef4444' : '#38bdf8',
                    }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                  <span>Hull</span>
                  <span className="font-mono-hud text-slate-200">{hud.hull}%</span>
                </div>
                <div className="mt-0.5 h-1.5 w-full bg-white/10">
                  <div
                    className="h-full"
                    style={{
                      width: `${(hud.hull / hud.maxHull) * 100}%`,
                      backgroundColor: hud.hull < 40 ? '#ef4444' : hud.hull < 65 ? '#f59e0b' : '#22c55e',
                    }}
                  />
                </div>
              </div>

              <div className="hidden sm:block bg-[#070b14]/86 border border-white/12 p-1.5 w-[132px] h-[132px]">
                <svg viewBox="0 0 128 128" className="w-full h-full">
                  <path d={minimap.path} fill="none" stroke="rgba(148,163,184,0.55)" strokeWidth="4" strokeLinejoin="round" />
                  {hud.minimapRacers.map((r) => {
                    const { sx, sy } = minimap.toSvg(r.x, r.z);
                    return (
                      <circle
                        key={r.id}
                        cx={sx}
                        cy={sy}
                        r={r.isPlayer ? 4.8 : 3.2}
                        fill={r.color}
                        stroke="#070b14"
                        strokeWidth={r.isPlayer ? 1.5 : 1}
                      />
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Collapsible Bottom Dock */}
            <div className="pointer-events-auto hidden md:flex flex-col items-center">
              <button
                onClick={() => setDockOpen((v) => !v)}
                className="flex items-center gap-1 px-3 py-1 text-[10px] font-semibold bg-[#070b14]/86 border border-b-0 border-white/12 text-slate-300 hover:text-white cursor-pointer"
              >
                {dockOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
                {dockOpen ? 'Hide Controls' : 'Show Controls'}
              </button>
              {dockOpen && (
                <div className="bg-[#070b14]/90 border border-white/12 px-3 py-2 flex items-center gap-2">
                  <div className="flex items-center gap-1 border-r border-white/12 pr-2">
                    <Camera className="w-3.5 h-3.5 text-slate-400 mr-1" />
                    {CAMERA_LABELS.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => engineRef.current?.setCameraMode(c.id)}
                        className={`px-2 py-1 text-[11px] font-medium cursor-pointer ${
                          hud.cameraMode === c.id ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => engineRef.current?.triggerPlayerPower()}
                    className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-sky-600/85 hover:bg-sky-500 text-white cursor-pointer"
                  >
                    <Zap className="w-3 h-3" /> Power
                  </button>
                  <button
                    onClick={() => engineRef.current?.resetPlayerPosition()}
                    className="px-2 py-1 text-[11px] bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                    aria-label="Reset position"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => engineRef.current?.returnToTitle()}
                    className="px-2.5 py-1 text-[11px] bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                  >
                    Levels
                  </button>
                  <button
                    onClick={() => engineRef.current?.toggleMute()}
                    className="px-2 py-1 bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                  >
                    {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="pointer-events-auto flex md:hidden items-center gap-1.5 fixed top-3 left-1/2 -translate-x-1/2 z-30 bg-[#070b14]/85 border border-white/15 px-2 py-1">
            <button
              onClick={() => engineRef.current?.cycleCamera()}
              className="p-1.5 text-slate-200"
              aria-label="Switch camera"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => engineRef.current?.resetPlayerPosition()}
              className="p-1.5 text-slate-200"
              aria-label="Reset position"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => engineRef.current?.toggleMute()}
              className="p-1.5 text-slate-200"
              aria-label="Mute"
            >
              {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => engineRef.current?.returnToTitle()}
              className="px-2 py-1 text-[10px] font-semibold bg-white/10 text-white"
            >
              Levels
            </button>
          </div>
        </div>
      )}

      {/* Always-On Mobile Touch Controls (Tilt / Steering Wheel / Virtual Arrows) */}
      {hud && (hud.phase === 'racing' || hud.phase === 'training' || hud.phase === 'arena') && (
        <TouchControls
          mode={hud.phase}
          vehicleMode={hud.vehicleMode}
          controlMode={controlMode}
          onChangeControlMode={handleControlModeChange}
          missiles={hud.missiles}
          powerCharge={hud.phase === 'arena' && hud.arena ? hud.arena.playerPowerCharge : hud.powerCharge}
          powerName={hud.powerName}
          onTouchKey={handleTouchKey}
          onTouchSteer={handleTouchSteer}
          onFireMissile={() => engineRef.current?.triggerPlayerMissile()}
          onTriggerPower={() => engineRef.current?.triggerPlayerPower()}
          onArenaMove={(kind) => engineRef.current?.triggerArenaMove(kind)}
        />
      )}

      {/* =========================================================
          LEVEL COMPLETE / FAILED SCREEN
         ========================================================= */}
      {(hud?.phase === 'finished' || hud?.phase === 'failed') && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#07090f]/86 p-4 md:p-6 overflow-y-auto">
          <div className="w-full max-w-2xl bg-[#0b101b] border border-white/15 p-6 md:p-7 my-auto">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className={`text-xs font-medium flex items-center gap-1.5 ${hud.phase === 'failed' ? 'text-red-400' : 'text-amber-400'}`}>
                  <Flag className="w-3.5 h-3.5" />
                  {hud.levelTitle}
                </div>
                <h2 className="font-display text-3xl font-bold text-white mt-1">
                  {hud.phase === 'failed'
                    ? 'Mission Failed'
                    : hud.levelIndex === LEVELS.length - 1
                      ? `Earth-2 Champion · #${hud.position}`
                      : `Act Complete · #${hud.position}`}
                </h2>
                {hud.failReason && <div className="text-sm text-red-300 mt-1">{hud.failReason}</div>}
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-400">Time</div>
                <div className="font-mono-hud text-2xl font-bold text-sky-300">
                  {formatRaceTime(hud.levelElapsedSec)}
                </div>
              </div>
            </div>

            {hud.phase === 'finished' && hud.lastRunSummary && (
              <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
                {hud.lastRunSummary.zeroDamage && (
                  <span className="flex items-center gap-1 text-emerald-300 font-semibold">
                    <Shield className="w-3.5 h-3.5" />
                    Zero-Damage Finish
                  </span>
                )}
                <span className="font-mono-hud">
                  Air {hud.lastRunSummary.peakAirTimeSec.toFixed(1)}s
                </span>
                {hud.lastRunSummary.peakAltitudeM > 0 && (
                  <span className="font-mono-hud">
                    Alt {Math.round(hud.lastRunSummary.peakAltitudeM)}m
                  </span>
                )}
                {hud.lastRunSummary.peakSpeedKmh > 0 && (
                  <span className="font-mono-hud">
                    Top {Math.round(hud.lastRunSummary.peakSpeedKmh)} km/h
                  </span>
                )}
                {hud.lastRunSummary.arenaComboPeak > 0 && (
                  <span className="font-mono-hud">
                    Combo {hud.lastRunSummary.arenaComboPeak}x · Flips {hud.lastRunSummary.arenaFlips}
                  </span>
                )}
                {hud.lastRunSummary.newTrophies.length > 0 && (
                  <span className="flex items-center gap-1 text-amber-300 font-semibold">
                    <Trophy className="w-3.5 h-3.5" />
                    +{hud.lastRunSummary.newTrophies.length} {hud.lastRunSummary.newTrophies.length === 1 ? 'Trophy' : 'Trophies'}
                  </span>
                )}
              </div>
            )}

            {hud.phase === 'finished' && hud.levelIndex === LEVELS.length - 1 && (
              <div className="mt-4 space-y-2.5">
                <div className="relative w-full aspect-video overflow-hidden border border-amber-400/35 bg-[#05070c]">
                  <img
                    key={VICTORY_GALLERY[victorySlide].src}
                    src={VICTORY_GALLERY[victorySlide].src}
                    alt={VICTORY_GALLERY[victorySlide].title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.visibility = 'hidden';
                    }}
                    className="w-full h-full object-cover cinema-shot-two"
                  />
                  <button
                    onClick={() => setVictorySlide((prev) => (prev - 1 + VICTORY_GALLERY.length) % VICTORY_GALLERY.length)}
                    aria-label="Previous ending photo"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 bg-[#05070c]/75 hover:bg-[#05070c] border border-white/20 text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setVictorySlide((prev) => (prev + 1) % VICTORY_GALLERY.length)}
                    aria-label="Next ending photo"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 bg-[#05070c]/75 hover:bg-[#05070c] border border-white/20 text-white cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#07090f] via-[#07090f]/80 to-transparent px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-amber-300">
                        {VICTORY_GALLERY[victorySlide].title}
                      </span>
                      <span className="font-mono-hud text-[11px] text-slate-300">
                        {victorySlide + 1} / {VICTORY_GALLERY.length}
                      </span>
                    </div>
                    <div className="text-xs text-slate-200 mt-0.5">
                      {VICTORY_GALLERY[victorySlide].caption}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {VICTORY_GALLERY.map((item, idx) => (
                    <button
                      key={item.src}
                      onClick={() => setVictorySlide(idx)}
                      className={`relative aspect-video overflow-hidden border transition-all cursor-pointer ${
                        idx === victorySlide ? 'border-amber-400 opacity-100' : 'border-white/15 opacity-55 hover:opacity-85'
                      }`}
                    >
                      <img
                        src={item.src}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {hud.standings.length > 0 && (
              <div className="mt-5 border-t border-white/10 pt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-400 border-b border-white/10">
                      <th className="py-2 pr-3">Pos</th>
                      <th className="py-2 pr-3">Driver</th>
                      <th className="py-2 pr-3">Role</th>
                      <th className="py-2 pr-3 text-right">Hull</th>
                      <th className="py-2 text-right">Hits</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hud.standings.map((s) => (
                      <tr key={s.id} className={`border-b border-white/5 ${s.isPlayer ? 'bg-amber-500/12 text-white font-semibold' : 'text-slate-300'}`}>
                        <td className="py-2 pr-3 font-mono-hud">#{s.position}</td>
                        <td className="py-2 pr-3">
                          <span className="inline-block w-2 h-2 mr-2" style={{ backgroundColor: s.color }} />
                          {s.name}
                        </td>
                        <td className="py-2 pr-3 text-slate-400">{s.isVillain ? 'Villain' : 'Hero'}</td>
                        <td className="py-2 pr-3 text-right font-mono-hud">{s.hull}%</td>
                        <td className="py-2 text-right font-mono-hud">{s.hitsScored}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {hud.phase === 'finished' && hud.levelIndex < LEVELS.length - 1 && (
                  <button
                    onClick={() => engineRef.current?.nextLevel()}
                    className="font-display px-6 py-2.5 text-sm font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
                  >
                    Next Level
                  </button>
                )}
                <button
                  onClick={() => engineRef.current?.restartRace()}
                  className="px-5 py-2.5 text-xs font-semibold bg-white/12 text-white hover:bg-white/22 border border-white/15 cursor-pointer"
                >
                  Retry Level
                </button>
                <button
                  onClick={() => engineRef.current?.returnToTitle()}
                  className="px-4 py-2.5 text-xs font-semibold bg-white/8 text-slate-200 hover:bg-white/16 border border-white/15 cursor-pointer"
                >
                  All Levels
                </button>
                <button
                  onClick={openTrophyRoom}
                  className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-amber-500/18 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-300" />
                  Trophies ({hud.trophyUnlockedCount}/{hud.trophyTotalCount})
                </button>
              </div>
              <button
                onClick={handleCopyLink}
                className="flex items-center gap-1.5 text-xs text-sky-300 hover:text-sky-200 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedLink ? 'Link Copied' : 'Copy Link'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Trophy Room Modal */}
      {trophyOpen && (
        <TrophyRoomModal
          snapshot={trophySnapshot}
          onClose={() => setTrophyOpen(false)}
          onReset={handleResetTrophies}
        />
      )}
    </div>
  );
}
