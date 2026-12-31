import React from 'react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="pointer-events-none fixed top-2 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-amber-500/95 px-3 py-1 text-[11px] font-semibold text-slate-950 border border-amber-200/60">
      <span className="h-2 w-2 rounded-full bg-slate-950 animate-pulse" />
      Offline Mode — Cached assets active
    </div>
  );
};
