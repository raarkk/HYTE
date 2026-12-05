import React, { useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  Cast,
  CheckCircle2,
  Cloud,
  CloudDownload,
  Download,
  Fingerprint,
  Heart,
  History,
  Laptop,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Monitor,
  Palette,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Tv,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const AccountView: React.FC = () => {
  const {
    authUser,
    hoProfile,
    userDisplayName,
    userHandle,
    profileAvatarUrl,
    setShowAvatarModal,
    isGuest,
    isOffline,
    isPhoneDevice,
    thisDeviceCode,
    generateNearbyCastCode,
    clearNearbyCastCode,
    connectedNearbyDevice,
    setShowNearbyModal,
    signOutAccount,
    registerDevicePasskey,
    connectedDevices,
    connectedDevicesLoading,
    refreshConnectedDevices,
    removeConnectedDevice,
    authorizeHoCode,
    triggerCloudBackup,
    restoreCloudBackup,
    lastBackupLabel,
    offlineCache,
    offlineAudioIds,
    playlists,
    likedTrackIds,
    setActiveView,
    setLibraryShelf,
  } = useApp();

  const [passkeyLabel, setPasskeyLabel] = useState('');
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyMessage, setPasskeyMessage] = useState<string | null>(null);
  const [hoCodeInput, setHoCodeInput] = useState('');
  const [hoDeviceLabel, setHoDeviceLabel] = useState('');
  const [hoBusy, setHoBusy] = useState(false);
  const [hoMsg, setHoMsg] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const isSignedIn = Boolean((authUser && !isGuest) || hoProfile);
  const downloadedCount = Math.max(
    offlineAudioIds.size,
    Object.values(offlineCache).filter((b) => b.hasOfflineAudio).length
  );

  const handleAddPasskey = async () => {
    setPasskeyBusy(true);
    setPasskeyMessage(null);
    const res = await registerDevicePasskey(passkeyLabel.trim() || undefined);
    setPasskeyBusy(false);
    setPasskeyMessage(
      res.message || (res.ok ? 'Passkey registered for this device.' : 'Could not add passkey.')
    );
    if (res.ok) setPasskeyLabel('');
  };

  const handleAddViaHo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hoCodeInput.trim()) return;
    setHoBusy(true);
    setHoMsg(null);
    const res = await authorizeHoCode(hoCodeInput.trim(), hoDeviceLabel.trim() || undefined);
    setHoBusy(false);
    setHoMsg(res.message);
    if (res.ok) {
      setHoCodeInput('');
      setHoDeviceLabel('');
    }
  };

  const handleRemoveDevice = async (deviceId: string) => {
    setRemovingId(deviceId);
    await removeConnectedDevice(deviceId);
    setRemovingId(null);
  };

  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-10 max-w-[1040px] mx-auto space-y-6">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          data-tv-focusable="true"
          onClick={() => setActiveView(isOffline ? 'library' : 'home')}
          className="dpad-focus inline-flex items-center gap-2 px-3.5 py-2 rounded-xl glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isOffline ? 'Back to Offline Library' : 'Back to Home'}</span>
        </button>

        <span className="text-[11px] font-mono text-on-surface-variant px-2.5 py-1 rounded-lg glass-card">
          /account
        </span>
      </div>

      {/* Profile Identity Hero */}
      <section className="rounded-2xl glass-panel p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-5 min-w-0">
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setShowAvatarModal(true)}
              aria-label="Edit circular profile picture"
              className="dpad-focus relative w-24 h-24 rounded-full bg-white/10 border-2 border-primary/45 flex items-center justify-center text-3xl font-bold text-primary shrink-0 cursor-pointer group overflow-hidden shadow-xl"
            >
              {profileAvatarUrl ? (
                <img
                  src={profileAvatarUrl}
                  alt={userDisplayName}
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                <span>{(userDisplayName[0] || 'R').toUpperCase()}</span>
              )}
              <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1">
                <Camera className="w-5 h-5 text-white" />
                <span className="text-[10px] font-semibold text-white">Adjust</span>
              </span>
            </button>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface truncate">
                  {userDisplayName}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border ${
                    isSignedIn
                      ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-300'
                      : 'bg-white/8 border-outline-variant text-on-surface-variant'
                  }`}
                >
                  {isSignedIn ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {authUser && !isGuest
                      ? authUser.provider === 'passkey'
                        ? 'Passkey Account'
                        : 'Raarkk Account'
                      : hoProfile
                      ? 'HO Synced'
                      : 'Guest Session'}
                  </span>
                </span>
              </div>

              <p className="text-sm text-on-surface-variant truncate">{userHandle}</p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => setShowAvatarModal(true)}
                  className="dpad-focus inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-primary/50 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-primary" />
                  <span>{profileAvatarUrl ? 'Adjust Circle Photo' : 'Add Profile Picture'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isSignedIn ? (
              <button
                type="button"
                data-tv-focusable="true"
                disabled={isOffline}
                onClick={() => void signOutAccount()}
                className="dpad-focus inline-flex items-center gap-2 px-4 py-2.5 rounded-xl glass-card border border-rose-400/30 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 cursor-pointer disabled:opacity-45"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                data-tv-focusable="true"
                disabled={isOffline}
                onClick={() => setActiveView('onboarding')}
                className="dpad-focus inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-45"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In / Create Account</span>
              </button>
            )}
          </div>
        </div>

        {/* Account Summary Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-outline-variant">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              setLibraryShelf('cached');
              setActiveView('library');
            }}
            className="dpad-focus rounded-xl glass-card p-3.5 text-left hover:border-primary/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-on-surface-variant text-xs">
              <span>Offline Audio</span>
              <Download className="w-3.5 h-3.5 text-primary" />
            </div>
            <p className="font-display font-bold text-xl text-on-surface mt-1 tabular-nums">
              {downloadedCount}
            </p>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              setLibraryShelf(null);
              setActiveView('library');
            }}
            className="dpad-focus rounded-xl glass-card p-3.5 text-left hover:border-primary/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-on-surface-variant text-xs">
              <span>Playlists</span>
              <Bookmark className="w-3.5 h-3.5 text-primary" />
            </div>
            <p className="font-display font-bold text-xl text-on-surface mt-1 tabular-nums">
              {playlists.length}
            </p>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              setLibraryShelf('liked');
              setActiveView('library');
            }}
            className="dpad-focus rounded-xl glass-card p-3.5 text-left hover:border-primary/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-on-surface-variant text-xs">
              <span>Liked Songs</span>
              <Heart className="w-3.5 h-3.5 text-primary" />
            </div>
            <p className="font-display font-bold text-xl text-on-surface mt-1 tabular-nums">
              {likedTrackIds.length}
            </p>
          </button>

          <div className="rounded-xl glass-card p-3.5">
            <div className="flex items-center justify-between text-on-surface-variant text-xs">
              <span>Passkeys</span>
              <Fingerprint className="w-3.5 h-3.5 text-primary" />
            </div>
            <p className="font-display font-bold text-xl text-on-surface mt-1 tabular-nums">
              {authUser?.passkeyCount || 0}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Passkeys & Cloud Sync */}
        <section className="rounded-2xl glass-panel p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-4 h-4 text-primary" />
            <h2 className="font-display font-semibold text-base text-on-surface">
              Passkeys &amp; Cloud Sync
            </h2>
          </div>

          {authUser && !isGuest ? (
            <div className="space-y-4">
              <div className="rounded-xl glass-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-on-surface">
                    Device Passkeys (WebAuthn)
                  </p>
                  <span className="text-[11px] text-emerald-300 font-medium tabular-nums">
                    {authUser.passkeyCount || 0} registered
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={passkeyLabel}
                    onChange={(e) => setPasskeyLabel(e.target.value)}
                    placeholder="Passkey label (e.g. Living Room TV)"
                    className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-surface-low border border-outline-variant text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    data-tv-focusable="true"
                    disabled={passkeyBusy || isOffline}
                    onClick={() => void handleAddPasskey()}
                    className="dpad-focus inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    <span>{passkeyBusy ? 'Registering...' : 'Add Passkey'}</span>
                  </button>
                </div>
                {passkeyMessage && <p className="text-[11px] text-primary">{passkeyMessage}</p>}
              </div>

              <div className="rounded-xl glass-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-on-surface">Cloud Profile Backup</p>
                  <p className="text-[11px] text-on-surface-variant">Last sync: {lastBackupLabel}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    disabled={isOffline}
                    onClick={() => void triggerCloudBackup()}
                    className="dpad-focus inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-45"
                  >
                    <CloudDownload className="w-3.5 h-3.5" />
                    <span>Sync Now</span>
                  </button>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    disabled={isOffline}
                    onClick={() => void restoreCloudBackup()}
                    className="dpad-focus inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-card text-xs font-medium text-on-surface cursor-pointer disabled:opacity-45"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl glass-card p-5 space-y-3">
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Sign in with a Username &amp; Password to unlock unlimited offline downloads,
                device Passkeys, and cross-device cloud backup.
              </p>
              <button
                type="button"
                data-tv-focusable="true"
                disabled={isOffline}
                onClick={() => setActiveView('onboarding')}
                className="dpad-focus inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-45"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Go to Sign In</span>
              </button>
            </div>
          )}
        </section>

        {/* Connected Device & Nearby Casting */}
        <section className="rounded-2xl glass-panel p-6 space-y-4">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <Laptop className="w-4 h-4 text-primary" />
              <h2 className="font-display font-semibold text-base text-on-surface">
                Connected Device &amp; Casting
              </h2>
            </div>
            {authUser && !isGuest && (
              <button
                type="button"
                disabled={connectedDevicesLoading || isOffline}
                onClick={() => void refreshConnectedDevices()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass-card text-[11px] font-medium text-on-surface-variant hover:text-on-surface cursor-pointer disabled:opacity-45"
              >
                <RefreshCw
                  className={`w-3 h-3 ${connectedDevicesLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            )}
          </div>

          {authUser && !isGuest && (
            <div className="rounded-xl glass-card p-4 space-y-3">
              {connectedDevices.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  {connectedDevicesLoading
                    ? 'Loading connected devices...'
                    : 'No connected devices recorded yet.'}
                </p>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {connectedDevices.map((dev) => {
                    const DevIcon =
                      dev.deviceType === 'tv'
                        ? Tv
                        : dev.deviceType === 'phone'
                        ? Smartphone
                        : Monitor;
                    return (
                      <div
                        key={dev.deviceId}
                        className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <DevIcon className="w-4 h-4 text-primary shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-on-surface truncate">
                              {dev.name}
                              {dev.isCurrent ? ' (This Device)' : ''}
                            </p>
                            <p className="text-[11px] text-on-surface-variant truncate">
                              {dev.method === 'ho'
                                ? 'HO Paired'
                                : dev.method === 'passkey'
                                ? 'Passkey'
                                : 'Session'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          data-tv-focusable="true"
                          disabled={removingId === dev.deviceId || isOffline}
                          onClick={() => void handleRemoveDevice(dev.deviceId)}
                          className="dpad-focus inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/12 border border-rose-400/30 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer disabled:opacity-45 shrink-0"
                        >
                          {removingId === dev.deviceId ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Trash2 className="w-3 h-3" />
                          )}
                          <span>Remove</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <form
                onSubmit={handleAddViaHo}
                className="pt-2.5 border-t border-outline-variant flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={hoCodeInput}
                  onChange={(e) => setHoCodeInput(e.target.value.toUpperCase())}
                  placeholder="HO-XXXX"
                  className="w-28 px-2.5 py-1.5 rounded-lg bg-surface-low border border-outline-variant font-mono text-xs font-bold text-on-surface uppercase focus:outline-none focus:border-primary"
                />
                <input
                  type="text"
                  value={hoDeviceLabel}
                  onChange={(e) => setHoDeviceLabel(e.target.value)}
                  placeholder="Device name (optional)"
                  className="flex-1 min-w-[130px] px-2.5 py-1.5 rounded-lg bg-surface-low border border-outline-variant text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={hoBusy || !hoCodeInput.trim() || isOffline}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-45"
                >
                  <Plus className="w-3 h-3" />
                  <span>{hoBusy ? 'Adding...' : 'Add via HO'}</span>
                </button>
              </form>
              {hoMsg && <p className="text-[11px] text-primary">{hoMsg}</p>}
            </div>
          )}

          <div className="rounded-xl glass-card p-4 space-y-3">
            {!isPhoneDevice && (
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
                <div className="flex items-center gap-2.5">
                  <Monitor className="w-4 h-4 text-primary shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-on-surface">This Receiver Screen</p>
                    <p className="text-[11px] text-on-surface-variant">
                      {thisDeviceCode
                        ? 'Enter this temporary Cast code on your phone (valid 3 min)'
                        : 'Cast code is hidden until another device connects or you generate one'}
                    </p>
                  </div>
                </div>
                {thisDeviceCode ? (
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-lg font-bold text-primary tracking-[0.2em] tabular-nums">
                      {thisDeviceCode}
                    </span>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => void clearNearbyCastCode()}
                      className="dpad-focus px-2.5 py-1 rounded-lg bg-white/10 text-[11px] text-on-surface-variant hover:text-on-surface cursor-pointer"
                    >
                      Hide
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-tv-focusable="true"
                    disabled={isOffline}
                    onClick={() => void generateNearbyCastCode()}
                    className="dpad-focus px-3 py-1.5 rounded-lg glass-card border border-primary/35 text-xs font-semibold text-primary hover:bg-white/10 cursor-pointer disabled:opacity-45"
                  >
                    Generate Cast Code
                  </button>
                )}
              </div>
            )}

            {connectedNearbyDevice && (
              <div className="flex items-center gap-2 text-xs text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Connected to {connectedNearbyDevice.name}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-tv-focusable="true"
                disabled={isOffline}
                onClick={() => setShowNearbyModal(true)}
                className="dpad-focus inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-card border border-primary/35 text-xs font-semibold text-primary hover:bg-white/10 cursor-pointer disabled:opacity-45"
              >
                <Cast className="w-3.5 h-3.5" />
                <span>Cast / Find Nearby Devices</span>
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setActiveView('settings')}
                className="dpad-focus inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-primary" />
                <span>Settings &amp; Connected Device</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setActiveView('settings')}
              className="dpad-focus flex items-center gap-2 p-3 rounded-xl glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer"
            >
              <Palette className="w-4 h-4 text-primary" />
              <span>Themes &amp; Fonts</span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setActiveView('changelogs')}
              className="dpad-focus flex items-center gap-2 p-3 rounded-xl glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer"
            >
              <History className="w-4 h-4 text-primary" />
              <span>/changelogs</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
