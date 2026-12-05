import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Cast, CheckCircle2, Disc3, Sliders, Smartphone, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ArtworkImage } from './ArtworkImage';

export const NearbyReceiverNotice: React.FC = () => {
  const {
    hasCompletedSetup,
    activeView,
    isPhoneDevice,
    nearbyNotice,
    dismissNearbyNotice,
  } = useApp();

  if (isPhoneDevice || !hasCompletedSetup || activeView === 'onboarding') {
    return null;
  }

  return (
    <AnimatePresence>
      {nearbyNotice && (
        <motion.aside
          key={nearbyNotice.id}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: -18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.96 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="fixed top-4 right-4 sm:right-6 z-[65] w-[calc(100%-2rem)] max-w-sm rounded-2xl glass-panel border border-primary/40 p-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              {nearbyNotice.type === 'played' && nearbyNotice.artworkUrl ? (
                <div className="w-11 h-11 rounded-xl overflow-hidden border border-outline-variant shrink-0">
                  <ArtworkImage
                    src={nearbyNotice.artworkUrl}
                    alt={nearbyNotice.headline}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    nearbyNotice.type === 'phone_connected'
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                      : nearbyNotice.type === 'played' || nearbyNotice.type === 'remote_action'
                      ? 'bg-primary/15 border-primary/35 text-primary'
                      : 'bg-white/10 border-outline text-primary'
                  }`}
                >
                  {nearbyNotice.type === 'phone_connected' ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : nearbyNotice.type === 'played' ? (
                    <Disc3 className="w-5 h-5" />
                  ) : nearbyNotice.type === 'remote_action' ? (
                    <Sliders className="w-5 h-5" />
                  ) : (
                    <Smartphone className="w-5 h-5" />
                  )}
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-primary">
                  <Cast className="w-3 h-3" />
                  <span>Nearby Device Notice</span>
                </div>
                <p className="text-sm font-bold text-on-surface leading-snug break-words">
                  {nearbyNotice.headline}
                </p>
                {nearbyNotice.subline && (
                  <p className="text-xs text-on-surface-variant truncate">{nearbyNotice.subline}</p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={dismissNearbyNotice}
              aria-label="Dismiss Notice"
              className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {nearbyNotice.type === 'connect_request' && nearbyNotice.code && (
            <div className="mt-3 rounded-xl bg-black/45 border border-outline-variant px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[11px] uppercase tracking-wider text-on-surface-variant">
                4-Digit Verification Code
              </span>
              <span className="font-mono text-xl font-bold text-primary tracking-[0.28em] tabular-nums">
                {nearbyNotice.code}
              </span>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
