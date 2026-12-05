import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Laptop,
  Lock,
  Radio,
  RefreshCw,
  Smartphone,
  Sparkles,
  User,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GUEST_OFFLINE_CACHE_LIMIT } from '../utils/offlineCache';
import { RaarkkLogo } from './HyteLogo';

export const OnboardingView: React.FC = () => {
  const {
    authUser,
    hoProfile,
    isGuest,
    signInWithUsername,
    signUpWithUsername,
    signInWithPasskey,
    continueAsGuest,
    hoSignInCode,
    refreshHoSignInCode,
    profileAvatarUrl,
    setShowAvatarModal,
    setActiveView,
    openLegalPage,
  } = useApp();

  const [signingIn, setSigningIn] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [accountMode, setAccountMode] = useState<'signin' | 'signup'>('signin');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [authFeedback, setAuthFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!hoSignInCode) {
      void refreshHoSignInCode();
    }
  }, [hoSignInCode, refreshHoSignInCode]);

  const handleUsernameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthFeedback(null);
    setSigningIn(true);
    const result =
      accountMode === 'signin'
        ? await signInWithUsername(usernameInput.trim(), passwordInput)
        : await signUpWithUsername(
            usernameInput.trim(),
            passwordInput,
            displayNameInput.trim() || undefined
          );
    setSigningIn(false);
    if (!result.ok && result.message) {
      setAuthFeedback(result.message);
    }
  };

  const handlePasskeySignIn = async () => {
    setAuthFeedback(null);
    setPasskeyLoading(true);
    const res = await signInWithPasskey(usernameInput.trim() || undefined);
    setPasskeyLoading(false);
    if (!res.ok && res.message) {
      setAuthFeedback(res.message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 relative overflow-hidden">
      <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Sign-In Card — Username + Password, Passkey, Guest */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-7 rounded-2xl glass-panel p-7 sm:p-9 shadow-2xl flex flex-col justify-between space-y-6"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl glass-card flex items-center justify-center text-primary">
                  <RaarkkLogo className="w-6 h-6" />
                </div>
                <div>
                  <p className="font-display font-bold text-xl tracking-tight text-on-surface flex items-baseline gap-1.5">
                    <span>Raarkk</span>
                    <span className="font-mono text-xs font-medium text-primary/80 tracking-wide">
                      {'{Alpha}'}
                    </span>
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    Black &amp; Silver Cinema · Regional Charts &amp; Live Lyrics
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowAvatarModal(true)}
                className="dpad-focus flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full glass-card border border-outline-variant hover:border-primary/50 cursor-pointer shrink-0"
              >
                <span className="w-8 h-8 rounded-full overflow-hidden bg-white/10 border border-outline-variant flex items-center justify-center shrink-0">
                  {profileAvatarUrl ? (
                    <img
                      src={profileAvatarUrl}
                      alt="Profile avatar"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-3.5 h-3.5 text-primary" />
                  )}
                </span>
                <span className="text-[11px] font-semibold text-on-surface">
                  {profileAvatarUrl ? 'Adjust Photo' : 'Profile Photo'}
                </span>
              </button>
            </div>

            <div className="space-y-2 pt-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-primary">
                <Sparkles className="w-3.5 h-3.5" />
                Welcome to Raarkk
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-on-surface leading-tight">
                Full-Length Music, Synced Across TV, PC &amp; Phone.
              </h1>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Sign in with a simple Username &amp; Password, unlock with a device Passkey, pair via
                HO, or start immediately as a Guest.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Sign In / Create Account Switcher */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-black/35 border border-outline-variant w-fit">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => {
                  setAuthFeedback(null);
                  setAccountMode('signin');
                }}
                className={`dpad-focus px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  accountMode === 'signin'
                    ? 'bg-on-surface text-background'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => {
                  setAuthFeedback(null);
                  setAccountMode('signup');
                }}
                className={`dpad-focus px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  accountMode === 'signup'
                    ? 'bg-on-surface text-background'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Create Username
              </button>
            </div>

            {/* Username & Password Form */}
            <form onSubmit={handleUsernameSubmit} className="space-y-2.5">
              {accountMode === 'signup' && (
                <input
                  type="text"
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  placeholder="Display name (optional, e.g. Mio)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
              )}
              <div className="relative">
                <User className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  minLength={2}
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Username (letters, numbers, _ or -)"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  autoComplete={accountMode === 'signin' ? 'current-password' : 'new-password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Password (min. 4 characters)"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {authFeedback && (
                <div className="space-y-1.5">
                  <p className="text-xs text-rose-400">{authFeedback}</p>
                  {accountMode === 'signin' && authFeedback.includes('No account found') && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMode('signup');
                        setAuthFeedback(null);
                      }}
                      className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Switch to Create Username with &ldquo;{usernameInput.trim()}&rdquo; →
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  data-tv-focusable="true"
                  disabled={signingIn || passkeyLoading}
                  className="dpad-focus w-full py-3 px-4 rounded-xl bg-on-surface text-background font-semibold text-sm flex items-center justify-between shadow-lg hover:opacity-95 transition-all cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {signingIn
                      ? 'Please wait...'
                      : accountMode === 'signin'
                      ? 'Sign In'
                      : 'Create Account'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  data-tv-focusable="true"
                  disabled={signingIn || passkeyLoading}
                  onClick={() => void handlePasskeySignIn()}
                  className="dpad-focus w-full py-3 px-4 rounded-xl glass-card border border-primary/35 text-primary font-semibold text-sm flex items-center justify-center gap-2 hover:bg-white/10 transition-all cursor-pointer disabled:opacity-60"
                >
                  <Fingerprint className="w-4 h-4" />
                  <span>{passkeyLoading ? 'Verifying Passkey...' : 'Sign in with Passkey'}</span>
                </motion.button>
              </div>
            </form>

            {/* Guest Account Option */}
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              data-tv-focusable="true"
              onClick={continueAsGuest}
              className="dpad-focus w-full py-3 px-5 rounded-xl glass-card text-on-surface text-sm font-medium flex items-center justify-between hover:border-outline transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <UserCheck className="w-4 h-4 text-primary" />
                Continue as Guest (Limited)
              </span>
              <span className="text-xs text-on-surface-variant">Instant access</span>
            </motion.button>

            {(authUser || hoProfile) && !isGuest && (
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setActiveView('home')}
                className="dpad-focus w-full py-2.5 px-4 rounded-xl bg-white/10 border border-outline text-primary text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Enter Raarkk as {authUser?.displayName || hoProfile?.displayName || 'User'}
              </button>
            )}

            <div className="flex items-center gap-4 pt-1 text-[11px] text-on-surface-variant">
              <button
                type="button"
                onClick={() => openLegalPage('privacy')}
                className="hover:text-on-surface underline cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => openLegalPage('terms')}
                className="hover:text-on-surface underline cursor-pointer"
              >
                Terms of Service
              </button>
            </div>
          </div>
        </motion.div>

        {/* Right Column: Sign In Easy with HO + Account Capabilities */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.06 }}
          className="lg:col-span-5 flex flex-col gap-5"
        >
          {/* Sign In Easy with HO */}
          <div className="rounded-2xl glass-panel p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Laptop className="w-4 h-4 text-primary" />
                <Smartphone className="w-4 h-4 text-primary/80" />
                <h2 className="font-display font-semibold text-sm text-on-surface">
                  Sign In Easy with HO
                </h2>
              </div>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => void refreshHoSignInCode()}
                className="dpad-focus inline-flex items-center gap-1 text-xs text-primary hover:underline cursor-pointer rounded px-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span>New Code</span>
              </button>
            </div>

            <div className="rounded-xl glass-card p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-on-surface-variant">
                  HO Pairing Code
                </p>
                <p className="font-mono text-2xl font-bold text-primary tracking-wider mt-0.5 tabular-nums">
                  {hoSignInCode || 'Generating...'}
                </p>
              </div>
              <span className="text-[11px] text-on-surface-variant text-right max-w-[120px]">
                Waiting for Connect with HO
              </span>
            </div>

            <p className="text-xs text-on-surface-variant leading-relaxed">
              Already signed in on another device? Open{' '}
              <span className="font-semibold text-on-surface">Settings → Connect with HO</span> on
              that device and enter this code to sign in here automatically.
            </p>
          </div>

          {/* Account Capabilities */}
          <div className="rounded-2xl glass-panel p-6 space-y-3 flex-1">
            <h2 className="font-display font-semibold text-sm text-on-surface">
              Raarkk Features
            </h2>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <Cloud className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-on-surface">
                    Username, Passkeys &amp; Cloud Sync
                  </p>
                  <p className="text-on-surface-variant">
                    Register biometric/device Passkeys inside Settings, import Spotify or YouTube
                    playlist URLs, and host real-time Raarkk Share rooms.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 pt-2 border-t border-outline-variant">
                <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-on-surface">Guest &amp; Offline PWA Mode</p>
                  <p className="text-on-surface-variant">
                    Stream regional charts and save songs offline; guest cache is capped at{' '}
                    <span className="font-semibold text-on-surface">
                      {GUEST_OFFLINE_CACHE_LIMIT} tracks
                    </span>
                    .
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 pt-2 border-t border-outline-variant">
                <Radio className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-on-surface">
                    8 Lyric Engines, Translations &amp; TV Fonts
                  </p>
                  <p className="text-on-surface-variant">
                    Smooth LBL/WBW lyrics with inline English translations, Hangul/CJK TV fallbacks,
                    and album-reactive visuals.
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
