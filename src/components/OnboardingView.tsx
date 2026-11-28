import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Cloud,
  Laptop,
  Lock,
  Radio,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GUEST_OFFLINE_CACHE_LIMIT } from '../utils/offlineCache';
import { HyteLogo } from './HyteLogo';

export const OnboardingView: React.FC = () => {
  const {
    firebaseUser,
    isGuest,
    signInWithGoogle,
    continueAsGuest,
    devicePairingCode,
    regeneratePairingCode,
    setActiveView,
    showToast,
  } = useApp();

  const [step, setStep] = useState<'welcome' | 'sync'>('welcome');
  const [signingIn, setSigningIn] = useState(false);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    await signInWithGoogle();
    setSigningIn(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 relative overflow-hidden">
      <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Hero Card */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-7 rounded-2xl bg-surface/90 backdrop-blur-2xl border border-outline-variant p-7 sm:p-9 shadow-2xl flex flex-col justify-between space-y-6"
        >
          <div className="space-y-4">
            <div className="inline-flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-primary/15 border border-primary/35 flex items-center justify-center text-primary">
                <HyteLogo className="w-6 h-6" />
              </div>
              <div>
                <p className="font-display font-bold text-xl tracking-tight text-on-surface">
                  Hyte Music
                </p>
                <p className="text-xs text-on-surface-variant">
                  Blue &amp; Silver Cinema · Synchronized Lyrics
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-primary">
                <Sparkles className="w-3.5 h-3.5" />
                Get Started
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-on-surface leading-tight">
                Your Music, Timed Word-by-Word &amp; Synced Everywhere.
              </h1>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Search YouTube Music, enjoy adaptive album-cover colors, edit LBL &amp; WBW
                lyrics, cache tracks offline with preloaded lyrics, and listen together in
                Hyte Music Share rooms.
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            {/* Primary Google Sign-In */}
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingIn}
              className="w-full py-3.5 px-5 rounded-xl bg-primary text-on-primary font-semibold text-sm flex items-center justify-between shadow-lg hover:brightness-105 transition-all cursor-pointer disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5" />
                {firebaseUser && !isGuest
                  ? `Continue as ${firebaseUser.displayName || 'Google User'}`
                  : signingIn
                  ? 'Connecting Google Account...'
                  : 'Sign In with Google to Continue'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>

            {/* Guest Account Option with Clear Limitations */}
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={continueAsGuest}
              className="w-full py-3 px-5 rounded-xl bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-on-surface text-sm font-medium flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <UserCheck className="w-4 h-4 text-secondary" />
                Continue as Guest Account (Limited)
              </span>
              <span className="text-xs text-on-surface-variant">Instant preview</span>
            </motion.button>

            {firebaseUser && !isGuest && (
              <button
                type="button"
                onClick={() => setActiveView('home')}
                className="w-full py-2.5 px-4 rounded-xl bg-primary/15 border border-primary/30 text-primary text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Enter Hyte Music Player
              </button>
            )}
          </div>
        </motion.div>

        {/* Right Column: Device Sync & Account Tier Comparison */}
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5 flex flex-col gap-5"
        >
          {/* Device Cross-Platform Sync Card */}
          <div className="rounded-2xl bg-surface/85 backdrop-blur-xl border border-outline-variant p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Laptop className="w-4 h-4 text-primary" />
                <Smartphone className="w-4 h-4 text-secondary" />
                <h2 className="font-display font-semibold text-sm text-on-surface">
                  Cross-Platform Device Sync
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setStep(step === 'welcome' ? 'sync' : 'welcome')}
                className="text-xs text-primary hover:underline cursor-pointer"
              >
                {step === 'sync' ? 'Done' : 'Pair Device'}
              </button>
            </div>

            <div className="rounded-xl bg-surface-container-high/80 border border-outline-variant p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-on-surface-variant">
                  Active Handoff Code
                </p>
                <p className="font-mono text-xl font-bold text-primary tracking-wider mt-0.5">
                  {devicePairingCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  regeneratePairingCode();
                  showToast('Pairing code refreshed across devices');
                }}
                className="px-3 py-1.5 rounded-lg bg-surface-container-highest border border-outline-variant text-xs font-medium text-on-surface hover:border-primary/40 cursor-pointer"
              >
                New Code
              </button>
            </div>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Sign in with Google on Desktop and Mobile to automatically sync playlists,
              custom WBW/LBL lyrics, and queue position.
            </p>
          </div>

          {/* Guest vs Google Account Comparison */}
          <div className="rounded-2xl bg-surface/85 backdrop-blur-xl border border-outline-variant p-6 space-y-3 flex-1">
            <h2 className="font-display font-semibold text-sm text-on-surface">
              Account Capabilities
            </h2>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <Cloud className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-on-surface">Google Account (Full Access)</p>
                  <p className="text-on-surface-variant">
                    Firebase playlist cloud sync, unlimited offline lyric caching, cloud backup
                    &amp; restore, and Hyte Music Share room hosting.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 pt-2 border-t border-outline-variant">
                <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-on-surface">Guest Account Limitations</p>
                  <p className="text-on-surface-variant">
                    Stream &amp; search YouTube Music freely, but cloud backup is disabled, Share
                    Room hosting is locked, and offline cache is capped at{' '}
                    <span className="font-semibold text-on-surface">
                      {GUEST_OFFLINE_CACHE_LIMIT} tracks
                    </span>
                    .
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 pt-2 border-t border-outline-variant">
                <Radio className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-on-surface">8 Nicknamed Lyric Engines</p>
                  <p className="text-on-surface-variant">
                    Instant automatic matching for both Word-by-Word and Line-by-Line lyrics.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
