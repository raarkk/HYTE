import React from 'react';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const LegalPagesView: React.FC<{ page: 'privacy' | 'terms' }> = ({ page }) => {
  const { setActiveView, openLegalPage, hasCompletedSetup } = useApp();
  const isPrivacy = page === 'privacy';

  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-6 pb-12 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          data-tv-focusable="true"
          onClick={() => setActiveView(hasCompletedSetup ? 'settings' : 'onboarding')}
          className="dpad-focus inline-flex items-center gap-2 px-3.5 py-2 rounded-xl glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{hasCompletedSetup ? 'Back to Settings' : 'Back to Sign In'}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => openLegalPage('privacy')}
            className={`dpad-focus px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              isPrivacy
                ? 'bg-on-surface text-background'
                : 'glass-card text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Privacy Policy
          </button>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => openLegalPage('terms')}
            className={`dpad-focus px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              !isPrivacy
                ? 'bg-on-surface text-background'
                : 'glass-card text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Terms of Service
          </button>
        </div>
      </div>

      <article className="rounded-2xl glass-panel p-6 sm:p-9 space-y-6 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-outline-variant pb-5">
          <div className="w-11 h-11 rounded-xl glass-card flex items-center justify-center text-primary shrink-0">
            {isPrivacy ? <ShieldCheck className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface">
              {isPrivacy ? 'Raarkk Privacy Policy' : 'Raarkk Terms of Service'}
            </h1>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Route: {isPrivacy ? '/privacypage' : '/termspage'} · Effective 2026
            </p>
          </div>
        </div>

        {isPrivacy ? (
          <div className="space-y-5 text-sm text-on-surface-variant leading-relaxed">
            <section className="space-y-1.5">
              <h2 className="font-display font-semibold text-base text-on-surface">
                1. Account, Passkey &amp; HO Pairing Data
              </h2>
              <p>
                Raarkk uses simple Username &amp; Password accounts, WebAuthn Passkeys, and Sign In
                Easy with HO short-lived pairing codes — no email address is collected or required.
                We store only your username, display name, theme and font preferences, imported
                playlists, reactions, and custom synced lyrics needed to synchronize across your
                devices.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display font-semibold text-base text-on-surface">
                2. Spotify &amp; YouTube Playlist Link Imports
              </h2>
              <p>
                When you paste a public Spotify or YouTube playlist URL inside Library, Raarkk reads
                only the public track metadata from that link to populate your library and optional
                offline cache. No third-party account OAuth tokens are requested or stored.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display font-semibold text-base text-on-surface">
                3. Nearby Device Mirroring, PWA &amp; Local Cache
              </h2>
              <p>
                Phone-to-TV/PC Nearby Mirroring uses randomized short-lived 4-digit verification
                codes to transmit playback commands only after explicit code entry. Offline cached
                songs, downloaded playlists, and PWA UI assets remain in browser storage so you can
                play cached songs and edit settings without an internet connection.
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-5 text-sm text-on-surface-variant leading-relaxed">
            <section className="space-y-1.5">
              <h2 className="font-display font-semibold text-base text-on-surface">
                1. Acceptable Use &amp; Streaming Sources
              </h2>
              <p>
                Raarkk provides unified discovery across Apple Music regional charts, YouTube
                playback embeds, public playlist link imports, and multi-engine lyric providers
                (Unison, Lyrica, lyrics.ovh + MusicBrainz, LyricDisplay, AirLyrics, Lyrics-Finder,
                lyric-api-go, and EchoVault). Audio playback and thumbnails remain subject to each
                upstream provider&apos;s terms.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display font-semibold text-base text-on-surface">
                2. User-Authored .LRC &amp; Sync Studio Content
              </h2>
              <p>
                You retain responsibility for any `.lrc` files or timed lyric edits imported or
                saved into Raarkk Lyrics Sync Studio. Synced files saved to Cloud Backup are scoped
                to your private user profile.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="font-display font-semibold text-base text-on-surface">
                3. Raarkk Share &amp; Multi-Device Pairing
              </h2>
              <p>
                Do not share pairing codes (`HO-XXXX`) or room links publicly if you intend to
                restrict playback control to trusted personal devices.
              </p>
            </section>
          </div>
        )}
      </article>
    </div>
  );
};
