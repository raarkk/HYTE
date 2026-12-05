import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Cast,
  ChevronLeft,
  ChevronRight,
  Heart,
  Languages,
  ListMusic,
  Maximize2,
  Minus,
  Monitor,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Tv,
  Unplug,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatTime, useApp } from '../context/AppContext';
import { AudioProfileId } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

const REMOTE_EQ_OPTIONS: Array<{ id: AudioProfileId; label: string; desc: string }> = [
  { id: 'flat', label: '<FLAT>', desc: 'Neutral studio reference' },
  { id: 'speech', label: 'Speech', desc: 'Vocal presence boost (+6.5dB)' },
  { id: 'instrumental', label: 'Instrumental', desc: 'Recessed vocal, rich instruments' },
  { id: 'rock', label: 'Rock', desc: 'Punchy bass & upper mids' },
  { id: 'stadium', label: 'Stadium', desc: 'Live concert hall reverb & arena EQ' },
];

export const NearbyRemoteHudModal: React.FC = () => {
  const {
    connectedNearbyDevice,
    showRemoteHud,
    setShowRemoteHud,
    setShowNearbyModal,
    disconnectNearbyDevice,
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
    audioProfile,
    setAudioProfile,
    lyricsFormat,
    setLyricsFormat,
    lyricOffset,
    adjustLyricOffset,
    showTranslatedLyrics,
    setShowTranslatedLyrics,
    showRomanizedLyrics,
    setShowRomanizedLyrics,
    providers,
    activeProviderId,
    lyricMatchIndex,
    lyricMatchTotal,
    cycleLyricProvider,
    refetchLyrics,
    sendNearbyCommand,
    likedTrackIds,
    toggleLikeTrack,
    queue,
    playTrack,
    reorderQueuePlayNext,
    setShowFullscreenPlayer,
    setActiveView,
  } = useApp();

  const totalDur = playbackDuration > 0 ? playbackDuration : currentTrack?.duration || 180;
  const remainingSec = Math.max(0, totalDur - workerTime);
  const progressPct = totalDur > 0 ? Math.min(100, Math.max(0, (workerTime / totalDur) * 100)) : 0;
  const isLiked = currentTrack ? likedTrackIds.includes(currentTrack.id) : false;
  const activeEq = REMOTE_EQ_OPTIONS.find((p) => p.id === audioProfile) || REMOTE_EQ_OPTIONS[0];
  const activeProvider =
    providers.find((p) => p.id === activeProviderId) ||
    providers.find((p) => p.enabled) ||
    providers[0];

  return (
    <AnimatePresence>
      {showRemoteHud && connectedNearbyDevice && (
        <motion.div
          key="remote-hud-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[58] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowRemoteHud(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label={`Remote Control for ${connectedNearbyDevice.name}`}
            className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-2xl glass-panel border border-outline-variant p-4 sm:p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Sheet Drag Handle */}
            <div className="sm:hidden w-10 h-1.5 rounded-full bg-white/20 mx-auto" />

            {/* Connected Receiver Header */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/35 text-primary flex items-center justify-center shrink-0">
                  {connectedNearbyDevice.deviceType === 'tv' ? (
                    <Tv className="w-5 h-5" />
                  ) : (
                    <Monitor className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-bold text-on-surface truncate">
                    {connectedNearbyDevice.name}
                  </h2>
                  <p className="text-[11px] text-on-surface-variant truncate">
                    {connectedNearbyDevice.deviceType.toUpperCase()} Receiver · Live Two-Way Remote
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowRemoteHud(false);
                    setShowNearbyModal(true);
                  }}
                  aria-label="Switch Receiver"
                  title="Switch Cast Receiver"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 text-on-surface-variant hover:text-on-surface flex items-center justify-center cursor-pointer"
                >
                  <Cast className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={disconnectNearbyDevice}
                  aria-label="Disconnect Remote"
                  title="Disconnect from receiver"
                  className="min-h-[40px] px-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-300 hover:bg-rose-500/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Unplug className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRemoteHud(false)}
                  aria-label="Close Remote HUD"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 text-on-surface-variant hover:text-on-surface flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Now Playing + Scrubber */}
            {currentTrack ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-14 h-14 rounded-xl overflow-hidden border border-outline-variant shrink-0 bg-black/40">
                      <ArtworkImage
                        src={currentTrack.artworkUrl}
                        alt={currentTrack.artworkAlt}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-on-surface truncate">
                        {currentTrack.title}
                      </p>
                      <p className="text-xs text-on-surface-variant truncate">
                        {currentTrack.artist} · {currentTrack.album}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleLikeTrack(currentTrack)}
                      aria-label={isLiked ? 'Unlike' : 'Like'}
                      className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center cursor-pointer ${
                        isLiked
                          ? 'bg-primary/20 text-primary border border-primary/40'
                          : 'bg-white/10 text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowRemoteHud(false);
                        setShowFullscreenPlayer(true);
                      }}
                      aria-label="Open Fullscreen Lyrics"
                      title="Open Fullscreen Lyrics"
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 text-on-surface-variant hover:text-on-surface flex items-center justify-center cursor-pointer"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div
                    className="h-2.5 w-full rounded-full bg-white/15 cursor-pointer relative overflow-hidden"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      seekTo(ratio * totalDur);
                    }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-100"
                      style={{
                        width: `${progressPct}%`,
                        backgroundColor: 'var(--adaptive-primary, #f8fafc)',
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-on-surface-variant tabular-nums">
                    <span>{formatTime(workerTime)}</span>
                    <span>-{formatTime(remainingSec)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-on-surface-variant py-2">
                Select any track on your device to play on {connectedNearbyDevice.name}.
              </p>
            )}

            {/* Transport Row */}
            <div className="flex items-center justify-between gap-2 px-1 py-1">
              <button
                type="button"
                onClick={toggleShuffle}
                aria-label="Toggle Shuffle"
                aria-pressed={shuffle}
                className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center cursor-pointer ${
                  shuffle
                    ? 'bg-primary/20 text-primary border border-primary/40'
                    : 'bg-white/5 text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Shuffle className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={prevTrack}
                aria-label="Previous Track"
                className="min-h-[48px] min-w-[48px] rounded-xl bg-white/10 text-on-surface hover:bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="min-h-[52px] min-w-[68px] rounded-2xl bg-on-surface text-background flex items-center justify-center shadow-lg cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-6 h-6 fill-current" />
                ) : (
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={nextTrack}
                aria-label="Next Track"
                className="min-h-[48px] min-w-[48px] rounded-xl bg-white/10 text-on-surface hover:bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={cycleRepeat}
                aria-label="Cycle Repeat Mode"
                className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center cursor-pointer relative ${
                  repeat !== 'off'
                    ? 'bg-primary/20 text-primary border border-primary/40'
                    : 'bg-white/5 text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Repeat className="w-4 h-4" />
                {repeat === 'one' && (
                  <span className="absolute top-1.5 right-1.5 text-[9px] font-bold">1</span>
                )}
              </button>
            </div>

            {/* Volume & Mute */}
            <div className="rounded-xl bg-black/30 border border-outline-variant px-3.5 py-2.5 flex items-center gap-3">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute receiver' : 'Mute receiver'}
                className="min-h-[40px] min-w-[40px] rounded-lg bg-white/10 text-on-surface flex items-center justify-center cursor-pointer shrink-0"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-300" />
                ) : (
                  <Volume2 className="w-4 h-4 text-primary" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={isMuted ? 0 : volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="Remote Volume"
                className="w-full accent-white h-2 cursor-pointer"
              />
              <span className="font-mono text-xs text-on-surface-variant tabular-nums w-10 text-right shrink-0">
                {Math.round((isMuted ? 0 : volume) * 100)}%
              </span>
            </div>

            {/* Playback Speed (0.5x – 2x Live Synced) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-on-surface">Playback Speed</span>
                <span className="font-mono text-[11px] text-primary tabular-nums">{playbackRate}x</span>
              </div>
              <div
                role="tablist"
                aria-label="Remote Playback Speed"
                className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-black/45 border border-outline-variant"
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => {
                  const active = Math.abs(playbackRate - rate) < 0.05;
                  return (
                    <button
                      key={rate}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPlaybackRate(rate)}
                      className={`min-h-[36px] rounded-lg text-[11px] font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-on-surface text-background shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface hover:bg-white/5'
                      }`}
                    >
                      {rate}x
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Studio EQ Audio Profiles (Live Synced) */}
            <div className="space-y-2 pt-1 border-t border-outline-variant">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-primary" />
                  <span className="text-xs font-bold text-on-surface">Studio Sound EQ</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-on-surface-variant truncate max-w-[170px]">
                    {activeEq.desc}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRemoteHud(false);
                      setActiveView('studio');
                    }}
                    className="text-[11px] font-semibold text-primary hover:underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Open Studio
                  </button>
                </div>
              </div>

              <div
                role="tablist"
                aria-label="Remote Studio EQ Modes"
                className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 p-1 rounded-xl bg-black/45 border border-outline-variant"
              >
                {REMOTE_EQ_OPTIONS.map((opt) => {
                  const active = audioProfile === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setAudioProfile(opt.id)}
                      className={`min-h-[40px] px-2 py-2 rounded-lg text-[11px] font-mono font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-on-surface text-background shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface hover:bg-white/5'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lyrics, Sync Offset, Translation, Romanization & Provider */}
            <div className="space-y-2.5 pt-1 border-t border-outline-variant">
              <span className="text-xs font-bold text-on-surface block">
                Remote Lyrics &amp; Timing
              </span>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/30 border border-outline-variant">
                  <span className="text-xs font-medium text-on-surface">Mode</span>
                  <div className="flex items-center rounded-lg bg-white/10 p-0.5 font-mono text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setLyricsFormat('lbl')}
                      className={`px-2.5 py-1.5 rounded-md cursor-pointer ${
                        lyricsFormat === 'lbl' ? 'bg-on-surface text-background' : 'text-white/70'
                      }`}
                    >
                      LBL
                    </button>
                    <button
                      type="button"
                      onClick={() => setLyricsFormat('wbw')}
                      className={`px-2.5 py-1.5 rounded-md cursor-pointer ${
                        lyricsFormat === 'wbw' ? 'bg-on-surface text-background' : 'text-white/70'
                      }`}
                    >
                      WBW
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/30 border border-outline-variant">
                  <span className="font-mono text-xs text-primary tabular-nums">
                    {lyricOffset > 0 ? `+${lyricOffset.toFixed(2)}s` : `${lyricOffset.toFixed(2)}s`}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => adjustLyricOffset(-0.25)}
                      aria-label="Delay lyrics 0.25s"
                      className="w-8 h-8 rounded-lg bg-white/10 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustLyricOffset(0.25)}
                      aria-label="Advance lyrics 0.25s"
                      className="w-8 h-8 rounded-lg bg-white/10 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowRomanizedLyrics(!showRomanizedLyrics)}
                  aria-pressed={showRomanizedLyrics}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border flex items-center justify-between text-xs font-semibold cursor-pointer ${
                    showRomanizedLyrics
                      ? 'bg-primary/15 border-primary/40 text-primary'
                      : 'bg-black/30 border-outline-variant text-on-surface-variant'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Romanize</span>
                  </span>
                  <span className="font-mono text-[10px]">
                    {showRomanizedLyrics ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowTranslatedLyrics(!showTranslatedLyrics)}
                  aria-pressed={showTranslatedLyrics}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border flex items-center justify-between text-xs font-semibold cursor-pointer ${
                    showTranslatedLyrics
                      ? 'bg-primary/15 border-primary/40 text-primary'
                      : 'bg-black/30 border-outline-variant text-on-surface-variant'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Languages className="w-3.5 h-3.5" />
                    <span>Translate</span>
                  </span>
                  <span className="font-mono text-[10px]">
                    {showTranslatedLyrics ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/30 border border-outline-variant">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => cycleLyricProvider(-1)}
                    aria-label="Previous lyric provider"
                    className="w-9 h-9 rounded-lg bg-white/10 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="px-2 min-w-0">
                    <p className="text-xs font-semibold text-on-surface truncate">
                      {activeProvider?.nickname || 'Unison'}
                    </p>
                    <p className="text-[10px] font-mono text-on-surface-variant tabular-nums">
                      {lyricMatchTotal > 0 ? `Match ${lyricMatchIndex}/${lyricMatchTotal}` : 'Auto sync'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => cycleLyricProvider(1)}
                    aria-label="Next lyric provider"
                    className="w-9 h-9 rounded-lg bg-white/10 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (currentTrack) {
                      void refetchLyrics(currentTrack.id);
                      void sendNearbyCommand({ type: 'refetchLyrics', trackId: currentTrack.id });
                    }
                  }}
                  className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/18 text-xs font-semibold text-on-surface inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refetch</span>
                </button>
              </div>
            </div>

            {/* Up Next Queue (Synced from Receiver) */}
            <div className="space-y-2 pt-1 border-t border-outline-variant">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ListMusic className="w-4 h-4 text-primary" />
                  <span className="text-xs font-bold text-on-surface">
                    Up Next on {connectedNearbyDevice.name}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-on-surface-variant tabular-nums">
                  {queue.length} tracks
                </span>
              </div>

              {queue.length === 0 ? (
                <p className="text-xs text-on-surface-variant py-2">
                  Queue is empty. Pick any song on Home or Search to cast it.
                </p>
              ) : (
                <div className="space-y-1 max-h-44 overflow-y-auto no-scrollbar">
                  {queue.slice(0, 10).map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-white/5"
                    >
                      <button
                        type="button"
                        onClick={() => playTrack(t, 0)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
                          <ArtworkImage
                            src={t.artworkUrl}
                            alt={t.artworkAlt}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-on-surface truncate">
                            {t.title}
                          </p>
                          <p className="text-[11px] text-on-surface-variant truncate">
                            {t.artist} · {t.durationFormatted}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => reorderQueuePlayNext(t.id)}
                        className="min-h-[36px] px-2.5 rounded-lg bg-white/10 hover:bg-white/18 text-[11px] font-medium text-on-surface-variant hover:text-on-surface cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        Play next
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
