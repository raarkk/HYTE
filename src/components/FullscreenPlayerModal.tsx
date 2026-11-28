import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Layers,
  Loader2,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatTime, useApp } from '../context/AppContext';
import { PLAYER_DESIGNS } from '../data/constants';
import { PlayerDesignId } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

export const FullscreenPlayerModal: React.FC = () => {
  const {
    showFullscreenPlayer,
    setShowFullscreenPlayer,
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
    currentLyrics,
    lyricsStatus,
    lyricsFormat,
    setLyricsFormat,
    lyricOffset,
    adjustLyricOffset,
    providers,
    activeProviderId,
    lyricMatchIndex,
    lyricMatchTotal,
    cycleLyricProvider,
    refetchLyrics,
    playerDesignId,
    setPlayerDesignId,
    openArtistProfile,
    cacheTrackOffline,
    offlineCache,
    batterySaverActive,
    getAudioFrequencyBins,
  } = useApp();

  const [showDesignPicker, setShowDesignPicker] = useState(false);
  const [refetching, setRefetching] = useState(false);
  const [spectrumBins, setSpectrumBins] = useState<number[]>(() => Array(24).fill(0.18));
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const effectiveTime = currentTime + lyricOffset;
  const activeLineIndex = currentLyrics.reduce((acc, line, idx) => {
    return effectiveTime >= line.time ? idx : acc;
  }, 0);

  useEffect(() => {
    if (showFullscreenPlayer && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLineIndex, showFullscreenPlayer]);

  // Live Audio FFT Spectrum Sampler (updates during playback)
  useEffect(() => {
    if (!showFullscreenPlayer || !isPlaying || batterySaverActive) {
      setSpectrumBins(Array(24).fill(0.18));
      return;
    }

    let raf = 0;
    const tick = (nowMs: number) => {
      const realBins = getAudioFrequencyBins(24);
      if (realBins.length > 0 && realBins.some((b) => b > 0.02)) {
        setSpectrumBins(realBins.map((v) => Math.max(0.15, v)));
      } else {
        // BPM-calibrated envelope when playing YouTube IFrame (iframe isolates cross-origin audio buffer)
        const bpm = currentTrack?.bpm || 100;
        const t = nowMs / 1000;
        const beatFreq = (bpm / 60) * Math.PI * 2;
        setSpectrumBins(
          Array.from({ length: 24 }, (_, idx) => {
            const wave =
              0.42 +
              0.32 * Math.sin(t * beatFreq * 0.5 + idx * 0.48) +
              0.18 * Math.cos(t * 5.2 - idx * 0.35);
            return Math.max(0.16, Math.min(1, wave));
          })
        );
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [showFullscreenPlayer, isPlaying, batterySaverActive, getAudioFrequencyBins, currentTrack?.bpm]);

  const activeProvider = providers.find((p) => p.id === activeProviderId) || providers[0];
  const isCompactMode = playerDesignId === 'compact-focus';
  const isCenteredStage =
    playerDesignId === 'spinning-diamond' ||
    playerDesignId === 'aurora-halo' ||
    playerDesignId === 'studio-teleprompter';
  const isCinemaWidescreen = playerDesignId === 'cinema-widescreen';
  const isVinylMode = playerDesignId === 'vinyl-turntable';
  const isKinetic = playerDesignId === 'kinetic-waveform';
  const isMono = playerDesignId === 'minimalist-mono';
  const isPrism = playerDesignId === 'prism-glass';

  const handleRefetch = async () => {
    if (!currentTrack) return;
    setRefetching(true);
    await refetchLyrics(currentTrack.id);
    setTimeout(() => setRefetching(false), 450);
  };

  return (
    <AnimatePresence>
      {showFullscreenPlayer && currentTrack && (
        <motion.div
          key="fullscreen-player-modal"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 36 }}
          transition={{ type: 'spring', stiffness: 310, damping: 32 }}
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen Music Player & Synchronized Lyrics"
          className={`fixed inset-0 z-50 flex flex-col overflow-hidden transition-colors duration-700 ${
            isMono ? 'bg-zinc-950 text-zinc-100' : 'bg-background text-on-surface'
          }`}
        >
          {/* Dynamic Album-Cover Ambient Backdrop */}
          {!isMono && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10">
              <div
                className="ambient-orb absolute -top-24 -left-24 w-[65vw] h-[65vw] rounded-full blur-[150px] transition-all duration-700"
                style={{ backgroundColor: 'var(--adaptive-glow-1)' }}
              />
              <div
                className="ambient-orb absolute -bottom-24 -right-24 w-[60vw] h-[60vw] rounded-full blur-[160px] transition-all duration-700"
                style={{ backgroundColor: 'var(--adaptive-glow-2)', animationDelay: '-5s' }}
              />
              {isCinemaWidescreen && (
                <img
                  src={currentTrack.artworkUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-20 blur-3xl scale-110"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/30 to-black/75" />
            </div>
          )}

          {/* Top Toolbar */}
          <header className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 relative z-20">
            <div className="flex items-center gap-2">
              <motion.button
                whileTap={{ scale: 0.9 }}
                type="button"
                onClick={() => setShowFullscreenPlayer(false)}
                aria-label="Minimize Fullscreen Player"
                className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ChevronDown className="w-5 h-5" />
              </motion.button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowDesignPicker(!showDesignPicker)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-medium text-on-surface transition-colors cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-primary" />
                  <span className="hidden sm:inline">Player Design</span>
                  <span className="font-mono text-[10px] text-primary">
                    {PLAYER_DESIGNS.findIndex((d) => d.id === playerDesignId) + 1}/10
                  </span>
                </button>

                <AnimatePresence>
                  {showDesignPicker && (
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.96 }}
                      transition={{ duration: 0.16 }}
                      className="absolute left-0 mt-2 w-72 rounded-xl bg-surface-container-highest/95 backdrop-blur-2xl border border-outline-variant shadow-2xl p-2 z-50 max-h-80 overflow-y-auto"
                    >
                      <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        10 Music Player Designs
                      </p>
                      {PLAYER_DESIGNS.map((design) => (
                        <button
                          key={design.id}
                          type="button"
                          onClick={() => {
                            setPlayerDesignId(design.id as PlayerDesignId);
                            setShowDesignPicker(false);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                            playerDesignId === design.id
                              ? 'bg-primary/20 text-primary'
                              : 'hover:bg-white/5 text-on-surface'
                          }`}
                        >
                          <p className="text-xs font-semibold">{design.name}</p>
                          <p className="text-[11px] text-on-surface-variant">{design.description}</p>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Center Live Lyric Provider & Offset Bar */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-black/45 backdrop-blur-xl border border-white/10 text-xs">
              <button
                type="button"
                onClick={handleRefetch}
                title="Refetch Live Synced Lyrics"
                className="p-1.5 rounded-lg text-primary hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    refetching || lyricsStatus === 'loading' ? 'animate-spin' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => cycleLyricProvider(-1)}
                aria-label="Previous lyric match"
                className="p-1 rounded hover:bg-white/10 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleRefetch}
                className="px-1.5 py-0.5 rounded font-semibold text-on-surface hover:text-primary transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <span>{activeProvider?.nickname || 'Unison'}</span>
                <span className="text-on-surface-variant font-mono text-[11px]">
                  {lyricMatchTotal > 0 ? `${lyricMatchIndex}/${lyricMatchTotal}` : '0/0'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => cycleLyricProvider(1)}
                aria-label="Next lyric match"
                className="p-1 rounded hover:bg-white/10 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <span className="h-3.5 w-px bg-white/15 mx-0.5" />

              <button
                type="button"
                onClick={() => setLyricsFormat(lyricsFormat === 'wbw' ? 'lbl' : 'wbw')}
                title="Switch between Word-by-Word and Line-by-Line sync"
                className="px-2 py-0.5 rounded bg-primary/15 text-primary font-mono text-[10px] font-bold uppercase cursor-pointer"
              >
                {lyricsFormat === 'wbw' ? 'WBW' : 'LBL'}
              </button>

              <span className="hidden sm:inline-block h-3.5 w-px bg-white/15 mx-0.5" />

              <div className="hidden sm:flex items-center gap-1 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={() => adjustLyricOffset(-0.5)}
                  aria-label="Delay lyrics 0.5s"
                  className="p-1 rounded hover:bg-white/10 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="w-10 text-center tabular-nums">
                  {lyricOffset > 0 ? `+${lyricOffset.toFixed(1)}s` : `${lyricOffset.toFixed(1)}s`}
                </span>
                <button
                  type="button"
                  onClick={() => adjustLyricOffset(0.5)}
                  aria-label="Advance lyrics 0.5s"
                  className="p-1 rounded hover:bg-white/10 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setShowFullscreenPlayer(false);
                  setActiveView('studio');
                }}
                title="Open Lyrics Sync Studio"
                className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-white/10 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFullscreenPlayer(false);
                  setActiveView('share');
                }}
                title="Open Hyte Share Room"
                className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Radio className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowFullscreenPlayer(false)}
                aria-label="Close Fullscreen Player"
                className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </header>

          {/* Main Stage Body */}
          <div
            className={`flex-1 overflow-y-auto px-5 sm:px-10 lg:px-16 pb-8 flex items-center justify-center ${
              isCompactMode ? 'max-w-3xl mx-auto w-full' : 'max-w-[1360px] mx-auto w-full'
            }`}
          >
            <div
              className={`w-full grid gap-8 lg:gap-14 items-center ${
                isCompactMode || isCenteredStage
                  ? 'grid-cols-1 max-w-2xl mx-auto'
                  : 'grid-cols-1 lg:grid-cols-12'
              }`}
            >
              {/* Left Column: Artwork + Spinning Beat-Pulsing Diamond + Controls */}
              <div
                className={`flex flex-col items-center ${
                  isCompactMode
                    ? 'sm:flex-row sm:items-center gap-6 sm:gap-8'
                    : isCenteredStage
                    ? 'gap-6'
                    : 'lg:col-span-5 gap-6'
                }`}
              >
                {(() => {
                  const isLiked = likedTrackIds.includes(currentTrack.id);
                  const isCached = Boolean(offlineCache[currentTrack.id]);
                  const totalDur = playbackDuration > 0 ? playbackDuration : currentTrack.duration || 30;
                  const progressPct =
                    totalDur > 0 ? Math.min(100, Math.max(0, (currentTime / totalDur) * 100)) : 0;

                  const diamondAnimClass =
                    isPlaying && !batterySaverActive ? 'diamond-spin-active' : 'diamond-spin-paused';
                  const beatAnimClass =
                    isPlaying && !batterySaverActive ? 'beat-pulse-active' : 'beat-pulse-paused';
                  const vinylAnimClass =
                    isPlaying && !batterySaverActive ? 'vinyl-spin-active' : 'vinyl-spin-paused';
                  const beatDurationSec = `${(60 / (currentTrack.bpm || 100)).toFixed(3)}s`;

                  return (
                    <>
                      {/* Artwork with Spinning Silver-Blue Diamond Behind It (Stops when playback pauses!) */}
                      <div
                        className={`relative flex items-center justify-center ${
                          isCompactMode
                            ? 'w-44 h-44 sm:w-52 sm:h-52 shrink-0'
                            : 'w-60 h-60 sm:w-72 sm:h-72 lg:w-80 lg:h-80'
                        }`}
                        style={{ '--beat-duration': beatDurationSec } as React.CSSProperties}
                      >
                        {/* Outer Beat-Reactive Halo */}
                        <div
                          aria-hidden="true"
                          className={`absolute -inset-4 rounded-3xl ${beatAnimClass}`}
                          style={{
                            background:
                              'radial-gradient(circle, var(--adaptive-glow-1) 0%, transparent 70%)',
                          }}
                        />

                        {/* Primary Spinning Geometric Diamond */}
                        <div
                          aria-hidden="true"
                          className={`absolute inset-2 rounded-3xl border-2 border-sky-300/50 bg-gradient-to-br from-sky-400/20 via-slate-200/10 to-sky-300/25 shadow-[0_0_48px_rgba(125,211,252,0.26)] ${diamondAnimClass}`}
                          style={{
                            clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
                          }}
                        />
                        <div
                          aria-hidden="true"
                          className={`absolute -inset-2 rounded-3xl border border-slate-200/35 ${diamondAnimClass}`}
                          style={{
                            clipPath: 'polygon(50% 2%, 98% 50%, 50% 98%, 2% 50%)',
                            animationDirection: 'reverse',
                          }}
                        />

                        {/* Vinyl Disc for Vinyl Turntable design */}
                        {isVinylMode && (
                          <div
                            aria-hidden="true"
                            className={`absolute -right-8 w-[88%] h-[88%] rounded-full bg-gradient-to-br from-zinc-900 via-zinc-800 to-black border-2 border-zinc-600/40 shadow-2xl flex items-center justify-center ${vinylAnimClass}`}
                          >
                            <div className="w-1/3 h-1/3 rounded-full bg-primary/40 border border-white/30" />
                          </div>
                        )}

                        {/* Rounded Square Album Cover */}
                        <motion.div
                          key={currentTrack.id}
                          initial={{ scale: 0.92, opacity: 0.7 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                          className={`relative z-10 w-[82%] h-[82%] rounded-2xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.6)] ${
                            isPrism
                              ? 'border-2 border-white/35 ring-4 ring-primary/25'
                              : 'border border-white/15'
                          }`}
                        >
                          <ArtworkImage
                            src={currentTrack.artworkUrl}
                            alt={currentTrack.artworkAlt}
                            className="w-full h-full object-cover"
                          />
                        </motion.div>
                      </div>

                      {/* Track Meta + Live Audio Spectrum + Scrubber + Transport */}
                      <div className="w-full max-w-[360px] space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <h2 className="font-display text-lg sm:text-xl font-bold text-on-surface truncate">
                              {currentTrack.title}
                            </h2>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  openArtistProfile(currentTrack.artistId, currentTrack.artist)
                                }
                                className="text-sm text-on-surface-variant hover:text-primary transition-colors truncate cursor-pointer"
                              >
                                {currentTrack.artist}
                              </button>
                              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white/10 text-primary font-semibold">
                                {currentTrack.bpm
                                  ? `${currentTrack.bpm} BPM`
                                  : `${currentTrack.source.toUpperCase()} LIVE`}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <motion.button
                              whileTap={{ scale: 0.85 }}
                              type="button"
                              onClick={() => toggleLikeTrack(currentTrack)}
                              title={isLiked ? 'In Liked Songs' : 'Add to Liked Songs'}
                              className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                                isLiked
                                  ? 'bg-primary/20 border-primary/40 text-primary'
                                  : 'bg-white/10 border-white/10 text-on-surface hover:bg-white/15'
                              }`}
                            >
                              {isLiked ? (
                                <Heart className="w-4 h-4 fill-current" />
                              ) : (
                                <Plus className="w-4 h-4" />
                              )}
                            </motion.button>
                            <motion.button
                              whileTap={{ scale: 0.85 }}
                              type="button"
                              onClick={() => cacheTrackOffline(currentTrack)}
                              title={
                                isCached
                                  ? 'Cached offline with preloaded lyrics'
                                  : 'Download offline with preloaded lyrics'
                              }
                              className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                                isCached
                                  ? 'bg-primary/20 border-primary/40 text-primary'
                                  : 'bg-white/10 border-white/10 text-on-surface hover:bg-white/15'
                              }`}
                            >
                              <Download className="w-4 h-4" />
                            </motion.button>
                          </div>
                        </div>

                        {/* Real Live Audio Spectrum Visualizer */}
                        {(isKinetic || isPlaying) && (
                          <div className="h-7 flex items-end justify-between gap-1 px-0.5">
                            {spectrumBins.map((val, idx) => (
                              <div
                                key={idx}
                                className="flex-1 rounded-full transition-transform duration-75 origin-bottom"
                                style={{
                                  height: '100%',
                                  transform: `scaleY(${val.toFixed(2)})`,
                                  backgroundColor: 'var(--adaptive-primary)',
                                  opacity: 0.55 + val * 0.45,
                                }}
                              />
                            ))}
                          </div>
                        )}

                        {/* Scrubber */}
                        <div className="space-y-1.5">
                          <div
                            className="h-1.5 w-full rounded-full bg-white/15 cursor-pointer relative overflow-hidden"
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              const ratio = Math.max(
                                0,
                                Math.min(1, (e.clientX - rect.left) / rect.width)
                              );
                              seekTo(ratio * totalDur);
                            }}
                          >
                            <div
                              className="h-full rounded-full transition-all duration-100"
                              style={{
                                width: `${progressPct}%`,
                                backgroundColor: 'var(--adaptive-primary)',
                              }}
                            />
                          </div>
                          <div className="flex justify-between text-[11px] font-mono text-on-surface-variant tabular-nums">
                            <span>{formatTime(currentTime)}</span>
                            <span>{formatTime(totalDur)}</span>
                          </div>
                        </div>

                        {/* Transport */}
                        <div className="flex items-center justify-between px-2">
                          <button
                            type="button"
                            onClick={toggleShuffle}
                            aria-label="Shuffle"
                            className={`p-2 rounded-lg transition-colors cursor-pointer ${
                              shuffle
                                ? 'text-primary'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            <Shuffle className="w-4 h-4" />
                          </button>
                          <motion.button
                            whileTap={{ scale: 0.88 }}
                            type="button"
                            onClick={prevTrack}
                            aria-label="Previous"
                            className="p-2 text-on-surface hover:text-primary transition-colors cursor-pointer"
                          >
                            <SkipBack className="w-6 h-6 fill-current" />
                          </motion.button>
                          <motion.button
                            whileHover={{ scale: 1.07 }}
                            whileTap={{ scale: 0.92 }}
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? 'Pause' : 'Play'}
                            className="w-12 h-12 rounded-2xl bg-on-surface text-background flex items-center justify-center shadow-xl cursor-pointer"
                          >
                            {isPlaying ? (
                              <Pause className="w-6 h-6 fill-current" />
                            ) : (
                              <Play className="w-6 h-6 fill-current ml-0.5" />
                            )}
                          </motion.button>
                          <motion.button
                            whileTap={{ scale: 0.88 }}
                            type="button"
                            onClick={nextTrack}
                            aria-label="Next"
                            className="p-2 text-on-surface hover:text-primary transition-colors cursor-pointer"
                          >
                            <SkipForward className="w-6 h-6 fill-current" />
                          </motion.button>
                          <button
                            type="button"
                            onClick={cycleRepeat}
                            aria-label="Repeat"
                            className={`p-2 rounded-lg transition-colors cursor-pointer relative ${
                              repeat !== 'off'
                                ? 'text-primary'
                                : 'text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            <Repeat className="w-4 h-4" />
                            {repeat === 'one' && (
                              <span className="absolute top-1 right-1 text-[8px] font-bold">1</span>
                            )}
                          </button>
                        </div>

                        {/* Volume */}
                        <div className="flex items-center gap-3 px-4">
                          <button
                            type="button"
                            onClick={toggleMute}
                            aria-label={isMuted ? 'Unmute' : 'Mute'}
                            className="text-on-surface-variant hover:text-on-surface cursor-pointer"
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
                            className="w-full accent-primary h-1 cursor-pointer"
                          />
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Right Column: Live Synchronized WBW / LBL Lyrics */}
              {!isCompactMode && (
                <div
                  className={`${
                    isCenteredStage ? 'w-full max-h-[34vh]' : 'lg:col-span-7 max-h-[66vh]'
                  } overflow-y-auto no-scrollbar py-6 space-y-6`}
                >
                  {lyricsStatus === 'loading' ? (
                    <div className="space-y-4 py-10">
                      <div className="flex items-center gap-2 text-xs font-mono text-primary">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Fetching live time-synced lyrics from {activeProvider?.nickname}...</span>
                      </div>
                      {[1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className="h-8 rounded-lg bg-white/10 animate-pulse"
                          style={{ width: `${65 + (n % 3) * 12}%` }}
                        />
                      ))}
                    </div>
                  ) : currentLyrics.length === 0 ? (
                    <div className="rounded-2xl bg-white/5 border border-white/10 p-8 space-y-4 max-w-lg">
                      <Music2 className="w-8 h-8 text-primary opacity-80" />
                      <div className="space-y-1.5">
                        <h3 className="font-display text-lg font-bold text-white">
                          No live synced lyrics found for this track
                        </h3>
                        <p className="text-xs text-white/65 leading-relaxed">
                          Upstream lyric providers returned no matches for &ldquo;{currentTrack.title}
                          &rdquo;. You can retry fetching or stamp custom LBL/WBW timestamps in
                          Lyrics Sync Studio.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleRefetch}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Refetch Lyrics</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowFullscreenPlayer(false);
                            setActiveView('studio');
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-semibold cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Open Sync Studio</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    currentLyrics.map((line, idx) => {
                      const isActive = idx === activeLineIndex;
                      const isPast = idx < activeLineIndex;

                      return (
                        <button
                          key={line.id}
                          ref={isActive ? activeLineRef : null}
                          type="button"
                          onClick={() => seekTo(Math.max(0, line.time - lyricOffset))}
                          className={`block w-full text-left font-display font-bold leading-[1.2] tracking-tight transition-all duration-300 cursor-pointer ${
                            playerDesignId === 'studio-teleprompter'
                              ? 'text-3xl sm:text-4xl'
                              : 'text-2xl sm:text-3xl lg:text-[2.1rem]'
                          } ${
                            isActive
                              ? 'text-white scale-[1.01] origin-left'
                              : isPast
                              ? 'text-white/30 hover:text-white/60'
                              : 'text-white/40 hover:text-white/75'
                          }`}
                        >
                          {lyricsFormat === 'wbw' && line.words && line.words.length > 0 ? (
                            <span className="inline-flex flex-wrap gap-x-2 gap-y-1">
                              {line.words.map((word, wIdx) => {
                                const sung = isActive && effectiveTime >= word.start;
                                const currentlySinging =
                                  isActive &&
                                  effectiveTime >= word.start &&
                                  effectiveTime <= word.end + 0.25;
                                return (
                                  <span
                                    key={`${line.id}-w-${wIdx}`}
                                    className={`inline-block transition-all duration-150 ${
                                      currentlySinging
                                        ? 'text-primary drop-shadow-[0_0_14px_rgba(125,211,252,0.75)] scale-[1.06]'
                                        : sung
                                        ? 'text-white'
                                        : isActive
                                        ? 'text-white/45'
                                        : ''
                                    }`}
                                  >
                                    {word.text}
                                  </span>
                                );
                              })}
                            </span>
                          ) : (
                            line.text
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
