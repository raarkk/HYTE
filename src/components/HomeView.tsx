import React from 'react';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc,
  Play,
  Radio,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ArtworkImage } from './ArtworkImage';
import { HyteLogo } from './HyteLogo';

export const HomeView: React.FC = () => {
  const {
    discoverLoading,
    discoverError,
    refreshDiscover,
    mixes,
    topAlbums,
    trendingTracks,
    playHistory,
    currentTrack,
    playTrack,
    playMix,
    setShowFullscreenPlayer,
    setActiveView,
    openArtistProfile,
    firebaseUser,
    isGuest,
  } = useApp();

  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-8 space-y-9 max-w-[1440px] mx-auto">
      {/* Top Contextual Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => setActiveView('share')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-surface-container-high/80 hover:bg-surface-container-highest border border-outline-variant text-xs font-medium text-on-surface transition-colors cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5 text-primary" />
            <span>Hyte Music Share</span>
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => setActiveView('studio')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-surface-container-high/80 hover:bg-surface-container-highest border border-outline-variant text-xs font-medium text-on-surface transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-secondary" />
            <span>Lyrics Sync Studio</span>
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => setShowFullscreenPlayer(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-primary/15 hover:bg-primary/25 border border-primary/30 text-xs font-semibold text-primary transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open Lyrics Stage</span>
          </motion.button>
        </div>

        <div className="hidden sm:flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveView('onboarding')}
            className="px-3 py-1.5 rounded-lg bg-surface-container-high/70 border border-outline-variant text-xs text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            {firebaseUser && !isGuest
              ? `${firebaseUser.displayName || 'Google'} · Synced`
              : 'Guest Account (Limited)'}
          </button>
          <div className="flex items-center gap-1 bg-surface-container-high/70 border border-outline-variant rounded-lg p-1">
            <button
              type="button"
              onClick={() => setActiveView('library')}
              aria-label="Go to Library"
              className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowFullscreenPlayer(true)}
              aria-label="Open Player"
              className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Live Feed Error Banner */}
      {discoverError && !discoverLoading && (
        <div className="rounded-2xl bg-surface-container-high/80 border border-outline-variant p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-on-surface">
              Unable to reach live music discovery feed
            </p>
            <p className="text-xs text-on-surface-variant">{discoverError}</p>
          </div>
          <button
            type="button"
            onClick={() => void refreshDiscover()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Live Feed</span>
          </button>
        </div>
      )}

      {/* Section 1: Your Live Mixes */}
      <section aria-labelledby="your-mixes-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center shadow-md"
              style={{
                background: 'linear-gradient(135deg, var(--adaptive-primary), #ec4899)',
              }}
            >
              <Disc className="w-4 h-4 text-white" />
            </div>
            <h1
              id="your-mixes-heading"
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-on-surface"
            >
              Your Mixes
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void refreshDiscover()}
            className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant hover:text-primary cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${discoverLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Live</span>
          </button>
        </div>

        {discoverLoading && mixes.length === 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="space-y-2.5">
                <div className="aspect-square rounded-xl bg-surface-container-high animate-pulse" />
                <div className="h-3.5 w-2/3 rounded bg-surface-container-high animate-pulse" />
                <div className="h-3 w-1/2 rounded bg-surface-container-high/70 animate-pulse" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
            {mixes.map((mix, idx) => (
              <motion.div
                key={mix.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05, duration: 0.3 }}
                whileHover={{ y: -4 }}
                className="group text-left space-y-2.5 cursor-pointer"
                onClick={() => playMix(mix)}
              >
                <div className="relative aspect-square rounded-xl overflow-hidden bg-surface-container-high border border-outline-variant shadow-lg">
                  <ArtworkImage
                    src={mix.artworkUrl}
                    alt={mix.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/30" />

                  <div className="absolute top-3 left-3 text-white/95 drop-shadow">
                    <HyteLogo className="w-5 h-5" />
                  </div>

                  <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between">
                    <span className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-white drop-shadow">
                      MIX <span className="font-normal">{mix.mixNumber}</span>
                    </span>
                    <span className="w-9 h-9 rounded-full bg-white text-slate-950 flex items-center justify-center opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all shadow-lg">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </div>
                </div>

                <div className="min-w-0 px-0.5">
                  <h2 className="font-semibold text-sm text-on-surface truncate">{mix.title}</h2>
                  <p className="text-xs text-on-surface-variant truncate">{mix.artistsSubtitle}</p>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Live Top Albums */}
      <section aria-labelledby="top-albums-heading" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Disc className="w-5 h-5 text-on-surface-variant" />
          <h2
            id="top-albums-heading"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-on-surface"
          >
            Top Albums
          </h2>
        </div>

        {discoverLoading && topAlbums.length === 0 ? (
          <div className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="w-[156px] sm:w-[184px] shrink-0 space-y-2.5">
                <div className="aspect-square rounded-xl bg-surface-container-high animate-pulse" />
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
                transition={{ delay: Math.min(idx * 0.04, 0.3) }}
                whileHover={{ y: -3 }}
                onClick={() => {
                  if (alb.firstTrack) {
                    playTrack(alb.firstTrack, 0);
                  } else {
                    openArtistProfile(alb.artistId, alb.artist);
                  }
                }}
                className="w-[156px] sm:w-[184px] shrink-0 group cursor-pointer space-y-2.5"
              >
                <div className="relative aspect-square rounded-xl overflow-hidden bg-surface-container-high border border-outline-variant shadow-md">
                  <ArtworkImage
                    src={alb.artworkUrl}
                    alt={alb.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-end justify-end p-2.5">
                    <span className="w-9 h-9 rounded-full bg-white text-slate-950 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-on-surface truncate">{alb.title}</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openArtistProfile(alb.artistId, alb.artist);
                    }}
                    className="text-xs text-on-surface-variant hover:text-primary truncate block text-left w-full cursor-pointer"
                  >
                    {alb.artist}
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* Section 3: Jump back in (Real user playback history only) */}
      <section aria-labelledby="jump-back-heading" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Clock className="w-5 h-5 text-on-surface-variant" />
          <h2
            id="jump-back-heading"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-on-surface"
          >
            Jump back in
          </h2>
        </div>

        {playHistory.length === 0 ? (
          <div className="rounded-xl bg-surface-container-high/45 border border-outline-variant px-5 py-6 text-xs text-on-surface-variant">
            No recently played tracks yet. Play any track from Global Charts or Search to build
            your live listening history.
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
                  transition={{ delay: Math.min(idx * 0.04, 0.28) }}
                  className="w-[156px] sm:w-[184px] shrink-0 group space-y-2.5"
                >
                  <button
                    type="button"
                    onClick={() => playTrack(track, 0)}
                    className={`relative block w-full aspect-square rounded-xl overflow-hidden bg-surface-container-high border transition-all cursor-pointer ${
                      active ? 'border-primary ring-2 ring-primary/40' : 'border-outline-variant'
                    }`}
                  >
                    <ArtworkImage
                      src={track.artworkUrl}
                      alt={track.artworkAlt}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    {track.bpm && (
                      <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/65 backdrop-blur text-[10px] font-mono text-sky-200">
                        {track.bpm} BPM
                      </span>
                    )}
                    <span className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-white text-slate-950 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </span>
                  </button>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => playTrack(track, 0)}
                      className="block text-left text-sm font-semibold text-on-surface truncate hover:text-primary w-full cursor-pointer"
                    >
                      {track.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => openArtistProfile(track.artistId, track.artist)}
                      className="block text-left text-xs text-on-surface-variant truncate hover:text-on-surface w-full cursor-pointer"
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

      {/* Section 4: Live Global Charts */}
      <section aria-labelledby="trending-charts-heading" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <TrendingUp className="w-5 h-5 text-primary" />
          <h2
            id="trending-charts-heading"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-on-surface"
          >
            Live Global Charts
          </h2>
        </div>

        <div className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2">
          {trendingTracks.map((track, idx) => (
            <motion.div
              key={`chart-${track.id}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.035, 0.35) }}
              whileHover={{ y: -3 }}
              className="w-[156px] sm:w-[184px] shrink-0 group space-y-2.5"
            >
              <button
                type="button"
                onClick={() => playTrack(track, 0)}
                className="relative block w-full aspect-square rounded-xl overflow-hidden bg-surface-container-high border border-outline-variant cursor-pointer"
              >
                <ArtworkImage
                  src={track.artworkUrl}
                  alt={track.artworkAlt}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur text-[10px] font-mono font-semibold text-white">
                  #{track.chartRank || idx + 1}
                </span>
                {track.bpm && (
                  <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/65 backdrop-blur text-[10px] font-mono text-sky-200">
                    {track.bpm} BPM
                  </span>
                )}
                <span className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-white text-slate-950 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg">
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                </span>
              </button>
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => playTrack(track, 0)}
                  className="block text-left text-sm font-semibold text-on-surface truncate hover:text-primary w-full cursor-pointer"
                >
                  {track.title}
                </button>
                <button
                  type="button"
                  onClick={() => openArtistProfile(track.artistId, track.artist)}
                  className="block text-left text-xs text-on-surface-variant truncate hover:text-on-surface w-full cursor-pointer"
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
