import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isNativeApk, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide inside installed PWA / fullscreen app or native MagicOS APK
  if (isInstalled || isNativeApk) {
    return null;
  }

  return (
    <>
      <button
        onClick={() => {
          if (isInstallable) {
            void install();
          } else {
            setShowGuide(true);
          }
        }}
        className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-amber-500/18 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 cursor-pointer whitespace-nowrap"
      >
        {isInstallable ? (
          <>
            <Download className="w-3.5 h-3.5 text-amber-300" />
            Install App
          </>
        ) : (
          <>
            <Smartphone className="w-3.5 h-3.5 text-amber-300" />
            {isAndroid ? 'MagicOS / APK' : isIOS ? 'Install iOS' : 'Android / APK'}
          </>
        )}
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060c]/82 p-4">
          <div className="w-full max-w-md bg-[#0b101b] border border-amber-400/40 p-5 text-slate-200">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-amber-400" />
                <h3 className="font-display text-base font-bold text-white">
                  {isIOS ? 'Install on iPhone / iPad' : 'Install on Honor MagicOS / Android'}
                </h3>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close install guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-3.5 space-y-2 text-xs leading-relaxed text-slate-300 list-decimal list-inside">
                <li>Tap the <span className="text-white font-semibold">Share</span> button in Safari.</li>
                <li>Select <span className="text-white font-semibold">Add to Home Screen</span>.</li>
                <li>Launch Multiverse GP fullscreen in landscape.</li>
              </ol>
            ) : (
              <div className="mt-3.5 space-y-3 text-xs leading-relaxed text-slate-300">
                <div>
                  <div className="text-amber-300 font-semibold mb-1">Instant Fullscreen App (No PC Needed)</div>
                  <p>
                    Open this link in <span className="text-white font-semibold">Chrome</span> or <span className="text-white font-semibold">Honor Browser</span> on MagicOS, tap the menu (<span className="text-white">⋮</span>), and choose <span className="text-white font-semibold">Install app</span> / <span className="text-white font-semibold">Add to Home screen</span>. It runs fullscreen in landscape with offline caching.
                  </p>
                </div>
                <div className="pt-2.5 border-t border-white/10">
                  <div className="text-sky-300 font-semibold mb-1">Native Android APK (MagicOS 7 / 8 / 9)</div>
                  <p>
                    Export or push this project to GitHub. The included <span className="font-mono-hud text-white">Build MagicOS Android APK</span> workflow compiles <span className="font-mono-hud text-white">MultiverseGP-MagicOS-debug.apk</span> automatically (Android 7.0–15 / API 24–35, landscape, cutout-safe, GPU-accelerated WebGL2).
                  </p>
                </div>
              </div>
            )}

            <button
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full font-display py-2 text-xs font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
