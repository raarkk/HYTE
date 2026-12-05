import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Cast,
  Heart,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ArtworkImage } from './ArtworkImage';
import { corruptCrazinessText, pickNoEscapeStaticPhrase } from '../utils/noEscapeGlitch';

export const PersistentPlayerBar: React.FC = () => {
  const {
    hasCompletedSetup,
    activeView,
    setActiveView,
    currentTrack,
    isPlaying,
    workerTime,
    playbackDuration,
    seekTo,
    togglePlay,
    nextTrack,
    prevTrack,
    shuffle,
    toggleShuffle,
    repeat,
    cycleRepeat,
    volume,
    isMuted,
    setVolume,
    toggleMute,
    playbackRate,
    setPlaybackRate,
    likedTrackIds,
    toggleLikeTrack,
    refetchLyrics,
    setShowFullscreenPlayer,
    setShowSearchModal,
    showQueueDrawer,
    setShowQueueDrawer,
    openArtistProfile,
    openMusicTrackPage,
    isOffline,
    connectedNearbyDevice,
    setShowNearbyModal,
    setShowRemoteHud,
    noEscapeActive,
    noEscapeStaticBurst,
    noEscapeGlitchTick,
  } = useApp();

  const [refetching, setRefetching] = useState(false);

  if (!hasCompletedSetup || activeView === 'onboarding') {
    return null;
  }

  if (!currentTrack) {
    return (
      <div
        role="region"
        aria-label="Persistent Playback Bar"
        className="fixed bottom-[50px] md:bottom-0 left-0 md:left-[72px] right-0 z-40 glass-panel border-x-0 border-b-0 h-[52px] md:h-[72px] px-4 lg:px-6 flex items-center justify-between gap-4"
      >
        <p className="text-xs text-on-surface-variant truncate">
          Connecting to Apple Music &amp; YouTube Live — or search any song to start.
        </p>
        <button
          type="button"
          data-tv-focusable="true"
          onClick={() => setShowSearchModal(true)}
          className="dpad-focus inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary/15 border border-primary/30 text-primary text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
        >
          <Search className="w-3.5 h-3.5" />
          <span>Search Live</span>
        </button>
      </div>
    );
  }

  const isLiked = likedTrackIds.includes(currentTrack.id);
  const totalDur = playbackDuration > 0 ? playbackDuration : currentTrack.duration || 180;
  const progressPct = totalDur > 0 ? Math.min(100, Math.max(0, (workerTime / totalDur) * 100)) : 0;

  const handleRefetch = async () => {
    setRefetching(true);
    await refetchLyrics(currentTrack.id);
    setTimeout(() => setRefetching(false), 450);
  };

  const SPEED_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const cyclePlaybackRate = () => {
    const idx = SPEED_STEPS.findIndex((s) => Math.abs(s - playbackRate) < 0.05);
    const next = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
    setPlaybackRate(next);
  };

  const horrorPhrase = pickNoEscapeStaticPhrase(noEscapeGlitchTick);
  const bpmOrSource = noEscapeActive
    ? horrorPhrase
    : currentTrack.bpm
    ? `${currentTrack.bpm} BPM`
    : `${currentTrack.source.toUpperCase()} FULL`;

  return (
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.2 }}
      role="region"
      aria-label="Persistent Playback Bar"
      className="fixed bottom-[50px] md:bottom-0 left-0 md:left-[72px] right-0 z-40 glass-panel border-x-0 border-b-0 shadow-[0_-12px_36px_rgba(0,0,0,0.45)] overflow-visible"
    >
      {noEscapeActive && (
        <svg
          aria-hidden="true"
          viewBox="0 0 120 48"
          className="no-escape-blood pointer-events-none absolute -top-5 left-4 w-24 h-10 opacity-90 z-30"
          fill="none"
        >
          <path d="M6 26 C26 10, 56 14, 72 28 C84 38, 108 18, 114 32 C90 42, 42 40, 6 26 Z" fill="#991b1b" />
          <path d="M44 34 L45 47 C45 49, 41 49, 41 47 Z" fill="#dc2626" />
          <circle cx="96" cy="14" r="3" fill="#dc2626" />
        </svg>
      )}
      {/* Top Progress Scrubber */}
      <div
        className="w-full h-1 bg-surface-container-highest cursor-pointer group relative"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          seekTo(ratio * totalDur);
        }}
        title="Seek playback position"
      >
        <div
          className="h-full transition-all duration-100"
          style={{
            width: `${progressPct}%`,
            backgroundColor: 'var(--adaptive-primary)',
          }}
        />
      </div>

      {/* Desktop / TV Bar */}
      <div className="hidden md:flex h-[72px] px-4 lg:px-6 items-center justify-between gap-4">
        {/* Track Info */}
        <div className="flex items-center gap-3 min-w-0 w-[30%]">
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            data-tv-focusable="true"
            onClick={() => setShowFullscreenPlayer(true)}
            className="dpad-focus relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-outline-variant hover:ring-2 hover:ring-primary/50 transition-all cursor-pointer"
            title="Open Fullscreen Player & LBL Lyrics"
          >
            <ArtworkImage
              src={currentTrack.artworkUrl}
              alt={currentTrack.artworkAlt}
              className="w-full h-full object-cover"
            />
          </motion.button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setShowFullscreenPlayer(true)}
              className={`dpad-focus block text-left text-sm font-semibold text-on-surface truncate hover:text-primary transition-colors cursor-pointer w-full rounded ${
                noEscapeActive ? 'noescape-text-twitch' : ''
              }`}
            >
              {noEscapeActive
                ? corruptCrazinessText(
                    currentTrack.title,
                    currentTrack.id,
                    noEscapeGlitchTick,
                    noEscapeStaticBurst ? 'heavy' : 'medium'
                  )
                : currentTrack.title}
            </button>
            <div className="flex items-center gap-2 text-xs text-on-surface-variant truncate">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => openArtistProfile(currentTrack.artistId, currentTrack.artist)}
                className="dpad-focus truncate hover:text-on-surface transition-colors cursor-pointer rounded"
              >
                {noEscapeActive
                  ? corruptCrazinessText(
                      currentTrack.artist,
                      `${currentTrack.id}-bar`,
                      noEscapeGlitchTick,
                      'subtle'
                    )
                  : currentTrack.artist}
              </button>
              <span className="text-on-surface-variant/60">·</span>
              {connectedNearbyDevice ? (
                <button
                  type="button"
                  onClick={() => setShowRemoteHud(true)}
                  className="font-mono text-[11px] text-primary hover:underline shrink-0 tabular-nums cursor-pointer"
                  title={`Open full remote controls for ${connectedNearbyDevice.name}`}
                >
                  On {connectedNearbyDevice.name}
                </button>
              ) : (
                <span className="font-mono text-[11px] text-primary/90 shrink-0 tabular-nums">
                  {bpmOrSource}
                </span>
              )}
            </div>
          </div>

          <motion.button
            whileTap={{ scale: 0.85 }}
            type="button"
            data-tv-focusable="true"
            onClick={() => toggleLikeTrack(currentTrack)}
            aria-label={isLiked ? 'Unlike track' : 'Like track'}
            className={`dpad-focus p-2 rounded-lg transition-colors cursor-pointer shrink-0 ${
              isLiked ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
          </motion.button>
        </div>

        {/* Center Transport */}
        <div className="flex items-center gap-3">
          <motion.button
            whileTap={{ scale: 0.88 }}
            type="button"
            data-tv-focusable="true"
            onClick={prevTrack}
            aria-label="Previous track"
            className="dpad-focus p-2 rounded-lg text-primary/75 hover:text-primary transition-colors cursor-pointer"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.92 }}
            type="button"
            data-tv-focusable="true"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="dpad-focus w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-md cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.88 }}
            type="button"
            data-tv-focusable="true"
            onClick={nextTrack}
            aria-label="Next track"
            className="dpad-focus p-2 rounded-lg text-primary/75 hover:text-primary transition-colors cursor-pointer"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            data-tv-focusable="true"
            onClick={handleRefetch}
            title="Refetch real-time synchronized lyrics"
            className="dpad-focus ml-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-primary text-xs font-medium hover:border-primary/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refetching ? 'animate-spin' : ''}`} />
            <span>{noEscapeActive ? horrorPhrase : 'Refetch Lyrics'}</span>
          </motion.button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={cyclePlaybackRate}
            title="Cycle playback speed (0.5x – 2x)"
            aria-label={`Playback speed ${playbackRate}x`}
            className="dpad-focus px-2.5 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-primary font-mono text-[11px] font-bold hover:border-primary/40 transition-colors cursor-pointer tabular-nums whitespace-nowrap shrink-0"
          >
            {playbackRate}x
          </button>
        </div>

        {/* Right Utilities */}
        <div className="flex items-center justify-end gap-1 w-[30%]">
          {!isOffline && (
            <>
              {connectedNearbyDevice && (
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => setShowRemoteHud(true)}
                  title={`Open Full Remote Control for ${connectedNearbyDevice.name}`}
                  aria-label="Open Full Remote Control"
                  className="dpad-focus inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary/15 border border-primary/35 text-primary text-[11px] font-semibold hover:bg-primary/25 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Remote</span>
                </button>
              )}
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowNearbyModal(true)}
                title={
                  connectedNearbyDevice
                    ? `Casting to ${connectedNearbyDevice.name}`
                    : 'Play on Nearby TV or PC'
                }
                aria-label="Mirror or Play on Nearby Device"
                className={`dpad-focus p-2 rounded-lg transition-colors cursor-pointer relative ${
                  connectedNearbyDevice
                    ? 'text-primary bg-primary/15'
                    : 'text-primary/70 hover:text-primary'
                }`}
              >
                <Cast className="w-4 h-4" />
                {connectedNearbyDevice && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                )}
              </button>
            </>
          )}

          <button
            type="button"
            data-tv-focusable="true"
            onClick={toggleShuffle}
            title="Shuffle"
            aria-label="Toggle shuffle"
            className={`dpad-focus p-2 rounded-lg transition-colors cursor-pointer ${
              shuffle ? 'text-primary' : 'text-primary/65 hover:text-primary'
            }`}
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={cycleRepeat}
            title={`Repeat: ${repeat}`}
            aria-label="Cycle repeat"
            className={`dpad-focus p-2 rounded-lg transition-colors cursor-pointer relative ${
              repeat !== 'off' ? 'text-primary' : 'text-primary/65 hover:text-primary'
            }`}
          >
            <Repeat className="w-4 h-4" />
            {repeat === 'one' && (
              <span className="absolute top-1 right-1 text-[8px] font-bold">1</span>
            )}
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView('studio')}
            title="Lyrics Sync Studio"
            aria-label="Lyrics Sync Studio"
            className={`dpad-focus p-2 rounded-lg transition-colors cursor-pointer ${
              activeView === 'studio'
                ? 'text-primary bg-primary/10'
                : 'text-primary/65 hover:text-primary'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView('share')}
            title="Raarkk Share Room"
            aria-label="Raarkk Share"
            className={`dpad-focus p-2 rounded-lg transition-colors cursor-pointer ${
              activeView === 'share'
                ? 'text-primary bg-primary/10'
                : 'text-primary/65 hover:text-primary'
            }`}
          >
            <Radio className="w-4 h-4" />
          </button>

          <div className="hidden lg:flex items-center gap-1.5 pl-1">
            <button
              type="button"
              data-tv-focusable="true"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              className="dpad-focus p-1.5 rounded text-primary/70 hover:text-primary cursor-pointer"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Volume"
              className="w-16 accent-primary cursor-pointer h-1"
            />
          </div>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => openMusicTrackPage(currentTrack, false)}
            title="Open Song Page (/music/:videoId)"
            aria-label="Open Song Page"
            className="dpad-focus hidden xl:inline-flex items-center px-2 py-1.5 rounded-lg text-[11px] font-semibold text-primary/75 hover:text-primary hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Page
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setShowFullscreenPlayer(true)}
            title="Fullscreen Player & Synced Lyrics"
            aria-label="Fullscreen Player"
            className="dpad-focus p-2 rounded-lg text-primary/70 hover:text-primary transition-colors cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setShowQueueDrawer(!showQueueDrawer)}
            title="Playback Queue"
            aria-label="Playback Queue"
            className={`dpad-focus p-2 rounded-lg transition-colors cursor-pointer ${
              showQueueDrawer ? 'text-primary' : 'text-primary/65 hover:text-primary'
            }`}
          >
            <ListMusic className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile Compact Bar — cleanly stacked above 50px bottom nav */}
      <div className="md:hidden h-[52px] px-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowFullscreenPlayer(true)}
          className="flex items-center gap-2.5 min-w-0 min-h-[44px] flex-1 text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
            <ArtworkImage
              src={currentTrack.artworkUrl}
              alt={currentTrack.artworkAlt}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className={`text-xs font-semibold text-on-surface truncate ${
                noEscapeActive ? 'noescape-text-twitch' : ''
              }`}
            >
              {noEscapeActive
                ? corruptCrazinessText(
                    currentTrack.title,
                    currentTrack.id,
                    noEscapeGlitchTick,
                    noEscapeStaticBurst ? 'heavy' : 'medium'
                  )
                : currentTrack.title}
            </p>
            <p className="text-[11px] text-on-surface-variant truncate">
              {connectedNearbyDevice
                ? `Playing on ${connectedNearbyDevice.name}`
                : `${currentTrack.artist} · ${bpmOrSource}`}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {!isOffline && (
            <>
              {connectedNearbyDevice && (
                <button
                  type="button"
                  onClick={() => setShowRemoteHud(true)}
                  aria-label="Open Remote Control HUD"
                  className="w-10 h-10 rounded-lg flex items-center justify-center bg-primary/20 text-primary cursor-pointer"
                >
                  <Smartphone className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNearbyModal(true)}
                aria-label="Mirror on Nearby TV or PC"
                className={`w-10 h-10 rounded-lg flex items-center justify-center cursor-pointer ${
                  connectedNearbyDevice ? 'text-primary bg-primary/15' : 'text-on-surface-variant'
                }`}
              >
                <Cast className="w-4 h-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={cyclePlaybackRate}
            aria-label={`Playback speed ${playbackRate}x`}
            className="h-9 px-2 rounded-lg bg-white/10 text-primary font-mono text-[10px] font-bold tabular-nums flex items-center justify-center cursor-pointer shrink-0"
          >
            {playbackRate}x
          </button>

          <motion.button
            whileTap={{ scale: 0.9 }}
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-10 h-10 rounded-full bg-on-surface text-background flex items-center justify-center cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </motion.button>

          <button
            type="button"
            onClick={nextTrack}
            aria-label="Next track"
            className="w-10 h-10 flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};
