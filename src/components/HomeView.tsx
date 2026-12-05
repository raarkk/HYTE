import React from 'react';
import { motion } from 'motion/react';
import {
  Cast,
  Clock,
  Disc,
  Globe2,
  Heart,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { formatTime, useApp } from '../context/AppContext';
import { CHART_COUNTRIES } from '../data/constants';
import { ChartCountryCode } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { RaarkkLogo } from './HyteLogo';
import { corruptCrazinessText, pickNoEscapeStaticPhrase } from '../utils/noEscapeGlitch';

export const HomeView: React.FC = () => {
  const {
    country,
    setCountry,
    discoverLoading,
    discoverError,
    refreshDiscover,
    mixes,
    randomizeMixes,
    topAlbums,
    trendingTracks,
    playHistory,
    currentTrack,
    isPlaying,
    workerTime,
    likedTrackIds,
    toggleLikeTrack,
    togglePlay,
    playTrack,
    playMix,
    setShowFullscreenPlayer,
    setActiveView,
    openArtistProfile,
    openMusicTrackPage,
    openAlbumPage,
    isOffline,
    connectedNearbyDevice,
    setShowNearbyModal,
    previewAlbumVignette,
    clearAlbumVignette,
    noEscapeActive,
    noEscapeStaticBurst,
    noEscapeGlitchTick,
  } = useApp();

  const activeCountryObj = CHART_COUNTRIES.find((c) => c.code === country) || CHART_COUNTRIES[0];
  const heroTrack = currentTrack || trendingTracks[0] || playHistory[0] || null;
  const isHeroCurrent = Boolean(heroTrack && currentTrack && heroTrack.id === currentTrack.id);
  const isHeroLiked = Boolean(heroTrack && likedTrackIds.includes(heroTrack.id));

  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-10 space-y-10 max-w-[1440px] mx-auto">
      {/* Top Contextual Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView('share')}
            title="Raarkk Share"
            aria-label="Raarkk Share"
            className="dpad-focus w-11 h-11 rounded-xl glass-card flex items-center justify-center text-primary hover:border-outline transition-colors cursor-pointer shrink-0"
          >
            <Radio className="w-4 h-4" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView('studio')}
            title="Lyrics Sync Studio"
            aria-label="Lyrics Sync Studio"
            className="dpad-focus w-11 h-11 rounded-xl glass-card flex items-center justify-center text-primary hover:border-outline transition-colors cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            data-tv-focusable="true"
            onClick={() => setShowFullscreenPlayer(true)}
            title="Open Player & Lyrics Stage"
            aria-label="Open Player and Lyrics Stage"
            className="dpad-focus w-11 h-11 rounded-xl bg-primary text-on-primary flex items-center justify-center hover:opacity-90 transition-opacity cursor-pointer shrink-0"
          >
            <Sparkles className="w-4 h-4" />
          </motion.button>

          {!isOffline && (
            <motion.button
              whileTap={{ scale: 0.94 }}
              type="button"
              data-tv-focusable="true"
              onClick={() => setShowNearbyModal(true)}
              title={
                connectedNearbyDevice
                  ? `Casting: ${connectedNearbyDevice.name}`
                  : 'Play on TV / PC'
              }
              aria-label="Play on Nearby TV or PC"
              className="dpad-focus w-11 h-11 rounded-xl glass-card border-primary/35 flex items-center justify-center text-primary cursor-pointer shrink-0 relative"
            >
              <Cast className="w-4 h-4" />
              {connectedNearbyDevice && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-400" />
              )}
            </motion.button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-baseline gap-1.5 text-on-surface select-none">
            <RaarkkLogo className="w-4 h-4 text-primary self-center" />
            <span className="font-display font-bold text-sm tracking-tight">Raarkk</span>
            <span className="font-mono text-[11px] font-medium text-primary/80 tracking-wide">
              {'{Alpha}'}
            </span>
          </div>

          <label
            title={`Apple Music Top Charts (${activeCountryObj.label})`}
            className="inline-flex items-center gap-1.5 h-11 px-3.5 rounded-xl glass-card text-xs text-on-surface"
          >
            <Globe2 className="w-4 h-4 text-primary shrink-0" />
            <select
              aria-label="Apple Music Chart Country"
              data-tv-focusable="true"
              value={country}
              onChange={(e) => setCountry(e.target.value as ChartCountryCode)}
              className="dpad-focus bg-transparent text-xs font-mono font-bold text-on-surface focus:outline-none cursor-pointer"
            >
              {CHART_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code} className="bg-zinc-900 text-slate-100">
                  {c.code}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Live Feed Error Banner */}
      {discoverError && !discoverLoading && (
        <div className="rounded-2xl glass-panel p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-on-surface">
              Unable to reach live Apple Music / YouTube feed
            </p>
            <p className="text-xs text-on-surface-variant">{discoverError}</p>
          </div>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => void refreshDiscover()}
            className="dpad-focus inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Live Feed</span>
          </button>
        </div>
      )}

      {/* Editorial Frosted Glass Hero Spotlight */}
      {heroTrack && (
        <section
          aria-labelledby="hero-spotlight-heading"
          className="relative rounded-3xl glass-panel overflow-hidden p-5 sm:p-7 lg:p-8"
          onMouseEnter={() => previewAlbumVignette(heroTrack.artworkUrl, heroTrack.title)}
          onMouseLeave={clearAlbumVignette}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-55"
            style={{
              background:
                'radial-gradient(circle at 14% 25%, var(--adaptive-glow-1) 0%, transparent 55%), radial-gradient(circle at 86% 80%, var(--adaptive-glow-2) 0%, transparent 58%)',
            }}
          />

          {noEscapeActive && (
            <svg
              aria-hidden="true"
              viewBox="0 0 220 140"
              className="no-escape-blood pointer-events-none absolute -top-2 -right-2 w-44 sm:w-64 opacity-85 z-20"
              fill="none"
            >
              <path d="M212 6 C176 8, 152 34, 166 54 C178 70, 148 90, 174 100 C198 108, 212 72, 212 36 Z" fill="#7f1d1d" />
              <path d="M174 96 L172 136 C172 140, 177 140, 177 136 Z" fill="#dc2626" />
              <circle cx="116" cy="34" r="5" fill="#dc2626" />
            </svg>
          )}

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            <div className="lg:col-span-4 xl:col-span-3 flex justify-center lg:justify-start">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowFullscreenPlayer(true)}
                className="dpad-focus relative w-44 h-44 sm:w-52 sm:h-52 rounded-2xl overflow-hidden border border-white/15 shadow-[0_22px_54px_rgba(0,0,0,0.62)] cursor-pointer group shrink-0"
              >
                <ArtworkImage
                  src={heroTrack.artworkUrl}
                  alt={heroTrack.artworkAlt}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                  <span className="w-12 h-12 rounded-full bg-white text-zinc-950 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-xl">
                    {isHeroCurrent && isPlaying ? (
                      <Pause className="w-5 h-5 fill-current" />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    )}
                  </span>
                </span>
              </motion.button>
            </div>

            <div className="lg:col-span-8 xl:col-span-9 min-w-0 space-y-4 text-center lg:text-left">
              <div className="space-y-1.5">
                <p
                  className={`font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-primary ${
                    noEscapeActive ? 'noescape-text-twitch' : ''
                  }`}
                >
                  {noEscapeActive
                    ? pickNoEscapeStaticPhrase(noEscapeGlitchTick)
                    : isHeroCurrent
                    ? isPlaying
                      ? 'Now Playing'
                      : workerTime > 1
                      ? `Paused at ${formatTime(workerTime)}`
                      : 'Cued For Listening'
                    : `#${heroTrack.chartRank || 1} in ${activeCountryObj.label}`}
                </p>
                <h1
                  id="hero-spotlight-heading"
                  className={`font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-on-surface truncate ${
                    noEscapeActive ? 'noescape-text-twitch' : ''
                  }`}
                >
                  {noEscapeActive
                    ? corruptCrazinessText(
                        heroTrack.title,
                        `hero-${heroTrack.id}`,
                        noEscapeGlitchTick,
                        noEscapeStaticBurst ? 'heavy' : 'medium'
                      )
                    : heroTrack.title}
                </h1>
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-2 gap-y-1 text-xs sm:text-sm text-on-surface-variant">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => openArtistProfile(heroTrack.artistId, heroTrack.artist)}
                    className="dpad-focus font-medium text-on-surface hover:text-primary transition-colors cursor-pointer rounded"
                  >
                    {noEscapeActive
                      ? corruptCrazinessText(
                          heroTrack.artist,
                          `hero-art-${heroTrack.id}`,
                          noEscapeGlitchTick,
                          'subtle'
                        )
                      : heroTrack.artist}
                  </button>
                  {heroTrack.album && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[220px]">{heroTrack.album}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{heroTrack.durationFormatted}</span>
                  {heroTrack.viewCountFormatted && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {heroTrack.viewCountFormatted} views
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => {
                    if (isHeroCurrent) {
                      togglePlay();
                    } else {
                      playTrack(heroTrack, 0);
                    }
                  }}
                  className="dpad-focus inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-primary text-on-primary text-sm font-semibold shadow-lg hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {isHeroCurrent && isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                      <span>{isHeroCurrent && workerTime > 1 ? 'Resume' : 'Play'}</span>
                    </>
                  )}
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => setShowFullscreenPlayer(true)}
                  className="dpad-focus inline-flex items-center gap-2 h-11 px-5 rounded-xl glass-card text-sm font-semibold text-on-surface hover:border-outline transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-primary" />
                  <span>Open Lyrics Stage</span>
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => openMusicTrackPage(heroTrack, !isHeroCurrent)}
                  className="dpad-focus inline-flex items-center gap-2 h-11 px-4 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-outline transition-colors cursor-pointer"
                >
                  <Disc className="w-4 h-4 text-primary" />
                  <span>Song Page</span>
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.92 }}
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => toggleLikeTrack(heroTrack)}
                  aria-label={isHeroLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                  className={`dpad-focus w-11 h-11 rounded-xl glass-card flex items-center justify-center transition-colors cursor-pointer ${
                    isHeroLiked ? 'text-primary border-primary/45' : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isHeroLiked ? 'fill-current' : ''}`} />
                </motion.button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Section 1: Personalized Dynamic Recommendations */}
      <section aria-labelledby="recommendations-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full flex items-center justify-center bg-primary/15 border border-primary/35 text-primary">
              <Disc className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="recommendations-heading"
                className="font-display text-xl sm:text-2xl font-bold tracking-tight text-on-surface"
              >
                {noEscapeActive ? "Don't stop" : 'Recommendations'}
              </h2>
              <p className="text-xs text-on-surface-variant">
                {noEscapeActive
                  ? 'Listen to the message of hell.'
                  : playHistory.length > 0
                  ? `Curated around ${playHistory[0].artist} & recent plays`
                  : `Regional blends for ${activeCountryObj.label}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-tv-focusable="true"
              onClick={randomizeMixes}
              className="dpad-focus inline-flex items-center gap-1.5 h-11 px-3.5 rounded-xl glass-card text-xs font-medium text-on-surface-variant hover:text-primary cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-primary" />
              <span>Shuffle Mixes</span>
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => void refreshDiscover()}
              className="dpad-focus inline-flex items-center gap-1.5 h-11 px-3.5 rounded-xl glass-card text-xs text-on-surface-variant hover:text-primary cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-primary ${discoverLoading ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {discoverLoading && mixes.length === 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="space-y-2.5">
                <div className="aspect-square rounded-2xl bg-surface-container-high animate-pulse" />
                <div className="h-3.5 w-2/3 rounded bg-surface-container-high animate-pulse" />
                <div className="h-3 w-1/2 rounded bg-surface-container-high/70 animate-pulse" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
            {mixes.map((mix, idx) => (
              <motion.button
                key={mix.id}
                type="button"
                data-tv-focusable="true"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04, duration: 0.25 }}
                whileHover={{ y: -4 }}
                onMouseEnter={() => previewAlbumVignette(mix.artworkUrl, mix.title)}
                onMouseLeave={clearAlbumVignette}
                className="dpad-focus group text-left space-y-2.5 cursor-pointer rounded-2xl"
                onClick={() => playMix(mix)}
              >
                <div className="relative aspect-square rounded-2xl overflow-hidden bg-surface-container-high border border-outline-variant shadow-lg">
                  <ArtworkImage
                    src={mix.artworkUrl}
                    alt={mix.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/25" />

                  <div className="absolute top-3 left-3 text-white/95 drop-shadow">
                    <RaarkkLogo className="w-5 h-5" />
                  </div>

                  <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between">
                    <span className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-white drop-shadow">
                      MIX <span className="font-normal">{mix.mixNumber}</span>
                    </span>
                    <span className="w-10 h-10 rounded-full bg-white text-zinc-950 flex items-center justify-center opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all shadow-lg">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </div>
                </div>

                <div className="min-w-0 px-0.5">
                  <h3 className="font-semibold text-sm text-on-surface truncate">{mix.title}</h3>
                  <p className="text-xs text-on-surface-variant truncate">{mix.artistsSubtitle}</p>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Apple Music Top Albums */}
      <section aria-labelledby="top-albums-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <Disc className="w-5 h-5 text-primary" />
            <h2
              id="top-albums-heading"
              className="font-display text-lg sm:text-xl font-bold tracking-tight text-on-surface"
            >
              Top Albums
            </h2>
            <span className="text-xs text-on-surface-variant">
              · Apple Music {activeCountryObj.label}
            </span>
          </div>
        </div>

        {discoverLoading && topAlbums.length === 0 ? (
          <div className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="w-[156px] sm:w-[188px] shrink-0 space-y-2.5">
                <div className="aspect-square rounded-2xl bg-surface-container-high animate-pulse" />
                <div className="h-3.5 w-3/4 rounded bg-surface-container-high animate-pulse" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2">
            {topAlbums.map((alb, idx) => (
              <motion.div
                key={alb.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.035, 0.25) }}
                whileHover={{ y: -3 }}
                onMouseEnter={() => previewAlbumVignette(alb.artworkUrl, alb.title)}
                onMouseLeave={clearAlbumVignette}
                className="w-[156px] sm:w-[188px] shrink-0 group space-y-2.5"
              >
                <button
                  type="button"
                  data-tv-focusable="true"
                  onFocus={() => previewAlbumVignette(alb.artworkUrl, alb.title)}
                  onBlur={clearAlbumVignette}
                  onClick={() => {
                    clearAlbumVignette();
                    openAlbumPage(alb, true);
                  }}
                  className="dpad-focus relative block w-full aspect-square rounded-2xl overflow-hidden bg-surface-container-high border border-outline-variant shadow-md cursor-pointer"
                >
                  <ArtworkImage
                    src={alb.artworkUrl}
                    alt={alb.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-end justify-end p-2.5">
                    <span className="w-10 h-10 rounded-full bg-white text-zinc-950 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </div>
                </button>
                <div className="min-w-0">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => openAlbumPage(alb, false)}
                    className="dpad-focus text-sm font-semibold text-on-surface hover:text-primary truncate block text-left w-full cursor-pointer rounded"
                  >
                    {alb.title}
                  </button>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onFocus={() => previewAlbumVignette(alb.artworkUrl, alb.title)}
                    onBlur={clearAlbumVignette}
                    onClick={() => openArtistProfile(alb.artistId, alb.artist)}
                    className="dpad-focus text-xs text-on-surface-variant hover:text-primary truncate block text-left w-full cursor-pointer rounded py-0.5"
                  >
                    {alb.artist}
                    {alb.releaseYear ? ` · ${alb.releaseYear}` : ''}
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* Section 3: Jump back in */}
      <section aria-labelledby="jump-back-heading" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Clock className="w-5 h-5 text-primary" />
          <h2
            id="jump-back-heading"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-on-surface"
          >
            Jump back in
          </h2>
        </div>

        {playHistory.length === 0 ? (
          <div className="rounded-2xl glass-card px-5 py-6 text-xs text-on-surface-variant">
            No recently played tracks yet. Play any track from Apple Music Charts or Search to build
            your personalized recommendations and listening history.
          </div>
        ) : (
          <div className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2">
            {playHistory.map((track, idx) => {
              const active = currentTrack?.id === track.id;
              return (
                <motion.div
                  key={`hist-${track.id}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.035, 0.25) }}
                  onMouseEnter={() => previewAlbumVignette(track.artworkUrl, track.title)}
                  onMouseLeave={clearAlbumVignette}
                  className="w-[156px] sm:w-[188px] shrink-0 group space-y-2.5"
                >
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => playTrack(track, 0)}
                    className={`dpad-focus relative block w-full aspect-square rounded-2xl overflow-hidden bg-surface-container-high border transition-all cursor-pointer ${
                      active ? 'border-primary ring-2 ring-primary/40' : 'border-outline-variant'
                    }`}
                  >
                    <ArtworkImage
                      src={track.artworkUrl}
                      alt={track.artworkAlt}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <span className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-white text-zinc-950 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </span>
                  </button>
                  <div className="min-w-0">
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => openMusicTrackPage(track, true)}
                      className="dpad-focus block text-left text-sm font-semibold text-on-surface truncate hover:text-primary w-full cursor-pointer rounded"
                    >
                      {track.title}
                    </button>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => openArtistProfile(track.artistId, track.artist)}
                      className="dpad-focus block text-left text-xs text-on-surface-variant truncate hover:text-on-surface w-full cursor-pointer rounded py-0.5"
                    >
                      {track.artist}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 4: Top Songs */}
      <section aria-labelledby="trending-charts-heading" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <TrendingUp className="w-5 h-5 text-primary" />
          <h2
            id="trending-charts-heading"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-on-surface"
          >
            Top Songs
          </h2>
          <span className="text-xs text-on-surface-variant">
            · {activeCountryObj.label}
          </span>
        </div>

        <div className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2">
          {trendingTracks.map((track, idx) => (
            <motion.div
              key={`chart-${track.id}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.03, 0.3) }}
              whileHover={{ y: -3 }}
              onMouseEnter={() => previewAlbumVignette(track.artworkUrl, track.title)}
              onMouseLeave={clearAlbumVignette}
              className="w-[156px] sm:w-[188px] shrink-0 group space-y-2.5"
            >
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => playTrack(track, 0)}
                className="dpad-focus relative block w-full aspect-square rounded-2xl overflow-hidden bg-surface-container-high border border-outline-variant cursor-pointer"
              >
                <ArtworkImage
                  src={track.artworkUrl}
                  alt={track.artworkAlt}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-2.5 left-2.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono font-semibold text-white tabular-nums">
                  #{track.chartRank || idx + 1}
                </span>
                <span className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-white text-zinc-950 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                </span>
              </button>
              <div className="min-w-0">
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => openMusicTrackPage(track, true)}
                  className="dpad-focus block text-left text-sm font-semibold text-on-surface truncate hover:text-primary w-full cursor-pointer rounded"
                >
                  {track.title}
                </button>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => openArtistProfile(track.artistId, track.artist)}
                  className="dpad-focus block text-left text-xs text-on-surface-variant truncate hover:text-on-surface w-full cursor-pointer rounded py-0.5"
                >
                  {track.artist}
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
};
