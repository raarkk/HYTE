import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Camera,
  CheckCircle2,
  Cloud,
  CloudDownload,
  Cpu,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  HardDrive,
  HelpCircle,
  History,
  Info,
  Keyboard,
  Laptop,
  Link2,
  Loader2,
  LogOut,
  Monitor,
  Palette,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  Tv,
  Type,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { APP_FONTS, APP_THEMES } from '../data/constants';
import { AppFontId, BatteryMode, ThemeId } from '../types/music';
import { PWAInstallButton } from './PWAInstallButton';
import { matchesHorrorSearchTrigger, pickNoEscapeStaticPhrase } from '../utils/noEscapeGlitch';

type SettingsSectionId =
  | 'playback'
  | 'shortcuts'
  | 'appearance'
  | 'overlay'
  | 'security'
  | 'ho'
  | 'providers'
  | 'storage'
  | 'legal'
  | 'about'
  | 'docs'
  | 'support';

export const SettingsThemesView: React.FC = () => {
  const {
    authUser,
    hoProfile,
    userDisplayName,
    userHandle,
    profileAvatarUrl,
    setShowAvatarModal,
    isGuest,
    signOutAccount,
    registerDevicePasskey,
    connectedDevices,
    connectedDevicesLoading,
    refreshConnectedDevices,
    removeConnectedDevice,
    isOffline,
    setActiveView,
    setLibraryShelf,
    openLegalPage,
    authorizeHoCode,
    themeId,
    setThemeId,
    appFontId,
    setAppFontId,
    autoSongEffects,
    setAutoSongEffects,
    showTranslatedLyrics,
    setShowTranslatedLyrics,
    darkMode,
    setDarkMode,
    adaptiveAlbumColor,
    setAdaptiveAlbumColor,
    performanceMode,
    setPerformanceMode,
    autoplaySimilar,
    setAutoplaySimilar,
    batteryMode,
    setBatteryMode,
    osBatterySaverActive,
    lyricOffset,
    adjustLyricOffset,
    providers,
    toggleProviderEnabled,
    moveProvider,
    addCustomProvider,
    lastBackupLabel,
    triggerCloudBackup,
    restoreCloudBackup,
    exportActivityCsv,
    exportActivityPdf,
    resetPreferences,
    offlineCache,
    noEscapeActive,
    activateNoEscape,
    deactivateNoEscape,
    noEscapeGlitchTick,
  } = useApp();

  const [activeSection, setActiveSection] = useState<SettingsSectionId>('playback');
  const [settingsSearch, setSettingsSearch] = useState('');
  const [hoCodeInput, setHoCodeInput] = useState('');
  const [hoDeviceLabelInput, setHoDeviceLabelInput] = useState('');
  const [hoStatusMessage, setHoStatusMessage] = useState<string | null>(null);
  const [hoSubmitting, setHoSubmitting] = useState(false);
  const [removingDeviceId, setRemovingDeviceId] = useState<string | null>(null);
  const [passkeyLabel, setPasskeyLabel] = useState('');
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyMessage, setPasskeyMessage] = useState<string | null>(null);
  const [newProviderName, setNewProviderName] = useState('');
  const [newProviderWbw, setNewProviderWbw] = useState(true);

  const navGroups: Array<{
    group: string;
    items: Array<{
      id: SettingsSectionId;
      label: string;
      keywords: string;
      icon: React.ReactNode;
    }>;
  }> = [
    {
      group: 'Player',
      items: [
        {
          id: 'playback',
          label: 'Playback',
          keywords: 'autoplay random queue lyric offset latency delay translation',
          icon: <PlayCircle className="w-4 h-4" />,
        },
        {
          id: 'shortcuts',
          label: 'Shortcuts',
          keywords: 'tv dpad remote keyboard spacebar escape',
          icon: <Keyboard className="w-4 h-4" />,
        },
      ],
    },
    {
      group: 'Interface',
      items: [
        {
          id: 'appearance',
          label: 'Appearance',
          keywords: 'theme black silver dark mode album tint font effects shape translation',
          icon: <Palette className="w-4 h-4" />,
        },
        {
          id: 'overlay',
          label: 'Overlay & TV',
          keywords: 'performance mode tv optimization battery blur',
          icon: <Cpu className="w-4 h-4" />,
        },
      ],
    },
    {
      group: 'Integrations',
      items: [
        {
          id: 'security',
          label: 'Connected Device',
          keywords: 'connected device devices remove add ho pairing username password passkey webauthn profile',
          icon: <Laptop className="w-4 h-4" />,
        },
        {
          id: 'ho',
          label: 'Connect with HO',
          keywords: 'ho code device pairing sign in easy',
          icon: <Link2 className="w-4 h-4" />,
        },
        {
          id: 'providers',
          label: 'Lyric Providers',
          keywords: 'unison lyrica musicbrainz ovh lyricdisplay airlyrics mio leonora echovault',
          icon: <Sparkles className="w-4 h-4" />,
        },
      ],
    },
    {
      group: 'Application',
      items: [
        {
          id: 'storage',
          label: 'Cache & Storage',
          keywords: 'offline pwa install downloaded backup restore csv pdf export reset',
          icon: <HardDrive className="w-4 h-4" />,
        },
        {
          id: 'legal',
          label: 'Privacy & Terms',
          keywords: 'privacypage termspage privacy policy terms of service',
          icon: <Shield className="w-4 h-4" />,
        },
        {
          id: 'about',
          label: 'About & Changelogs',
          keywords: 'raarkk version changelogs release notes',
          icon: <Info className="w-4 h-4" />,
        },
      ],
    },
    {
      group: 'Help',
      items: [
        {
          id: 'docs',
          label: '/usageofweb',
          keywords: 'usageofweb usage docs guide features lrc sync studio nearby mirror offline',
          icon: <BookOpen className="w-4 h-4" />,
        },
        {
          id: 'support',
          label: 'Support',
          keywords: 'help contact report',
          icon: <HelpCircle className="w-4 h-4" />,
        },
      ],
    },
  ];

  const q = settingsSearch.trim().toLowerCase();
  const filteredNavGroups = useMemo(() => {
    if (!q) return navGroups;
    return navGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) => item.label.toLowerCase().includes(q) || item.keywords.includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const handleAuthorizeHo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hoCodeInput.trim()) return;
    setHoSubmitting(true);
    const res = await authorizeHoCode(hoCodeInput.trim(), hoDeviceLabelInput.trim() || undefined);
    setHoSubmitting(false);
    setHoStatusMessage(res.message);
    if (res.ok) {
      setHoCodeInput('');
      setHoDeviceLabelInput('');
    }
  };

  const handleRemoveDevice = async (deviceId: string) => {
    setRemovingDeviceId(deviceId);
    await removeConnectedDevice(deviceId);
    setRemovingDeviceId(null);
  };

  const handleRegisterPasskey = async () => {
    setPasskeyBusy(true);
    setPasskeyMessage(null);
    const res = await registerDevicePasskey(passkeyLabel.trim() || undefined);
    setPasskeyBusy(false);
    setPasskeyMessage(
      res.message || (res.ok ? 'Passkey registered on this device.' : 'Could not register passkey.')
    );
    if (res.ok) setPasskeyLabel('');
  };

  const isSignedIn = Boolean((authUser && !isGuest) || hoProfile);
  const enabledCount = providers.filter((p) => p.enabled).length;

  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-8 max-w-[1280px] mx-auto">
      <div className="rounded-2xl glass-panel overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[76vh] shadow-2xl">
        {/* Left Navigation Sidebar */}
        <aside className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r border-outline-variant bg-black/25 p-4 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={settingsSearch}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  const trig = matchesHorrorSearchTrigger(nextVal);
                  if (trig === 'enter') {
                    setSettingsSearch('');
                    activateNoEscape();
                    return;
                  }
                  if (trig === 'exit' && noEscapeActive) {
                    setSettingsSearch('');
                    deactivateNoEscape();
                    return;
                  }
                  setSettingsSearch(nextVal);
                }}
                placeholder={
                  noEscapeActive
                    ? pickNoEscapeStaticPhrase(noEscapeGlitchTick)
                    : 'Search settings...'
                }
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-white/5 border border-outline-variant text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary/50"
              />
              {settingsSearch && (
                <button
                  type="button"
                  onClick={() => setSettingsSearch('')}
                  aria-label="Clear settings search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>

            <nav aria-label="Settings Categories" className="space-y-4">
              {filteredNavGroups.map((group) => (
                <div key={group.group} className="space-y-1">
                  <p className="px-2.5 text-[11px] font-medium text-on-surface-variant">
                    {group.group}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const active = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-tv-focusable="true"
                          onClick={() => {
                            if (item.id === 'docs') {
                              setActiveView('usageofweb');
                              return;
                            }
                            setActiveSection(item.id);
                          }}
                          className={`dpad-focus w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer text-left ${
                            active
                              ? 'bg-white/12 text-on-surface border border-outline-variant'
                              : 'text-on-surface-variant hover:text-on-surface hover:bg-white/5'
                          }`}
                        >
                          {item.icon}
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </div>

          {/* Bottom User Profile Footer */}
          <div className="pt-3 border-t border-outline-variant flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowAvatarModal(true)}
                title="Change & adjust circular profile picture"
                aria-label="Change profile picture"
                className="relative w-9 h-9 rounded-full bg-white/10 border border-outline-variant flex items-center justify-center text-xs font-bold text-on-surface shrink-0 cursor-pointer group overflow-visible"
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
                <span className="absolute inset-0 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera className="w-3.5 h-3.5 text-white" />
                </span>
                {isSignedIn && (
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-zinc-950" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isOffline) setActiveView('onboarding');
                }}
                className="min-w-0 text-left cursor-pointer group"
              >
                <p className="text-xs font-semibold text-on-surface truncate group-hover:text-primary">
                  {userDisplayName}
                </p>
                <p className="text-[11px] text-on-surface-variant truncate">{userHandle}</p>
              </button>
            </div>

            {isSignedIn ? (
              <button
                type="button"
                onClick={() => void signOutAccount()}
                title="Sign Out"
                aria-label="Sign Out"
                className="p-2 rounded-lg text-on-surface-variant hover:text-rose-400 hover:bg-white/5 cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isOffline}
                onClick={() => setActiveView('onboarding')}
                className="px-2.5 py-1 rounded-lg bg-on-surface text-background text-[11px] font-semibold cursor-pointer shrink-0 disabled:opacity-40"
              >
                Sign In
              </button>
            )}
          </div>
        </aside>

        {/* Right Detail Panel */}
        <section className="md:col-span-8 lg:col-span-9 p-6 sm:p-8 space-y-6 overflow-y-auto max-h-[82vh]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-on-surface">
                {navGroups.flatMap((g) => g.items).find((i) => i.id === activeSection)?.label ||
                  'Settings'}
              </h1>
              <p className="text-xs text-on-surface-variant mt-1">
                {activeSection === 'playback' &&
                  'Queue behavior, smart song matching, and lyric timing offset.'}
                {activeSection === 'shortcuts' &&
                  'TV 4-Way D-Pad remote keys and desktop keyboard navigation.'}
                {activeSection === 'appearance' &&
                  'Black & Silver theming, custom app fonts, album color reaction, and song effects.'}
                {activeSection === 'overlay' &&
                  'TV & low-power Performance Mode plus battery optimization.'}
                {activeSection === 'security' &&
                  'Username identity and WebAuthn biometric Passkey management.'}
                {activeSection === 'ho' &&
                  'Approve another device using its Sign In Easy with HO code.'}
                {activeSection === 'providers' &&
                  'Manage all 8 lyric engines including Lyrica, Unison, and lyrics.ovh + MusicBrainz.'}
                {activeSection === 'storage' &&
                  'PWA install, offline preloaded cache, Cloud backup, and CSV/PDF activity logs.'}
                {activeSection === 'legal' &&
                  'Read the Raarkk Privacy Policy and Terms of Service.'}
                {activeSection === 'about' &&
                  'Application build information, updates, and /changelogs.'}
                {activeSection === 'docs' &&
                  'Quick tips for Sync Studio, Nearby Device Mirroring, and LBL/WBW Timing.'}
                {activeSection === 'support' && 'Troubleshooting playback, lyrics, or HO pairing.'}
              </p>
            </div>

            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setActiveView(isOffline ? 'library' : 'home')}
              aria-label="Close Settings"
              className="dpad-focus p-2 rounded-xl text-on-surface-variant hover:text-on-surface hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Section: Playback */}
          {activeSection === 'playback' && (
            <div className="rounded-2xl glass-card divide-y divide-outline-variant overflow-hidden">
              <div className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-on-surface">Autoplay similar tracks</p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Automatically choose fitting songs matching the active track when your queue
                    advances.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoplaySimilar}
                  onClick={() => setAutoplaySimilar(!autoplaySimilar)}
                  className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                    autoplaySimilar ? 'bg-on-surface' : 'bg-white/10 border border-outline-variant'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full shadow transition-transform ${
                      autoplaySimilar ? 'translate-x-5 bg-background' : 'translate-x-0 bg-slate-300'
                    }`}
                  />
                </button>
              </div>

              <div className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    Translate Non-English Lyrics
                  </p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Display English translations inside compact [brackets] beneath active lines.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showTranslatedLyrics}
                  onClick={() => setShowTranslatedLyrics(!showTranslatedLyrics)}
                  className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                    showTranslatedLyrics
                      ? 'bg-on-surface'
                      : 'bg-white/10 border border-outline-variant'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full shadow transition-transform ${
                      showTranslatedLyrics
                        ? 'translate-x-5 bg-background'
                        : 'translate-x-0 bg-slate-300'
                    }`}
                  />
                </button>
              </div>

              <div className="p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    Lyric Sync Offset (Solves 1s YouTube Delay)
                  </p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Default is -1.00s so Worker-synced LBL and WBW lyrics align cleanly on TV and
                    PC.
                  </p>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-black/30 border border-outline-variant p-1">
                  <button
                    type="button"
                    onClick={() => adjustLyricOffset(-0.25)}
                    className="px-3 py-1 rounded-lg hover:bg-white/10 text-xs font-mono text-on-surface cursor-pointer"
                  >
                    -0.25s
                  </button>
                  <span className="font-mono text-xs font-bold text-primary px-2 tabular-nums">
                    {lyricOffset > 0 ? `+${lyricOffset.toFixed(2)}s` : `${lyricOffset.toFixed(2)}s`}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustLyricOffset(0.25)}
                    className="px-3 py-1 rounded-lg hover:bg-white/10 text-xs font-mono text-on-surface cursor-pointer"
                  >
                    +0.25s
                  </button>
                </div>
              </div>

              <div className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-on-surface">Reset all preferences</p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Restore Black &amp; Silver defaults, custom font, lyric providers, and timing
                    offset.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetPreferences}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-xs font-semibold text-on-surface hover:bg-white/15 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}

          {/* Section: Shortcuts */}
          {activeSection === 'shortcuts' && (
            <div className="rounded-2xl glass-card divide-y divide-outline-variant">
              {[
                ['4-Way TV D-Pad (Up / Down / Left / Right)', 'Move spatial focus across cards & controls'],
                ['D-Pad Center / Enter', 'Activate focused track, artist, or button'],
                ['TV Back / Escape', 'Close modal or return to Home screen'],
                ['Cmd / Ctrl + K', 'Open instant Search overlay'],
                ['Spacebar (Sync Studio)', 'Stamp exact timestamp onto selected lyric line'],
              ].map(([keyLabel, desc]) => (
                <div key={keyLabel} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-on-surface-variant">{desc}</span>
                  <kbd className="px-2.5 py-1 rounded-lg bg-black/40 border border-outline-variant font-mono text-[11px] text-primary">
                    {keyLabel}
                  </kbd>
                </div>
              ))}
            </div>
          )}

          {/* Section: Appearance */}
          {activeSection === 'appearance' && (
            <div className="space-y-5">
              <div className="rounded-2xl glass-card divide-y divide-outline-variant">
                <div className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-on-surface">Dark Mode</p>
                    <p className="text-xs text-on-surface-variant">
                      Black &amp; Silver night aesthetic (default) or bright Silver Daylight.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={darkMode}
                    onClick={() => setDarkMode(!darkMode)}
                    className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                      darkMode ? 'bg-on-surface' : 'bg-white/10 border border-outline-variant'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full shadow transition-transform ${
                        darkMode ? 'translate-x-5 bg-background' : 'translate-x-0 bg-slate-300'
                      }`}
                    />
                  </button>
                </div>

                <div className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-on-surface">
                      Adaptive Album-Cover App &amp; Icon Colors
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      Adapts icons, highlights, and subtle frosted tint to the active album cover.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={adaptiveAlbumColor}
                    onClick={() => setAdaptiveAlbumColor(!adaptiveAlbumColor)}
                    className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                      adaptiveAlbumColor
                        ? 'bg-on-surface'
                        : 'bg-white/10 border border-outline-variant'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full shadow transition-transform ${
                        adaptiveAlbumColor
                          ? 'translate-x-5 bg-background'
                          : 'translate-x-0 bg-slate-300'
                      }`}
                    />
                  </button>
                </div>

                <div className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-on-surface">
                      Auto Song Effects, Spinning Shapes &amp; Fonts
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      Automatically matches spinning backdrop geometry, lighting effects, and
                      expressive typography to each song.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoSongEffects}
                    onClick={() => setAutoSongEffects(!autoSongEffects)}
                    className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                      autoSongEffects
                        ? 'bg-on-surface'
                        : 'bg-white/10 border border-outline-variant'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full shadow transition-transform ${
                        autoSongEffects
                          ? 'translate-x-5 bg-background'
                          : 'translate-x-0 bg-slate-300'
                      }`}
                    />
                  </button>
                </div>

                <div className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-on-surface">
                      Translate Non-English Lyrics
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      Automatically displays subtle English translations in [brackets] below active
                      non-English lyrics.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showTranslatedLyrics}
                    onClick={() => setShowTranslatedLyrics(!showTranslatedLyrics)}
                    className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                      showTranslatedLyrics
                        ? 'bg-on-surface'
                        : 'bg-white/10 border border-outline-variant'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full shadow transition-transform ${
                        showTranslatedLyrics
                          ? 'translate-x-5 bg-background'
                          : 'translate-x-0 bg-slate-300'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <h2 className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5 text-primary" />
                  <span>Global App Font (CJK &amp; TV Hangul Safe)</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {APP_FONTS.map((font) => (
                    <button
                      key={font.id}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => setAppFontId(font.id as AppFontId)}
                      className={`dpad-focus text-left p-3.5 rounded-xl border transition-all cursor-pointer space-y-1 ${
                        appFontId === font.id
                          ? 'bg-white/12 border-primary'
                          : 'glass-card hover:border-outline'
                      }`}
                    >
                      <p
                        className="text-sm font-bold text-on-surface truncate"
                        style={{ fontFamily: font.displayStack }}
                      >
                        {font.name} · 한글 가사
                      </p>
                      <p className="text-[11px] text-on-surface-variant truncate">{font.subtitle}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <h2 className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider">
                  App Themes
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {APP_THEMES.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => setThemeId(theme.id as ThemeId)}
                      className={`dpad-focus text-left p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
                        themeId === theme.id
                          ? 'bg-white/12 border-primary'
                          : 'glass-card hover:border-outline'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        {theme.swatch.map((hex, i) => (
                          <span
                            key={i}
                            className="w-4 h-4 rounded-full border border-white/25"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-on-surface truncate">{theme.name}</p>
                        <p className="text-[11px] text-on-surface-variant truncate">
                          {theme.subtitle}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Section: Overlay & TV Performance Mode */}
          {activeSection === 'overlay' && (
            <div className="space-y-4">
              <div className="rounded-2xl glass-card p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    TV / Low-Power Performance Mode
                  </p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Disables expensive GPU backdrop-blur shaders, ambient floating orbs, and
                    smooth scroll inertia for ultra-snappy TV and set-top box performance.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={performanceMode}
                  onClick={() => setPerformanceMode(!performanceMode)}
                  className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                    performanceMode ? 'bg-on-surface' : 'bg-white/10 border border-outline-variant'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full shadow transition-transform ${
                      performanceMode ? 'translate-x-5 bg-background' : 'translate-x-0 bg-slate-300'
                    }`}
                  />
                </button>
              </div>

              <div className="rounded-2xl glass-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-on-surface">Battery Saver Policy</p>
                  {osBatterySaverActive && (
                    <span className="text-[11px] font-mono text-amber-300">
                      OS Low Battery Active
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      ['auto', 'Auto (Follow OS)', 'Strips heavy animations on low battery'],
                      ['always', 'Always On', 'Minimal animations all the time'],
                      ['off', 'Off', 'Full animations when plugged in'],
                    ] as const
                  ).map(([id, title, desc]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setBatteryMode(id as BatteryMode)}
                      className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                        batteryMode === id
                          ? 'bg-white/12 border-primary'
                          : 'bg-black/25 border-outline-variant hover:border-outline'
                      }`}
                    >
                      <p className="text-xs font-semibold text-on-surface">{title}</p>
                      <p className="text-[11px] text-on-surface-variant mt-0.5">{desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Section: Connected Device */}
          {activeSection === 'security' && (
            <div className="space-y-4">
              {/* Connected Devices List + Add Device via HO + Remove */}
              <div className="rounded-2xl glass-card p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-base text-on-surface">
                      Connected Device
                    </h2>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Devices currently signed in to{' '}
                      <span className="font-semibold text-on-surface">{userDisplayName}</span>.
                      Add a TV or browser via HO code, or remove any device to revoke its access.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    disabled={connectedDevicesLoading || isOffline || !authUser || isGuest}
                    onClick={() => void refreshConnectedDevices()}
                    className="dpad-focus inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/8 border border-outline-variant text-xs font-medium text-on-surface hover:bg-white/14 cursor-pointer disabled:opacity-45"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${connectedDevicesLoading ? 'animate-spin' : ''}`}
                    />
                    <span>Refresh</span>
                  </button>
                </div>

                {authUser && !isGuest ? (
                  <>
                    {connectedDevices.length === 0 ? (
                      <div className="rounded-xl bg-black/25 border border-outline-variant p-4 text-xs text-on-surface-variant">
                        {connectedDevicesLoading
                          ? 'Loading connected devices...'
                          : 'No active devices recorded yet. Refresh or sign in with HO below.'}
                      </div>
                    ) : (
                      <div className="divide-y divide-outline-variant rounded-xl bg-black/20 border border-outline-variant overflow-hidden">
                        {connectedDevices.map((dev) => {
                          const DevIcon =
                            dev.deviceType === 'tv'
                              ? Tv
                              : dev.deviceType === 'phone'
                              ? Smartphone
                              : Monitor;
                          const methodLabel =
                            dev.method === 'ho'
                              ? 'HO Paired'
                              : dev.method === 'passkey'
                              ? 'Passkey'
                              : 'Account Session';
                          const seenDate = new Date(dev.lastSeenAt || dev.connectedAt);
                          const seenText = Number.isNaN(seenDate.getTime())
                            ? 'Recently active'
                            : seenDate.toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              });
                          const isRemoving = removingDeviceId === dev.deviceId;
                          return (
                            <div
                              key={dev.deviceId}
                              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-lg bg-white/8 border border-outline-variant flex items-center justify-center text-primary shrink-0">
                                  <DevIcon className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-on-surface truncate">
                                    {dev.name}
                                    {dev.isCurrent ? ' (This Device)' : ''}
                                  </p>
                                  <p className="text-[11px] text-on-surface-variant truncate">
                                    {methodLabel} · Active {seenText}
                                  </p>
                                </div>
                              </div>

                              <button
                                type="button"
                                data-tv-focusable="true"
                                disabled={isRemoving || isOffline}
                                onClick={() => void handleRemoveDevice(dev.deviceId)}
                                className="dpad-focus inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/12 border border-rose-400/30 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer disabled:opacity-45 shrink-0"
                              >
                                {isRemoving ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                                <span>Remove</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Add Device via HO */}
                    <form
                      onSubmit={handleAuthorizeHo}
                      className="pt-3 border-t border-outline-variant space-y-3"
                    >
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-on-surface">Add Device via HO</p>
                        <p className="text-[11px] text-on-surface-variant">
                          Enter the <code className="text-primary">HO-XXXX</code> code displayed on
                          your TV, phone, or secondary browser to connect and list it here.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={hoCodeInput}
                          onChange={(e) => setHoCodeInput(e.target.value.toUpperCase())}
                          placeholder="HO-4821"
                          className="w-36 px-3.5 py-2 rounded-xl bg-surface-low border border-outline-variant font-mono text-xs font-bold tracking-wider text-on-surface uppercase focus:outline-none focus:border-primary"
                        />
                        <input
                          type="text"
                          value={hoDeviceLabelInput}
                          onChange={(e) => setHoDeviceLabelInput(e.target.value)}
                          placeholder="Device name (optional, e.g. Living Room TV)"
                          className="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl bg-surface-low border border-outline-variant text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                        />
                        <button
                          type="submit"
                          disabled={hoSubmitting || !hoCodeInput.trim() || isOffline}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{hoSubmitting ? 'Adding...' : 'Add Device via HO'}</span>
                        </button>
                      </div>
                      {hoStatusMessage && (
                        <p className="text-xs text-primary flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{hoStatusMessage}</span>
                        </p>
                      )}
                    </form>
                  </>
                ) : (
                  <div className="pt-2 border-t border-outline-variant flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-on-surface-variant">
                      Sign in with a Username or Passkey account to manage connected devices and
                      pair new screens via HO.
                    </p>
                    <button
                      type="button"
                      disabled={isOffline}
                      onClick={() => setActiveView('onboarding')}
                      className="px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-40"
                    >
                      Open Account Sign-In
                    </button>
                  </div>
                )}
              </div>

              {/* Circular Profile Picture Card */}
              <div className="rounded-2xl glass-card p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => setShowAvatarModal(true)}
                    className="dpad-focus relative w-16 h-16 rounded-full bg-white/10 border-2 border-primary/45 flex items-center justify-center text-xl font-bold text-on-surface shrink-0 overflow-hidden cursor-pointer group"
                  >
                    {profileAvatarUrl ? (
                      <img
                        src={profileAvatarUrl}
                        alt={userDisplayName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{(userDisplayName[0] || 'R').toUpperCase()}</span>
                    )}
                    <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Camera className="w-5 h-5 text-white" />
                    </span>
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-on-surface">Profile Picture</p>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Pick any image and drag or zoom inside the circle to frame your avatar.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => setShowAvatarModal(true)}
                  className="dpad-focus inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{profileAvatarUrl ? 'Adjust / Change Photo' : 'Upload Circle Photo'}</span>
                </button>
              </div>

              {/* Hardware WebAuthn Passkeys */}
              <div className="rounded-2xl glass-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-on-surface">
                      {authUser && !isGuest
                        ? `Signed in as @${authUser.username}`
                        : hoProfile
                        ? `HO Paired as ${hoProfile.displayName}`
                        : 'Guest Session (Local Only)'}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Register a hardware WebAuthn Passkey for one-tap sign-in on trusted devices.
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-white/10 border border-outline-variant text-xs font-mono text-primary tabular-nums">
                    {authUser?.passkeyCount || 0} Passkey{(authUser?.passkeyCount || 0) === 1 ? '' : 's'}
                  </span>
                </div>

                {authUser && !isGuest && (
                  <div className="space-y-3 pt-2 border-t border-outline-variant">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-on-surface-variant">
                        Device Passkey Label (Optional)
                      </span>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <input
                          type="text"
                          value={passkeyLabel}
                          onChange={(e) => setPasskeyLabel(e.target.value)}
                          placeholder="Living Room MacBook / Phone"
                          className="flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl bg-surface-low border border-outline-variant text-xs text-on-surface focus:outline-none focus:border-primary"
                        />
                        <button
                          type="button"
                          disabled={passkeyBusy || isOffline}
                          onClick={() => void handleRegisterPasskey()}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Fingerprint className="w-4 h-4" />
                          <span>
                            {passkeyBusy ? 'Waiting for Passkey...' : 'Register Passkey on This Device'}
                          </span>
                        </button>
                      </div>
                    </label>
                    {passkeyMessage && (
                      <p className="text-xs text-primary flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{passkeyMessage}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section: Connect with HO */}
          {activeSection === 'ho' && (
            <div className="rounded-2xl glass-card p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="font-display font-bold text-base text-on-surface">
                  Connect with HO
                </h2>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Enter the <code className="text-primary">HO-XXXX</code> code shown under
                  &ldquo;Sign In Easy with HO&rdquo; on your TV or other device to sign that device
                  in as{' '}
                  <span className="font-semibold text-on-surface">{userDisplayName}</span> and add
                  it to Connected Device.
                </p>
              </div>

              <form onSubmit={handleAuthorizeHo} className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={hoCodeInput}
                  onChange={(e) => setHoCodeInput(e.target.value.toUpperCase())}
                  placeholder="HO-4821"
                  className="w-36 px-3.5 py-2.5 rounded-xl bg-surface-low border border-outline-variant font-mono text-sm font-bold tracking-wider text-on-surface uppercase focus:outline-none focus:border-primary"
                />
                <input
                  type="text"
                  value={hoDeviceLabelInput}
                  onChange={(e) => setHoDeviceLabelInput(e.target.value)}
                  placeholder="Device name (optional)"
                  className="flex-1 min-w-[160px] px-3.5 py-2.5 rounded-xl bg-surface-low border border-outline-variant text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={hoSubmitting || !hoCodeInput.trim() || isOffline}
                  className="px-5 py-2.5 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {hoSubmitting ? 'Connecting...' : 'Authorize Device'}
                </button>
              </form>

              {hoStatusMessage && (
                <p className="text-xs text-primary flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{hoStatusMessage}</span>
                </p>
              )}
            </div>
          )}

          {/* Section: Lyric Providers */}
          {activeSection === 'providers' && (
            <div className="space-y-4">
              <div className="rounded-2xl glass-card divide-y divide-outline-variant overflow-hidden">
                {providers.map((prov, idx) => (
                  <div
                    key={prov.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-white/10 border border-outline-variant text-primary font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {prov.code}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-on-surface truncate">
                          {prov.nickname}
                          {prov.maintainer ? ` — ${prov.maintainer}` : ''}
                        </p>
                        <p className="text-xs text-on-surface-variant truncate">{prov.description}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveProvider(idx, idx - 1)}
                        disabled={idx === 0}
                        aria-label="Move up"
                        className="p-1.5 rounded-lg glass-card text-on-surface-variant hover:text-on-surface disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveProvider(idx, idx + 1)}
                        disabled={idx === providers.length - 1}
                        aria-label="Move down"
                        className="p-1.5 rounded-lg glass-card text-on-surface-variant hover:text-on-surface disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleProviderEnabled(prov.id)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          prov.enabled
                            ? 'bg-on-surface text-background'
                            : 'bg-white/10 text-on-surface-variant'
                        }`}
                      >
                        {prov.enabled ? 'Enabled' : 'Paused'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-xs text-on-surface-variant">
                {enabledCount} of {providers.length} lyric engines active.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newProviderName.trim()) return;
                  addCustomProvider(newProviderName, newProviderWbw);
                  setNewProviderName('');
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={newProviderName}
                  onChange={(e) => setNewProviderName(e.target.value)}
                  placeholder="Add custom lyric provider..."
                  className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl glass-card text-xs text-on-surface focus:outline-none"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-card text-xs text-on-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newProviderWbw}
                    onChange={(e) => setNewProviderWbw(e.target.checked)}
                    className="accent-primary"
                  />
                  <span>Studio WBW</span>
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Provider</span>
                </button>
              </form>
            </div>
          )}

          {/* Section: Cache & Storage + PWA */}
          {activeSection === 'storage' && (
            <div className="rounded-2xl glass-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-outline-variant">
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    Install Raarkk PWA for Offline Cache
                  </p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Precaches the Raarkk UI, fonts, and spinning effects. When offline, access is
                    scoped to Settings, Downloaded Songs, Cached, and Downloaded Playlists.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <PWAInstallButton />
                  <button
                    type="button"
                    onClick={() => {
                      setLibraryShelf('cached');
                      setActiveView('library');
                    }}
                    className="px-3 py-1.5 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-outline cursor-pointer"
                  >
                    Open Offline Library
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    Raarkk Cloud Backup &amp; Restore
                  </p>
                  <p className="text-xs text-on-surface-variant">{lastBackupLabel}</p>
                </div>
                <span className="text-xs font-mono text-primary tabular-nums">
                  {Object.keys(offlineCache).length} cached
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={isOffline}
                  onClick={() => void triggerCloudBackup()}
                  className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-45"
                >
                  <Cloud className="w-4 h-4" />
                  <span>Backup to Cloud</span>
                </button>
                <button
                  type="button"
                  disabled={isOffline}
                  onClick={() => void restoreCloudBackup()}
                  className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl glass-card text-xs font-semibold text-on-surface cursor-pointer disabled:opacity-45"
                >
                  <CloudDownload className="w-4 h-4" />
                  <span>Restore Backup</span>
                </button>
                <button
                  type="button"
                  onClick={exportActivityCsv}
                  className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl glass-card text-xs font-medium text-on-surface cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Export Activity CSV</span>
                </button>
                <button
                  type="button"
                  onClick={exportActivityPdf}
                  className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl glass-card text-xs font-medium text-on-surface cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Export Activity PDF</span>
                </button>
              </div>
            </div>
          )}

          {/* Section: Privacy & Terms */}
          {activeSection === 'legal' && (
            <div className="rounded-2xl glass-card divide-y divide-outline-variant">
              <div className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-on-surface">Privacy Policy</p>
                  <p className="text-xs text-on-surface-variant">
                    Open dedicated /privacypage explaining Username accounts, Passkeys, Cloud sync,
                    and HO codes.
                  </p>
                </div>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => openLegalPage('privacy')}
                  className="dpad-focus px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer shrink-0"
                >
                  Open /privacypage
                </button>
              </div>

              <div className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-on-surface">Terms of Service</p>
                  <p className="text-xs text-on-surface-variant">
                    Open dedicated /termspage covering streaming sources, playlist URL imports, and
                    custom .LRC rights.
                  </p>
                </div>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => openLegalPage('terms')}
                  className="dpad-focus px-4 py-2 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-outline cursor-pointer shrink-0"
                >
                  Open /termspage
                </button>
              </div>
            </div>
          )}

          {/* Section: About / Changelogs / UsageOfWeb / Support */}
          {(activeSection === 'about' ||
            activeSection === 'docs' ||
            activeSection === 'support') && (
            <div className="rounded-2xl glass-card p-6 space-y-4 text-xs text-on-surface-variant leading-relaxed">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-on-surface">Raarkk Music Platform</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => setActiveView('usageofweb')}
                    className="dpad-focus inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Open /usageofweb</span>
                  </button>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => setActiveView('changelogs')}
                    className="dpad-focus inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-card text-xs font-semibold text-on-surface cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Open /changelogs</span>
                  </button>
                </div>
              </div>
              <p>
                Open <code className="text-primary">/usageofweb</code> anytime for the full interactive
                walkthrough of how to use Raarkk Music across Desktop, Mobile, and TV — covering
                search, synchronized WBW/LBL lyrics, offline downloads, playlist imports, and HO pairing.
              </p>

              <div className="rounded-xl border border-amber-500/25 bg-black/35 p-3.5 text-[11px] font-mono text-zinc-400 space-y-1">
                <p className="text-amber-400 font-semibold">
                  {noEscapeActive
                    ? 'SIGNAL-BREACH // KEEP LISTENING'
                    : 'SYS-NOTICE // SIGNAL DIAGNOSTICS'}
                </p>
                <p>
                  {noEscapeActive
                    ? 'The realm you have entered is not welcomed. Enter x5 or /escape to leave.'
                    : 'Do not pair unfamiliar code HO-9B16 or unnamed Cast receivers. Route anomalies log to /void and /404.'}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
