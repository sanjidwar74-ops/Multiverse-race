import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, HardDriveDownload, Smartphone, Trash2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

const MODEL_PACK = [
  '/models/aventador_svj.glb',
  '/models/cyberpunk_city.glb',
  '/models/destroyed_buildings.glb',
  '/models/trees.glb',
];

const DRACO_PACK = [
  '/draco/draco_decoder.js',
  '/draco/draco_decoder.wasm',
  '/draco/draco_wasm_wrapper.js',
];

const IMAGE_PACK = [
  '/src/assets/images/gone_hero_v4_1798524550005.jpg',
  '/src/assets/images/rangers_briefing_v5_1798562345810.jpg',
  '/src/assets/images/rangers_canyon_v5_1798562348840.jpg',
  '/src/assets/images/rangers_closeup_v5_1798562348240.jpg',
  '/src/assets/images/story_act1_closeup_v3_1798482671166.jpg',
  '/src/assets/images/story_act1_launch_1798481629593.jpg',
  '/src/assets/images/story_act1_nyc_flood_v2_1798482042982.jpg',
  '/src/assets/images/story_act3_arctic_1798478515905.jpg',
  '/src/assets/images/story_act4_desert_v2_1798482045614.jpg',
  '/src/assets/images/story_victory_cars_1798481628747.jpg',
];

