import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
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
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ArtworkImage } from './ArtworkImage';

export const PersistentPlayerBar: React.FC = () => {
  const {
    activeView,
    setActiveView,
    currentTrack,
    isPlaying,
    currentTime,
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
    likedTrackIds,
    toggleLikeTrack,
    refetchLyrics,
    setShowFullscreenPlayer,
    setShowSearchModal,
    showQueueDrawer,
    setShowQueueDrawer,
    openArtistProfile,
    batterySaverActive,
  } = useApp();

  const [refetching, setRefetching] = useState(false);

  if (activeView === 'onboarding') {
    return null;
  }

  if (!currentTrack) {
    return (
      <div
        role="region"
        aria-label="Persistent Playback Bar"
        className="fixed bottom-16 md:bottom-0 left-0 md:left-[72px] right-0 z-40 bg-surface-low/95 backdrop-blur-2xl border-t border-outline-variant h-[62px] md:h-[74px] px-4 lg:px-6 flex items-center justify-between gap-4"
      >
        <p className="text-xs text-on-surface-variant">
          Connecting to live music charts — or search any track to begin playback.
        </p>
        <button
          type="button"
          onClick={() => setShowSearchModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary/15 border border-primary/30 text-primary text-xs font-semibold cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
          <span>Search Live</span>
        </button>
      </div>
    );
  }

  const isLiked = likedTrackIds.includes(currentTrack.id);
  const totalDur = playbackDuration > 0 ? playbackDuration : currentTrack.duration || 30;
  const progressPct = totalDur > 0 ? Math.min(100, Math.max(0, (currentTime / totalDur) * 100)) : 0;

  const handleRefetch = async () => {
    setRefetching(true);
    await refetchLyrics(currentTrack.id);
    setTimeout(() => setRefetching(false), 450);
  };

  const bpmOrSource = currentTrack.bpm
    ? `${currentTrack.bpm} BPM`
    : `${currentTrack.source.toUpperCase()} LIVE`;

  return (
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.25 }}
      role="region"
      aria-label="Persistent Playback Bar"
      className="fixed bottom-16 md:bottom-0 left-0 md:left-[72px] right-0 z-40 bg-surface-low/95 backdrop-blur-2xl border-t border-outline-variant shadow-[0_-8px_32px_rgba(0,0,0,0.4)]"
    >
      {/* Interactive Top Progress Scrubber */}
      <div
        className="w-full h-1.5 bg-surface-container-highest cursor-pointer group relative"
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

      {/* Desktop Bar */}
      <div className="hidden md:flex h-[74px] px-4 lg:px-6 items-center justify-between gap-4">
        {/* Track Info */}
        <div className="flex items-center gap-3 min-w-0 w-[30%]">
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => setShowFullscreenPlayer(true)}
            className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-outline-variant hover:ring-2 hover:ring-primary/50 transition-all cursor-pointer"
            title="Open Fullscreen Player & Lyrics"
          >
            <ArtworkImage
              src={currentTrack.artworkUrl}
              alt={currentTrack.artworkAlt}
              className="w-full h-full object-cover"
            />
            {isPlaying && !batterySaverActive && (
              <span className="absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-black/75 to-transparent flex items-end justify-center gap-0.5 pb-1">
                <span className="w-0.5 h-2.5 bg-primary rounded-full eq-bar-anim" />
                <span
                  className="w-0.5 h-3 bg-primary rounded-full eq-bar-anim"
                  style={{ animationDelay: '0.18s' }}
                />
                <span
                  className="w-0.5 h-2 bg-primary rounded-full eq-bar-anim"
                  style={{ animationDelay: '0.35s' }}
                />
              </span>
            )}
          </motion.button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setShowFullscreenPlayer(true)}
              className="block text-left text-sm font-semibold text-on-surface truncate hover:text-primary transition-colors cursor-pointer w-full"
            >
              {currentTrack.title}
            </button>
            <div className="flex items-center gap-2 text-xs text-on-surface-variant truncate">
              <button
                type="button"
                onClick={() => openArtistProfile(currentTrack.artistId, currentTrack.artist)}
                className="truncate hover:text-on-surface transition-colors cursor-pointer"
              >
                {currentTrack.artist}
              </button>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-container-high text-primary/90 shrink-0">
                {bpmOrSource}
              </span>
            </div>
          </div>

          <motion.button
            whileTap={{ scale: 0.85 }}
            type="button"
            onClick={() => toggleLikeTrack(currentTrack)}
            aria-label={isLiked ? 'Unlike track' : 'Like track'}
            className={`p-2 rounded-lg transition-colors cursor-pointer shrink-0 ${
              isLiked ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
          </motion.button>
        </div>

        {/* Center Transport + Refetch Lyrics */}
        <div className="flex items-center gap-3">
          <motion.button
            whileTap={{ scale: 0.88 }}
            type="button"
            onClick={prevTrack}
            aria-label="Previous track"
            className="p-2 text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-10 h-10 rounded-full bg-on-surface text-background flex items-center justify-center shadow-md cursor-pointer"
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
            onClick={nextTrack}
            aria-label="Next track"
            className="p-2 text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={handleRefetch}
            title="Refetch real-time synchronized lyrics"
            className="ml-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/15 border border-primary/30 text-primary text-xs font-medium hover:bg-primary/25 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refetching ? 'animate-spin' : ''}`} />
            <span>Refetch Lyrics</span>
          </motion.button>
        </div>

        {/* Right Utilities */}
        <div className="flex items-center justify-end gap-1.5 w-[30%]">
          <button
            type="button"
            onClick={toggleShuffle}
            title="Shuffle"
            aria-label="Toggle shuffle"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              shuffle ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={cycleRepeat}
            title={`Repeat: ${repeat}`}
            aria-label="Cycle repeat"
            className={`p-2 rounded-lg transition-colors cursor-pointer relative ${
              repeat !== 'off' ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Repeat className="w-4 h-4" />
            {repeat === 'one' && (
              <span className="absolute top-1 right-1 text-[8px] font-bold">1</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveView('studio')}
            title="Lyrics Sync Studio"
            aria-label="Lyrics Sync Studio"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeView === 'studio'
                ? 'text-primary bg-primary/10'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setActiveView('share')}
            title="Hyte Music Share Room"
            aria-label="Hyte Music Share"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeView === 'share'
                ? 'text-primary bg-primary/10'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Radio className="w-4 h-4" />
          </button>

          <div className="hidden lg:flex items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              className="p-1.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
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
            onClick={() => setShowFullscreenPlayer(true)}
            title="Fullscreen Player & Synced Lyrics"
            aria-label="Fullscreen Player"
            className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowQueueDrawer(!showQueueDrawer)}
            title="Playback Queue"
            aria-label="Playback Queue"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              showQueueDrawer ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <ListMusic className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile Compact Playback Bar — stacked cleanly above 64px mobile nav */}
      <div className="md:hidden h-[62px] px-3 flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => setShowFullscreenPlayer(true)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
        >
          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
            <ArtworkImage
              src={currentTrack.artworkUrl}
              alt={currentTrack.artworkAlt}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-on-surface truncate">
              {currentTrack.title}
            </p>
            <p className="text-[11px] text-on-surface-variant truncate">
              {currentTrack.artist} · {bpmOrSource}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleRefetch}
            title="Refetch Lyrics"
            aria-label="Refetch Lyrics"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary/15 border border-primary/30 text-primary text-[11px] font-medium cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${refetching ? 'animate-spin' : ''}`} />
            <span>Refetch</span>
          </button>

          <motion.button
            whileTap={{ scale: 0.9 }}
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-9 h-9 rounded-full bg-on-surface text-background flex items-center justify-center cursor-pointer"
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
            className="p-1.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
        </div>
      </div>
    </motion.div>
  );
};
