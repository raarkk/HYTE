import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BatteryCharging,
  Cloud,
  CloudDownload,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  LogOut,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { APP_THEMES, PLAYER_DESIGNS } from '../data/constants';
import { BatteryMode, PlayerDesignId, ThemeId } from '../types/music';

export const SettingsThemesView: React.FC = () => {
  const {
    firebaseUser,
    isGuest,
    signInWithGoogle,
    signOutAccount,
    setActiveView,
    devicePairingCode,
    regeneratePairingCode,
    themeId,
    setThemeId,
    playerDesignId,
    setPlayerDesignId,
    darkMode,
    setDarkMode,
    adaptiveAlbumColor,
    setAdaptiveAlbumColor,
    batteryMode,
    setBatteryMode,
    osBatterySaverActive,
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
  } = useApp();

  const [newProviderName, setNewProviderName] = useState('');
  const [newProviderWbw, setNewProviderWbw] = useState(true);

  const enabledCount = providers.filter((p) => p.enabled).length;

  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-10 max-w-[1360px] mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
            Settings &amp; Personalization
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
            Blue &amp; Silver native styling, 10 App Designs, 10 Player Designs, Battery Saver,
            Nicknamed Lyric Providers, and Cloud Backup &amp; Export.
          </p>
        </div>

        <button
          type="button"
          onClick={resetPreferences}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-high border border-outline-variant text-xs font-medium text-on-surface hover:border-primary/40 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Defaults</span>
        </button>
      </div>

      {/* Display, Dark Mode & Adaptive Album Color */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-surface/85 border border-outline-variant p-5 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0">
              {darkMode ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="font-display font-semibold text-sm text-on-surface">
                Dark Mode Display
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Switch between nocturnal cinema dark mode and crisp silver daylight.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={darkMode}
            onClick={() => setDarkMode(!darkMode)}
            className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
              darkMode ? 'bg-primary' : 'bg-surface-container-highest border border-outline'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                darkMode ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="rounded-2xl bg-surface/85 border border-outline-variant p-5 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-sm text-on-surface">
                Album-Cover Color Adaptation
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Dynamically shift ambient glow &amp; highlights to match the playing cover art.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={adaptiveAlbumColor}
            onClick={() => setAdaptiveAlbumColor(!adaptiveAlbumColor)}
            className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
              adaptiveAlbumColor
                ? 'bg-primary'
                : 'bg-surface-container-highest border border-outline'
            }`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                adaptiveAlbumColor ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* 10 Full-App Themes */}
      <section className="rounded-2xl bg-surface/85 border border-outline-variant p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Palette className="w-5 h-5 text-primary" />
          <h2 className="font-display font-bold text-base text-on-surface">
            Full-App Design Themes (10 Designs)
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {APP_THEMES.map((theme) => {
            const active = themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => setThemeId(theme.id as ThemeId)}
                className={`text-left p-3 rounded-xl border transition-all cursor-pointer space-y-2.5 ${
                  active
                    ? 'bg-primary/15 border-primary ring-2 ring-primary/30'
                    : 'bg-surface-container-high/60 border-outline-variant hover:border-primary/40'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {theme.swatch.map((hex, i) => (
                    <span
                      key={i}
                      className="w-5 h-5 rounded-full border border-white/20"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                <div>
                  <p className="text-xs font-semibold text-on-surface truncate">{theme.name}</p>
                  <p className="text-[11px] text-on-surface-variant truncate">{theme.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 10 Music Player Designs */}
      <section className="rounded-2xl bg-surface/85 border border-outline-variant p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="w-5 h-5 text-primary" />
          <h2 className="font-display font-bold text-base text-on-surface">
            Music Player Stage Designs (10 Designs)
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PLAYER_DESIGNS.map((design) => {
            const active = playerDesignId === design.id;
            return (
              <button
                key={design.id}
                type="button"
                onClick={() => setPlayerDesignId(design.id as PlayerDesignId)}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer space-y-1 ${
                  active
                    ? 'bg-primary/15 border-primary ring-2 ring-primary/30'
                    : 'bg-surface-container-high/60 border-outline-variant hover:border-primary/40'
                }`}
              >
                <p className="text-xs font-semibold text-on-surface">{design.name}</p>
                <p className="text-[11px] text-on-surface-variant leading-snug">
                  {design.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Battery Saver (3-way option) */}
      <section className="rounded-2xl bg-surface/85 border border-outline-variant p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BatteryCharging className="w-5 h-5 text-primary" />
            <h2 className="font-display font-bold text-base text-on-surface">
              Battery Saver Optimization
            </h2>
          </div>
          {osBatterySaverActive && (
            <span className="text-[11px] font-mono px-2.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
              OS Low Battery Detected
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'auto',
                label: 'Activate When Battery Saver Is On',
                desc: 'Automatically pauses diamond rotation and glass blurs on low battery.',
              },
              {
                id: 'always',
                label: 'Turn On Always',
                desc: 'Keeps motion animations and GPU blur effects off for max battery life.',
              },
              {
                id: 'off',
                label: 'Never',
                desc: 'Always render full spinning diamond geometry and ambient shaders.',
              },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setBatteryMode(opt.id as BatteryMode)}
              className={`text-left p-4 rounded-xl border transition-all cursor-pointer space-y-1 ${
                batteryMode === opt.id
                  ? 'bg-primary/15 border-primary'
                  : 'bg-surface-container-high/60 border-outline-variant hover:border-primary/40'
              }`}
            >
              <p className="text-xs font-semibold text-on-surface">{opt.label}</p>
              <p className="text-[11px] text-on-surface-variant">{opt.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Lyric Providers Manager (Count + Nicknamed Providers + Add Custom) */}
      <section className="rounded-2xl bg-surface/85 border border-outline-variant p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-on-surface">
              Lyric Providers &amp; Connections ({enabledCount} of {providers.length} Active)
            </h2>
            <p className="text-xs text-on-surface-variant">
              Fallback priority order for automatic Word-by-Word (WBW) and Line-by-Line (LBL)
              fetching.
            </p>
          </div>
        </div>

        <div className="divide-y divide-outline-variant rounded-xl border border-outline-variant overflow-hidden bg-surface-container-low">
          {providers.map((prov, idx) => (
            <div
              key={prov.id}
              className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/30 text-primary font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  {prov.code}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-on-surface">{prov.nickname}</p>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-container-high text-primary">
                      {prov.tag}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant truncate">{prov.description}</p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => moveProvider(idx, idx - 1)}
                  disabled={idx === 0}
                  aria-label="Move up"
                  className="p-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveProvider(idx, idx + 1)}
                  disabled={idx === providers.length - 1}
                  aria-label="Move down"
                  className="p-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleProviderEnabled(prov.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    prov.enabled
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-highest text-on-surface-variant'
                  }`}
                >
                  {prov.enabled ? 'Enabled' : 'Paused'}
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Add Custom Nicknamed Provider */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newProviderName.trim()) return;
            addCustomProvider(newProviderName, newProviderWbw);
            setNewProviderName('');
          }}
          className="flex flex-wrap items-center gap-2 pt-1"
        >
          <input
            type="text"
            value={newProviderName}
            onChange={(e) => setNewProviderName(e.target.value)}
            placeholder="Add custom provider nickname (e.g., NovaSync)..."
            className="flex-1 min-w-[220px] px-3.5 py-2 rounded-xl bg-surface-container-high border border-outline-variant text-xs text-on-surface focus:outline-none focus:border-primary/50"
          />
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-container-high border border-outline-variant text-xs text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={newProviderWbw}
              onChange={(e) => setNewProviderWbw(e.target.checked)}
              className="accent-primary"
            />
            <span>Word-by-Word</span>
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Provider</span>
          </button>
        </form>
      </section>

      {/* Backup, Restore, Activity Exports (CSV / PDF) & Account Sync */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-surface/85 border border-outline-variant p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cloud className="w-5 h-5 text-primary" />
              <h2 className="font-display font-bold text-base text-on-surface">
                Backup, Restore &amp; Activity Exports
              </h2>
            </div>
            <span className="text-[11px] font-mono text-on-surface-variant">
              {lastBackupLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void triggerCloudBackup()}
              className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
            >
              <Cloud className="w-4 h-4" />
              <span>Backup to Cloud</span>
            </button>
            <button
              type="button"
              onClick={() => void restoreCloudBackup()}
              className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-surface-container-high border border-outline-variant text-xs font-semibold text-on-surface hover:border-primary/40 cursor-pointer"
            >
              <CloudDownload className="w-4 h-4 text-primary" />
              <span>Restore Backup</span>
            </button>
          </div>

          <div className="pt-2 border-t border-outline-variant space-y-2">
            <p className="text-xs font-semibold text-on-surface">
              Download Data &amp; Activity Logs
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={exportActivityCsv}
                className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-surface-container-high border border-outline-variant text-xs font-medium text-on-surface hover:border-primary/40 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-primary" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={exportActivityPdf}
                className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-surface-container-high border border-outline-variant text-xs font-medium text-on-surface hover:border-primary/40 cursor-pointer"
              >
                <FileText className="w-4 h-4 text-secondary" />
                <span>Export PDF</span>
              </button>
            </div>
            <p className="text-[11px] text-on-surface-variant">
              Offline cached tracks: {Object.keys(offlineCache).length} bundle(s) with preloaded
              lyrics.
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-surface/85 border border-outline-variant p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <h2 className="font-display font-bold text-base text-on-surface">
              Account &amp; Device Pairing
            </h2>
          </div>

          <div className="rounded-xl bg-surface-container-high/70 border border-outline-variant p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-on-surface truncate">
                {firebaseUser && !isGuest
                  ? firebaseUser.displayName || 'Google Account'
                  : 'Guest Account (Limited)'}
              </p>
              <p className="text-xs text-on-surface-variant truncate">
                {firebaseUser && !isGuest
                  ? firebaseUser.email
                  : 'Cloud sync & Share hosting locked · Max 3 offline tracks'}
              </p>
            </div>
            {firebaseUser && !isGuest ? (
              <button
                type="button"
                onClick={() => void signOutAccount()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-highest text-xs font-medium text-on-surface hover:text-rose-400 cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-3.5 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer shrink-0"
              >
                Sign In
              </button>
            )}
          </div>

          <div className="rounded-xl bg-surface-container-high/70 border border-outline-variant p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-on-surface-variant">
                Device Sync Code
              </p>
              <p className="font-mono text-lg font-bold text-primary">{devicePairingCode}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={regeneratePairingCode}
                className="px-3 py-1.5 rounded-lg bg-surface-container-highest border border-outline-variant text-xs font-medium text-on-surface cursor-pointer"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setActiveView('onboarding')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/15 text-primary text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Setup Screen</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
