import { useEffect, useState } from 'react';
import { Check, FastForward, AlertTriangle } from 'lucide-react';
import { loadingTracker, type LoadingSnapshot } from '../game/loadingTracker';

const GAMEPLAY_TIPS = [
  'Switch between Steering Wheel, Tilt, and Arrow controls anytime on the bottom left.',
  'In fighting levels, tap FLIP or double-tap JUMP in mid-air to pull off a 360° acrobatic flip.',
  'Chain punches and kicks to fill your Nova gauge — heavy hits trigger active ragdoll knockouts.',
  'Boat levels glide across 1.45m-deep Gerstner waves with real-time pitch, roll, and wakes.',
  'Use the Graphics button to swap between Smooth, Balanced, and 4K Ultra reflections.',
  'Beat any chapter to permanently unlock the next level in the 72-hour Earth-2 campaign.',
];

export function LoadingScreen() {
  const [snap, setSnap] = useState<LoadingSnapshot>(() => loadingTracker.getSnapshot());
  const [dismissed, setDismissed] = useState(false);
  const [unmounted, setUnmounted] = useState(false);
  const [showSkip, setShowSkip] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const unsub = loadingTracker.subscribe(setSnap);
    return unsub;
  }, []);

  // Rotate tactical tips while loading
  useEffect(() => {
    if (dismissed) return;
    const t = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % GAMEPLAY_TIPS.length);
    }, 3800);
    return () => window.clearInterval(t);
  }, [dismissed]);

  // Offer an instant skip if network is very slow / offline
  useEffect(() => {
    const skipTimer = window.setTimeout(() => setShowSkip(true), 6500);
    return () => window.clearTimeout(skipTimer);
  }, []);

  // Smooth fade-out once everything is loaded (or skipped)
  useEffect(() => {
    if (!snap.allDone) return;
    const fadeTimer = window.setTimeout(() => setDismissed(true), 320);
    return () => window.clearTimeout(fadeTimer);
  }, [snap.allDone]);

  useEffect(() => {
    if (!dismissed) return;
    const doneTimer = window.setTimeout(() => setUnmounted(true), 520);
    return () => window.clearTimeout(doneTimer);
  }, [dismissed]);

  if (unmounted) return null;

  const ringRadius = 56;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - Math.max(0, Math.min(100, snap.progressPct)) / 100);
  const allowSkip = showSkip || snap.hasError;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#05070e] text-slate-100 px-6 py-8 transition-opacity duration-500 ${
        dismissed ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Atmospheric racing horizon & telemetry grid background */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 48% at 50% 38%, rgba(245, 158, 11, 0.16) 0%, rgba(14, 165, 233, 0.08) 42%, rgba(5, 7, 14, 0) 78%), linear-gradient(180deg, #04060c 0%, #070b14 55%, #03050a 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(rgba(148, 163, 184, 0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(148, 163, 184, 0.12) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 50%, black 35%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 50%, black 35%, transparent 100%)',
        }}
      />
      {/* Subtle diagonal speed stripes */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 opacity-20"
        style={{
          background:
            'repeating-linear-gradient(112deg, transparent 0px, transparent 28px, rgba(56, 189, 248, 0.18) 29px, transparent 31px)',
        }}
      />

      {/* Top Eyebrow */}
      <div className="relative z-10 flex w-full max-w-xl items-center justify-between text-[11px] uppercase tracking-[0.28em] text-slate-400">
        <span className="font-mono-hud">72 HOURS TO EARTH-2</span>
        <span className="font-mono-hud text-amber-400">3D ENGINE</span>
      </div>

      {/* Center Crest + Title + Progress Ring */}
      <div className="relative z-10 flex flex-col items-center text-center my-auto w-full max-w-md">
        <div className="relative flex items-center justify-center w-36 h-36 mb-6">
          {/* Outer faint bezel */}
          <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 132 132" aria-hidden="true">
            <defs>
              <linearGradient id="mgpLoadGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f59e0b" />
                <stop offset="55%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#e0f2fe" />
              </linearGradient>
            </defs>
            <circle
              cx="66"
              cy="66"
              r={ringRadius}
              fill="none"
              stroke="rgba(148, 163, 184, 0.16)"
              strokeWidth="4"
            />
            <circle
              cx="66"
              cy="66"
              r={ringRadius}
              fill="none"
              stroke="url(#mgpLoadGrad)"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringOffset}
              className="transition-[stroke-dashoffset] duration-150 ease-out"
            />
          </svg>
          {/* App Emblem */}
          <div className="w-[88px] h-[88px] rounded-2xl overflow-hidden border border-white/20 bg-[#050f19] shadow-[0_0_32px_rgba(245,158,11,0.28)]">
            <img
              src="/pwa-192x192.png"
              alt="Multiverse GP"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-[0.1em] text-white uppercase drop-shadow-[0_4px_24px_rgba(245,158,11,0.25)]">
          Multiverse <span className="text-amber-400">GP</span>
        </h1>
        <p className="mt-1.5 text-xs uppercase tracking-[0.26em] text-sky-300/90 font-semibold">
          {snap.stageLabel}
        </p>

        {/* Precision Telemetry Progress Bar */}
        <div className="mt-7 w-full">
          <div className="flex items-end justify-between mb-2">
            <span className="font-mono-hud text-3xl font-bold text-white leading-none">
              {String(snap.progressPct).padStart(2, '0')}
              <span className="text-base text-amber-400 ml-0.5">%</span>
            </span>
            <span className="font-mono-hud text-[11px] text-slate-300">
              {snap.downloadedMB.toFixed(1)} / {snap.totalMB.toFixed(1)} MB
            </span>
          </div>

          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90 border border-white/10">
            <div
              className="h-full rounded-full transition-[width] duration-150 ease-out"
              style={{
                width: `${snap.progressPct}%`,
                background: 'linear-gradient(90deg, #f59e0b 0%, #38bdf8 78%, #e0f2fe 100%)',
                boxShadow: '0 0 18px rgba(56, 189, 248, 0.55)',
              }}
            />
          </div>

          {/* Real per-asset completion row */}
          <div className="mt-4 grid grid-cols-6 gap-1.5">
            {snap.assets.map((asset) => (
              <div
                key={asset.id}
                className={`flex flex-col items-center justify-center rounded-md border py-1.5 px-1 text-[9px] font-mono-hud font-bold tracking-wider transition-colors ${
                  asset.done
                    ? asset.failed
                      ? 'border-rose-500/50 bg-rose-950/50 text-rose-200'
                      : 'border-emerald-400/50 bg-emerald-950/45 text-emerald-200'
                    : asset.loaded > 0
                    ? 'border-sky-400/55 bg-sky-950/45 text-sky-200'
                    : 'border-white/10 bg-slate-900/60 text-slate-500'
                }`}
              >
                <div className="flex items-center gap-0.5">
                  {asset.done && !asset.failed && <Check className="w-2.5 h-2.5" />}
                  {asset.failed && <AlertTriangle className="w-2.5 h-2.5" />}
                  <span>{asset.shortLabel}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Skip button when network is slow or offline */}
        {allowSkip && !snap.allDone && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-lg border border-amber-400/60 bg-amber-500/20 px-4 py-2 text-xs font-bold uppercase tracking-widest text-amber-200 hover:bg-amber-500/35 active:scale-95 transition cursor-pointer"
          >
            <FastForward className="w-3.5 h-3.5" />
            <span>Enter Game Now</span>
          </button>
        )}
      </div>

      {/* Bottom Gameplay Tip */}
      <div className="relative z-10 w-full max-w-lg text-center border-t border-white/10 pt-4">
        <p className="text-[10px] font-mono-hud uppercase tracking-[0.26em] text-amber-400/90 mb-1">
          Field Tip
        </p>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed min-h-[2.5rem]">
          {GAMEPLAY_TIPS[tipIndex]}
        </p>
      </div>
    </div>
  );
}
