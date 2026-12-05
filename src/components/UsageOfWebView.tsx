import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  Cast,
  CloudDownload,
  Compass,
  Disc3,
  Keyboard,
  Laptop,
  ListMusic,
  Radio,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Subtitles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface FeatureGuideItem {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  tips: string[];
  icon: React.ReactNode;
  actionLabel?: string;
  requiresOnline?: boolean;
  onAction?: () => void;
}

export const UsageOfWebView: React.FC = () => {
  const {
    isOffline,
    setActiveView,
    setShowSearchModal,
    setShowFullscreenPlayer,
    setLibraryShelf,
    setShowNearbyModal,
    currentTrack,
  } = useApp();

  const quickSteps = [
    {
      step: '01',
      title: 'Discover or Search Instantly',
      body: 'Browse regional charts and your personalized mixes on Home, or open Search and pause for 350ms to look up songs, artists, albums, playlists, or lyric lines.',
    },
    {
      step: '02',
      title: 'Play with Live Lyrics & Effects',
      body: 'Tap the bottom player bar (or album art on mobile) to open the Fullscreen Player with LBL / WBW lyrics, translations, romanization, spinning song geometry, and live YouTube track details.',
    },
    {
      step: '03',
      title: 'Save Offline or Import Playlists',
      body: 'Download individual songs or entire playlists in Library for offline listening, or paste any public Spotify or YouTube playlist link to import tracks directly.',
    },
    {
      step: '04',
      title: 'Sync & Link Multiple Devices',
      body: 'Sign in with a username or passkey, manage connected hardware in Settings -> Connected Device, authorize new screens with Add Device via HO, or cast to a nearby TV.',
    },
  ];

  const featureGuides: FeatureGuideItem[] = [
    {
      id: 'home-discovery',
      title: 'Home Charts, Mixes & Dynamic Vignette',
      subtitle: 'Regional Trends · Personalized Mixes · Album Color Glow',
      description:
        'Explore live regional charts tailored to your country code alongside personalized mixes built from your recent listening history. Hovering or viewing album covers tints the left and right edges of the screen to match each artwork.',
      tips: [
        'Use the top country badge on Home to switch chart regions at any time.',
        'Adaptive Album Colors apply across icons, glass surfaces, and highlights.',
      ],
      icon: <Compass className="w-4 h-4 text-primary" />,
      actionLabel: 'Open Home',
      requiresOnline: true,
      onAction: () => setActiveView('home'),
    },
    {
      id: 'instant-search',
      title: 'Fast 350ms Search & Lyric Lookup',
      subtitle: 'Tracks · Artists · Albums · Lyric Snippets',
      description:
        'Press Cmd/Ctrl + K or open Search from the navigation bar. Searching begins automatically 350ms after you pause typing, and the Lyrics tab matches partial phrases directly to songs.',
      tips: [
        'Clear all characters or tap the X button anytime to reset results cleanly.',
        'Click an artist result or player artist link to open their discography.',
      ],
      icon: <Search className="w-4 h-4 text-primary" />,
      actionLabel: 'Open Search',
      requiresOnline: true,
      onAction: () => setShowSearchModal(true),
    },
    {
      id: 'fullscreen-player',
      title: 'Music Player, Spinning Geometry & YouTube Details',
      subtitle: 'Mobile Cover-to-Lyrics Tap · Song Effects · Video Stats',
      description:
        'Each track gets deterministic spinning geometric shapes behind the cover art and BPM-matched visual effects (Beat Pulse, Aurora Silk, Prism Sweep, Specular Sheen, Ambient Bokeh). Open the "..." menu on the player for YouTube Data API v3 details including exact Video ID, views, likes, upload date, duration, and description.',
      tips: [
        'On Mobile, tap the album artwork inside the player to toggle cleanly into fullscreen blurred lyrics.',
        'YouTube views and likes refresh automatically without reloading the page.',
      ],
      icon: <Disc3 className="w-4 h-4 text-primary" />,
      actionLabel: currentTrack ? 'Open Player' : undefined,
      onAction: currentTrack ? () => setShowFullscreenPlayer(true) : undefined,
    },
    {
      id: 'lyrics-engine',
      title: 'WBW, LBL, Translations, Romanization & Sync Studio',
      subtitle: 'Enhanced LRC · Multi-Tag Word Timing · Custom Offset',
      description:
        'Switch between focused Line-by-Line (LBL) and 60fps Word-by-Word (WBW) sweep. Automatic translations render in [square brackets] beneath each line, Japanese and Korean lyrics support word romanization, and Lyrics Sync Studio lets you search LRCLIB or tap Spacebar to timestamp custom .LRC / Enhanced LRC files.',
      tips: [
        'Supports <mm:ss.xx>, {mm:ss.xx}, and [mm:ss.xx] enhanced timing tags and pause markers.',
        'Fine-tune the global Lyric Sync Offset in Settings -> Playback & Lyrics.',
      ],
      icon: <Subtitles className="w-4 h-4 text-primary" />,
      actionLabel: 'Open Sync Studio',
      requiresOnline: true,
      onAction: () => setActiveView('studio'),
    },
    {
      id: 'offline-playlists',
      title: 'Offline Library & Spotify / YouTube Playlist Import',
      subtitle: 'PWA Cached Audio · Playlist URL Importer · Zero-Swap Matching',
      description:
        'Download tracks or playlists locally into browser storage so playback keeps working offline. Paste a public Spotify or YouTube playlist/album URL inside Library to import the full tracklist and optionally cache its audio.',
      tips: [
        'Downloads lock to the exact matched audio asset so offline songs do not swap to covers or remixes.',
        'When offline, navigation highlights Library and Settings automatically.',
      ],
      icon: <CloudDownload className="w-4 h-4 text-primary" />,
      actionLabel: 'Open Library',
      onAction: () => {
        setLibraryShelf('cached');
        setActiveView('library');
      },
    },
    {
      id: 'connected-devices',
      title: 'Connected Device, HO Pairing & Cloud Sync',
      subtitle: 'Device List · Add via HO-XXXX · Remove Access · Cross-Device Queue',
      description:
        'Signing in synchronizes your library, playlists, history, search, preferences, and active song/queue across devices. Visit Settings -> Connected Device (or Account) to view every linked phone, browser, or TV, remove old devices immediately, or approve a new screen with Add Device via HO.',
      tips: [
        'On a TV or new browser, open Sign In Easy with HO to display a 4-character HO-XXXX code.',
        'Enter that code on an already signed-in device under Connected Device to link it without typing passwords.',
      ],
      icon: <Laptop className="w-4 h-4 text-primary" />,
      actionLabel: 'Manage Devices',
      onAction: () => setActiveView('settings'),
    },
    {
      id: 'share-and-cast',
      title: 'Raarkk Share Rooms & Nearby TV Casting',
      subtitle: 'Synchronized Listening Rooms · Local Wireless Mirror',
      description:
        'Create or join a Raarkk Share room to listen together with synced playback state and queue updates, or open Nearby Cast to mirror the player queue to another TV or computer on your account/network.',
      tips: [
        'Use the Cast button in the player or top bar to connect or disconnect nearby receivers.',
      ],
      icon: <Radio className="w-4 h-4 text-primary" />,
      actionLabel: 'Open Raarkk Share',
      requiresOnline: true,
      onAction: () => setActiveView('share'),
    },
    {
      id: 'queue-and-themes',
      title: 'Smart Queue, Themes, Fonts & Power Modes',
      subtitle: 'Dynamic Queue · Expressive Typography · Battery Saver',
      description:
        'Keep charts clean while building an Autoplay Similar queue for continuous listening. Customize themes, fonts, and song-reactive effects in Settings, or toggle Performance / Battery Saver mode to simplify animations on low-power hardware.',
      tips: [
        'Open Account to view synced stats, activity exports (CSV/PDF), or backup snapshots.',
      ],
      icon: <SlidersHorizontal className="w-4 h-4 text-primary" />,
      actionLabel: 'Open Settings',
      onAction: () => setActiveView('settings'),
    },
  ];

  const shortcuts = [
    ['Cmd / Ctrl + K', 'Open Search overlay anywhere'],
    ['4-Way D-Pad Arrows', 'Navigate cards, lists, and player controls on TV'],
    ['Enter / D-Pad Center', 'Play track or activate selected button'],
    ['Esc / TV Back', 'Close modal overlays or step back'],
    ['Spacebar (Sync Studio)', 'Stamp exact timestamp on current lyric line'],
    ['Tap Artwork (Mobile Player)', 'Switch between Cover View and Blurred Lyrics'],
  ];

  return (
    <div className="px-4 sm:px-6 lg:px-10 pt-5 sm:pt-7 pb-12 max-w-[1040px] mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView('settings')}
            className="dpad-focus inline-flex items-center gap-2 px-3.5 py-2 rounded-xl glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Settings</span>
          </button>
          {!isOffline && (
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setActiveView('home')}
              className="dpad-focus px-3.5 py-2 rounded-xl glass-card text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              Home
            </button>
          )}
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/8 border border-outline-variant text-[11px] font-mono text-primary">
          <BookOpen className="w-3.5 h-3.5" />
          <span>/usageofweb</span>
        </span>
      </div>

      <header className="rounded-2xl glass-panel p-6 sm:p-8 space-y-3 border border-outline-variant">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-primary">
          <Sparkles className="w-4 h-4" />
          <span>Website Walkthrough &amp; Feature Reference</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
          How to Use Raarkk Music
        </h1>
        <p className="text-xs sm:text-sm text-on-surface-variant max-w-2xl leading-relaxed">
          Everything inside Raarkk — from fast search, live word-by-word lyrics, and spinning song
          visuals to offline audio caching, Spotify/YouTube playlist imports, and Connected Device
          pairing via HO.
        </p>

        <div className="pt-2 flex flex-wrap items-center gap-2">
          {!isOffline && (
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setShowSearchModal(true)}
              className="dpad-focus inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search Music</span>
            </button>
          )}
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              setLibraryShelf('playlists');
              setActiveView('library');
            }}
            className="dpad-focus inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer"
          >
            <ListMusic className="w-3.5 h-3.5" />
            <span>Import Playlist</span>
          </button>
          {!isOffline && (
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setShowNearbyModal(true)}
              className="dpad-focus inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer"
            >
              <Cast className="w-3.5 h-3.5" />
              <span>Cast to Nearby Device</span>
            </button>
          )}
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView('settings')}
            className="dpad-focus inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Connected Devices &amp; Settings</span>
          </button>
        </div>
      </header>

      {/* Quick Start 4-Step Workflow */}
      <section aria-label="Quick Start Workflow" className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-lg font-bold text-on-surface">
            Quick Start Guide
          </h2>
          <span className="text-xs text-on-surface-variant font-mono">4 Steps</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {quickSteps.map((item) => (
            <div
              key={item.step}
              className="rounded-2xl glass-card p-5 border border-outline-variant space-y-2.5 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <span className="inline-block font-mono text-[11px] font-bold text-primary tabular-nums">
                  STEP {item.step}
                </span>
                <h3 className="font-display text-sm font-bold text-on-surface">{item.title}</h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Complete App Features Breakdown */}
      <section aria-label="Features in Raarkk Music" className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-lg font-bold text-on-surface">
            Features Included in the App
          </h2>
          <span className="text-xs text-on-surface-variant font-mono">
            {featureGuides.length} Modules
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {featureGuides.map((feature) => {
            const disabled = Boolean(feature.requiresOnline && isOffline);
            return (
              <article
                key={feature.id}
                className="rounded-2xl glass-card p-5 border border-outline-variant flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-white/8 border border-outline-variant flex items-center justify-center shrink-0 mt-0.5">
                        {feature.icon}
                      </div>
                      <div className="space-y-0.5">
                        <h3 className="font-display text-base font-bold text-on-surface">
                          {feature.title}
                        </h3>
                        <p className="text-[11px] font-mono text-primary/85">{feature.subtitle}</p>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    {feature.description}
                  </p>

                  <ul className="space-y-1.5 pt-1">
                    {feature.tips.map((tip) => (
                      <li
                        key={tip}
                        className="flex items-start gap-2 text-[11px] text-on-surface/85 leading-relaxed"
                      >
                        <span className="text-primary font-bold mt-0.5">·</span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {feature.actionLabel && feature.onAction && (
                  <div className="pt-2 border-t border-outline-variant/60 flex items-center justify-between">
                    <span className="text-[11px] text-on-surface-variant">
                      {disabled ? 'Available when online' : 'Jump directly to section'}
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      data-tv-focusable="true"
                      onClick={feature.onAction}
                      className="dpad-focus inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/16 border border-outline-variant text-xs font-medium text-on-surface cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <span>{feature.actionLabel}</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Keyboard & TV D-Pad Reference */}
      <section aria-label="Keyboard and TV Shortcuts" className="rounded-2xl glass-card p-5 border border-outline-variant space-y-3">
        <div className="flex items-center gap-2">
          <Keyboard className="w-4 h-4 text-primary" />
          <h2 className="font-display text-base font-bold text-on-surface">
            Keyboard, Mobile &amp; Smart TV D-Pad Controls
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {shortcuts.map(([keyLabel, desc]) => (
            <div
              key={keyLabel}
              className="p-3 rounded-xl bg-white/5 border border-outline-variant/70 flex items-center justify-between gap-3"
            >
              <span className="text-xs text-on-surface-variant">{desc}</span>
              <kbd className="px-2.5 py-1 rounded-lg bg-black/40 border border-outline-variant font-mono text-[11px] text-primary shrink-0">
                {keyLabel}
              </kbd>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