const ALL_PACK_ITEMS = [
  ...MODEL_PACK.map((url) => ({ url, cache: 'mgp-3d-models' })),
  ...DRACO_PACK.map((url) => ({ url, cache: 'mgp-draco-core' })),
  ...IMAGE_PACK.map((url) => ({ url, cache: 'mgp-story-images' })),
];

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const GameDownloadButton: React.FC = () => {
  const { isInstallable, isInstalled, isNativeApk, isIOS, install } = usePWAInstall();
  const [open, setOpen] = useState(false);
  const [cachedCount, setCachedCount] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalCount = ALL_PACK_ITEMS.length;
  const packReady = cachedCount >= totalCount;

  const checkCached = async () => {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    let found = 0;
    for (const item of ALL_PACK_ITEMS) {
      try {
        const cache = await caches.open(item.cache);
        const match = await cache.match(item.url);
        if (match) found += 1;
      } catch {
        // ignore cache read issues
      }
    }
    setCachedCount(found);
  };

  useEffect(() => {
    void checkCached();
  }, []);

  const handleDownloadPack = async () => {
    if (downloading || !('caches' in window)) return;
    setDownloading(true);
    setErrorMsg(null);
    let done = 0;
    let bytes = 0;
    try {
      for (const item of ALL_PACK_ITEMS) {
        const cache = await caches.open(item.cache);
        const existing = await cache.match(item.url);
        if (existing) {
          done += 1;
          const len = Number(existing.headers.get('content-length') || 0);
          bytes += len;
          setCachedCount(done);
          setDownloadedBytes(bytes);
          continue;
        }
        const res = await fetch(item.url);
        if (!res.ok) throw new Error(`Failed to fetch ${item.url}`);
        const blob = await res.clone().blob();
        bytes += blob.size;
        await cache.put(item.url, res);
        done += 1;
        setCachedCount(done);
        setDownloadedBytes(bytes);
      }
    } catch {
      setErrorMsg('Download paused — check your connection and tap Retry.');
    } finally {
      setDownloading(false);
    }
  };

  const handleClearCache = async () => {
    if (!('caches' in window)) return;
    setDownloading(false);
    await Promise.all([
      caches.delete('mgp-3d-models'),
      caches.delete('mgp-draco-core'),
      caches.delete('mgp-story-images'),
    ]);
    setCachedCount(0);
    setDownloadedBytes(0);
    setErrorMsg(null);
  };

  const progressPct = Math.round((cachedCount / totalCount) * 100);

  return (
    <>
      <button
        onClick={() => {
          setOpen(true);
          void checkCached();
        }}
        className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border cursor-pointer whitespace-nowrap ${
          packReady
            ? 'bg-emerald-500/18 hover:bg-emerald-500/28 border-emerald-400/55 text-emerald-200'
            : 'bg-amber-500/20 hover:bg-amber-500/32 border-amber-400/60 text-amber-200'
        }`}
      >
        {packReady ? (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
        ) : (
          <HardDriveDownload className="w-3.5 h-3.5 text-amber-300" />
        )}
        {packReady ? 'Offline Ready' : 'Download Game'}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060c]/86 p-4">
          <div className="w-full max-w-md bg-[#0b101b] border border-amber-400/45 p-5 text-slate-200">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <HardDriveDownload className="w-4 h-4 text-amber-400" />
                <h3 className="font-display text-base font-bold text-white">
                  Resource Center &amp; Install
                </h3>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close download center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Offline Resource Pack Card */}
            <div className="mt-4 bg-white/[0.04] border border-white/12 p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white">HD 3D &amp; Story Resource Pack</span>
                <span className="font-mono-hud text-amber-300">
                  {packReady ? 'READY' : `${progressPct}%`}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Pre-downloads supercars, cities, biomes &amp; story scenes to device cache for instant smooth play.
              </div>

              <div className="mt-3 h-2.5 w-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    packReady ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono-hud text-slate-400">
                <span>
                  {cachedCount} / {totalCount} files
                </span>
                <span>{downloadedBytes > 0 ? formatMb(downloadedBytes) : '~49 MB total'}</span>
              </div>

              {errorMsg && <div className="mt-2 text-[11px] text-rose-300">{errorMsg}</div>}

              <div className="mt-3 flex items-center gap-2">
                {!packReady ? (
                  <button
                    onClick={() => void handleDownloadPack()}
                    disabled={downloading}
                    className="flex-1 font-display flex items-center justify-center gap-1.5 py-2 text-xs font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {downloading ? 'Downloading…' : cachedCount > 0 ? 'Resume Download' : 'Download Offline Pack'}
                  </button>
                ) : (
                  <div className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold bg-emerald-500/20 border border-emerald-400/45 text-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    All Assets Downloaded
                  </div>
                )}
                {cachedCount > 0 && !downloading && (
                  <button
                    onClick={() => void handleClearCache()}
                    className="p-2 bg-white/8 hover:bg-white/16 border border-white/15 text-slate-300 cursor-pointer"
                    aria-label="Clear cached resources"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Install App / APK Card */}
            {!isNativeApk && (
              <div className="mt-3 bg-white/[0.04] border border-white/12 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Smartphone className="w-3.5 h-3.5 text-sky-400" />
                  Install to Home Screen (MagicOS / Android)
                </div>
                {isInstalled ? (
                  <div className="mt-2 text-[11px] text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Installed as fullscreen app on this device.
                  </div>
                ) : isInstallable ? (
                  <button
                    onClick={() => void install()}
                    className="mt-2.5 w-full font-display py-2 text-xs font-bold bg-sky-400 text-slate-950 hover:bg-sky-300 cursor-pointer"
                  >
                    Install Multiverse GP App
                  </button>
                ) : isIOS ? (
                  <p className="mt-1.5 text-[11px] text-slate-300 leading-relaxed">
                    Tap <span className="text-white font-semibold">Share</span> → <span className="text-white font-semibold">Add to Home Screen</span> for fullscreen play.
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-slate-300 leading-relaxed">
                    Open the <span className="text-white font-semibold">published</span> link directly in <span className="text-white font-semibold">Chrome</span> (not inside another app), then tap <span className="text-white font-semibold">⋮ → Add to Home screen</span>. On Honor MagicOS, also allow <span className="text-white font-semibold">Home screen shortcuts</span> in <span className="text-white font-semibold">Settings → Apps → Chrome → Permissions</span>.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
