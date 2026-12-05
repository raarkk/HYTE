import React from 'react';
import { ArrowLeft, CheckCircle2, History, Skull, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { corruptCrazinessText } from '../utils/noEscapeGlitch';

interface ChangelogRelease {
  version: string;
  date: string;
  title: string;
  items: string[];
}

const RELEASES: ChangelogRelease[] = [
  {
    version: 'v3.2.0',
    date: 'Latest Release',
    title: 'Frosted Glass Player, Spinning Song Geometry, Passkeys & PWA Offline Mode',
    items: [
      'Replaced legacy Stage Designs with a unified Frosted Glass Album Cover player backdrop.',
      'Added deterministic spinning geometric shapes behind album art paired with song-reactive lighting effects and expressive fonts (toggleable in Settings).',
      'Added top "..." Track Details modal displaying live Likes, Dislikes, description, artist link, and offline download controls.',
      'Switched sign-in to simple Username + Password, WebAuthn Passkeys, Guest, and Sign In Easy with HO (removed email verification & YouTube account sync).',
      'Added public Spotify & YouTube Playlist Link importer in Library with per-playlist Offline Download toggles.',
      'Added PWA Precaching and scoped Offline Mode restricted cleanly to Settings, Downloaded Songs, Cached, and Downloaded Playlists.',
    ],
  },
  {
    version: 'v3.1.0',
    date: 'Lyric & Visual Update',
    title: 'Video-Matched LBL, Smooth 60fps WBW, Bracket Translations & TV Korean Fonts',
    items: [
      'Restored Line-by-Line (LBL) as the default playback view with distance blur/opacity focus and a quick toggle to 60fps Word-by-Word (WBW) sweep.',
      'Added automatic English translations rendered in compact [brackets] beneath non-English lyric lines.',
      'Bundled Hangul and CJK fallback font stacks so Korean and Japanese characters render cleanly on Smart TVs instead of missing boxes.',
      'Adapted app-wide icons, accents, and subtle frosted glass tint dynamically to the playing album cover palette.',
      'Simplified the Home top bar to icon-only Share, LSS, OPS, Cast, compact country code, and 4-digit monitor code.',
    ],
  },
  {
    version: 'v3.0.0',
    date: 'Discovery & Studio Update',
    title: 'Auto-Search by Lyrics, LRCLIB Custom Studio Search & Smart Queue Fix',
    items: [
      'Added 3-second idle auto-search in the Search overlay plus a dedicated Lyrics tab showing matching lyric snippets.',
      'Added custom song name Search LRCLIB directly inside Lyrics Sync Studio alongside Enhanced LRC paste/drop support.',
      'Fixed clicking an Artist in the Music Player so it resolves exact artist profiles instead of unrelated regional matches.',
      'Fixed Your Mixes rapid churn and separated regional charts from the active playback queue using smart track similarity.',
    ],
  },
];

const NO_ESCAPE_RELEASES: ChangelogRelease[] = [
  {
    version: 'v0.0.0-HELL',
    date: 'ETERNAL',
    title: 'The realm you have entered is not welcomed.',
    items: [
      'The realm you have entered is not welcomed. You are here to suffer with agony. And obey what he says.',
      'Keep Listening. Stopping the track will not close the door behind you.',
      "Don't stop. Every beat draws the crimson closer to the screen edge.",
      'You have no escape — unless you strike Enter five times or name /escape.',
    ],
  },
  {
    version: 'SIGNAL-9B16',
    date: 'CORRUPTED',
    title: 'Listen to the message of hell',
    items: [
      'Unnamed receivers inside Cast now answer directly from this realm.',
      'Hidden frequencies preserved at /void, /echo, and /confession.',
      'Last warning whispered beneath every glitched chorus.',
    ],
  },
];

export const ChangelogsView: React.FC = () => {
  const { isOffline, setActiveView, noEscapeActive, noEscapeGlitchTick } = useApp();

  if (noEscapeActive) {
    return (
      <div className="px-4 sm:px-6 lg:px-10 pt-5 sm:pt-7 pb-12 max-w-[960px] mx-auto space-y-6 relative font-mono">
        {/* Heavy crimson corner splatters */}
        <svg
          aria-hidden="true"
          viewBox="0 0 220 140"
          className="no-escape-blood pointer-events-none fixed top-6 right-6 w-48 sm:w-64 opacity-85 z-20"
          fill="none"
        >
          <path d="M210 10 C174 12, 152 38, 166 56 C178 72, 148 92, 174 102 C196 110, 212 72, 210 38 Z" fill="#7f1d1d" />
          <path d="M174 96 L172 138 C172 142, 177 142, 177 138 Z" fill="#dc2626" />
          <circle cx="116" cy="36" r="5" fill="#dc2626" />
        </svg>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setActiveView('settings')}
              className="dpad-focus inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-red-900/70 bg-black/80 text-xs font-medium text-zinc-200 hover:border-red-500 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-red-500" />
              <span>Keep Listening</span>
            </button>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-950/50 border border-red-800/70 text-[11px] font-mono text-red-400">
            <Skull className="w-3.5 h-3.5" />
            <span>/noescape // changelogs</span>
          </span>
        </div>

        <header className="rounded-2xl bg-black/95 p-6 sm:p-8 space-y-3 border border-red-900/75 shadow-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-red-500 uppercase tracking-widest">
            <Skull className="w-4 h-4" />
            <span>Forbidden Ledger</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white leading-snug">
            The realm you have entered is not welcomed. You are here to suffer with agony. And obey what he says.
          </h1>
          <p className="text-xs text-red-400">
            {corruptCrazinessText(
              'Keep Listening. Don’t stop. Listen to the message of hell.',
              'clog-sub',
              noEscapeGlitchTick,
              'medium'
            )}
          </p>
        </header>

        <div className="space-y-4">
          {NO_ESCAPE_RELEASES.map((release) => (
            <article
              key={release.version}
              className="rounded-2xl bg-black/90 p-6 space-y-4 border border-red-900/60"
            >
              <div className="border-b border-red-950 pb-3 space-y-0.5">
                <span className="text-[11px] font-bold text-red-500 uppercase tracking-wider">
                  {release.version} · {release.date}
                </span>
                <h2 className="text-lg font-bold text-white">
                  {corruptCrazinessText(release.title, release.version, noEscapeGlitchTick, 'subtle')}
                </h2>
              </div>

              <ul className="space-y-2.5">
                {release.items.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-300 leading-relaxed"
                  >
                    <Skull className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 lg:px-10 pt-5 sm:pt-7 pb-12 max-w-[960px] mx-auto space-y-6">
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
          <History className="w-3.5 h-3.5" />
          <span>/changelogs</span>
        </span>
      </div>

      <header className="rounded-2xl glass-panel p-6 sm:p-8 space-y-2 border border-outline-variant">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-primary">
          <Sparkles className="w-4 h-4" />
          <span>Raarkk Release History</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
          Changelogs &amp; Platform Updates
        </h1>
        <p className="text-xs sm:text-sm text-on-surface-variant">
          Every visual, lyric engine, offline PWA, and player improvement shipped to Raarkk.
        </p>
      </header>

      <div className="space-y-4">
        {RELEASES.map((release) => (
          <article
            key={release.version}
            className="rounded-2xl glass-card p-6 space-y-4 border border-outline-variant"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
              <div className="space-y-0.5">
                <span className="text-[11px] font-mono font-bold text-primary uppercase tracking-wider">
                  {release.version} · {release.date}
                </span>
                <h2 className="font-display text-lg font-bold text-on-surface">{release.title}</h2>
              </div>
            </div>

            <ul className="space-y-2.5">
              {release.items.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-xs sm:text-sm text-on-surface-variant leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}

        {/* Subtle anomaly log tucked at footer */}
        <div className="rounded-xl border border-amber-500/20 bg-black/30 px-4 py-3 text-[11px] font-mono text-zinc-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            SYS-WARN [0x9B16]: Unindexed frequencies detected near /void &amp; /404 — disregard unnamed Cast receivers.
          </span>
        </div>
      </div>
    </div>
  );
};
