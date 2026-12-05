import React, { useState } from 'react';
import { Check, Download, Share, Smartphone, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { canInstall, isInstalled, isIOS, installApp } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 text-[11px] font-semibold">
        <Check className="w-3.5 h-3.5" />
        {!compact && <span>Installed App</span>}
      </span>
    );
  }

  if (canInstall) {
    return (
      <button
        type="button"
        data-tv-focusable="true"
        onClick={() => void installApp()}
        className="dpad-focus inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-background text-xs font-semibold hover:opacity-90 transition cursor-pointer"
        title="Install Raarkk PWA for offline cached playback"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{compact ? 'Install' : 'Install Raarkk App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <div className="relative inline-block">
        <button
          type="button"
          data-tv-focusable="true"
          onClick={() => setShowIOSGuide((v) => !v)}
          className="dpad-focus inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5 text-primary" />
          <span>{compact ? 'Add App' : 'Install on iOS'}</span>
        </button>
        {showIOSGuide && (
          <div className="absolute right-0 mt-2 w-64 rounded-xl glass-panel border border-outline-variant p-3 text-xs text-on-surface-variant shadow-2xl z-50">
            <p className="font-semibold text-on-surface mb-1">Install on iPhone / iPad</p>
            <p className="flex items-center gap-1.5 leading-relaxed">
              Tap <Share className="w-3.5 h-3.5 text-primary shrink-0" /> Share in Safari, then choose{' '}
              <strong className="text-on-surface">Add to Home Screen</strong>.
            </p>
          </div>
        )}
      </div>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ isOffline: boolean; onOpenLibrary?: () => void }> = ({
  isOffline,
  onOpenLibrary,
}) => {
  if (!isOffline) return null;
  return (
    <div
      role="status"
      className="fixed top-2 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-3.5 py-2 rounded-full glass-panel border border-amber-400/40 bg-background/95 text-amber-200 text-xs font-medium shadow-2xl"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
      <span>Offline PWA Mode · Limited to Settings, Downloaded Songs, Cached &amp; Downloaded Playlists</span>
      {onOpenLibrary && (
        <button
          type="button"
          onClick={onOpenLibrary}
          className="underline text-amber-100 hover:text-white cursor-pointer"
        >
          Library
        </button>
      )}
    </div>
  );
};
