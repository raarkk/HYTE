import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Cast,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderPlus,
  Heart,
  Languages,
  ListMusic,
  Loader2,
  MessageSquareQuote,
  Minus,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Repeat,
  RotateCcw,
  Settings2,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Upload,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatTime, useApp } from '../context/AppContext';
import { LyricLine, SongVisualEffectId, SpinningShapeId, WordTiming } from '../types/music';
import { binarySearchLineIndex, binarySearchWordIndex } from '../utils/lyricsEngine';
import { hasNonLatinScript } from '../utils/romanizer';
import { getSongFontProfile } from '../utils/songFonts';
import {
  buildGlitchedLyricDisplay,
  corruptCrazinessText,
  hashGlitchSeed,
  pickNoEscapeStaticPhrase,
} from '../utils/noEscapeGlitch';
import { ArtworkImage } from './ArtworkImage';

const BOKEH_PARTICLES = [
  { x: '8%', y: '14%', size: 8, delay: '0s', alt: false },
  { x: '88%', y: '18%', size: 10, delay: '0.7s', alt: true },
  { x: '92%', y: '78%', size: 7, delay: '1.3s', alt: false },
  { x: '10%', y: '82%', size: 9, delay: '1.9s', alt: true },
  { x: '50%', y: '4%', size: 6, delay: '0.4s', alt: true },
  { x: '48%', y: '94%', size: 7, delay: '1.5s', alt: false },
];

const SongCoverEffects: React.FC<{
  effectId: SongVisualEffectId;
  isPlaying: boolean;
}> = ({ effectId, isPlaying }) => {
  const pausedClass = isPlaying ? '' : 'cover-fx-paused';

  if (effectId === 'beat-halo') {
    return (
      <div aria-hidden="true" className="absolute -inset-6 pointer-events-none">
        <div
          className={`absolute inset-2 rounded-3xl border-2 cover-fx-beat-ring ${pausedClass}`}
          style={{
            borderColor: 'var(--adaptive-primary, #e2e8f0)',
            boxShadow: '0 0 28px var(--adaptive-glow-1, rgba(226,232,240,0.45))',
          }}
        />
        <div
          className={`absolute inset-4 rounded-3xl border cover-fx-beat-ring-delay ${pausedClass}`}
          style={{
            borderColor: 'var(--adaptive-secondary, #94a3b8)',
          }}
        />
      </div>
    );
  }

  if (effectId === 'aurora-drift') {
    return (
      <div aria-hidden="true" className="absolute -inset-7 pointer-events-none flex items-center justify-center">
        <div
          className={`w-full h-full rounded-full blur-xl opacity-70 cover-fx-aurora ${pausedClass}`}
          style={{
            background:
              'conic-gradient(from 0deg, var(--adaptive-primary, #e2e8f0), transparent 32%, var(--adaptive-secondary, #94a3b8), transparent 68%, var(--adaptive-primary, #e2e8f0))',
          }}
        />
      </div>
    );
  }

  if (effectId === 'prism-refract') {
    return (
      <div aria-hidden="true" className="absolute -inset-6 pointer-events-none flex items-center justify-center">
        <div
          className={`w-full h-full rounded-full opacity-55 blur-md cover-fx-prism ${pausedClass}`}
          style={{
            background:
              'conic-gradient(from 45deg, transparent 0deg 35deg, var(--adaptive-primary, #e2e8f0) 60deg, transparent 90deg 155deg, var(--adaptive-secondary, #94a3b8) 185deg, transparent 220deg 285deg, rgba(255,255,255,0.45) 310deg, transparent 345deg)',
          }}
        />
      </div>
    );
  }

  if (effectId === 'stardust-bokeh') {
    return (
      <div aria-hidden="true" className="absolute -inset-6 pointer-events-none">
        {BOKEH_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className={`absolute rounded-full cover-fx-bokeh ${pausedClass}`}
            style={{
              left: p.x,
              top: p.y,
              width: p.size,
              height: p.size,
              animationDelay: p.delay,
              backgroundColor: p.alt
                ? 'var(--adaptive-secondary, #94a3b8)'
                : 'var(--adaptive-primary, #e2e8f0)',
              boxShadow: '0 0 14px var(--adaptive-primary, #e2e8f0)',
            }}
          />
        ))}
      </div>
    );
  }

  // 'mono-edge': Sleek specular orbital ring sweep
  return (
    <div aria-hidden="true" className="absolute -inset-5 pointer-events-none flex items-center justify-center">
      <div
        className={`w-full h-full rounded-[32px] p-[2px] opacity-75 cover-fx-specular ${pausedClass}`}
        style={{
          background:
            'conic-gradient(from 0deg, var(--adaptive-primary, #ffffff) 0deg, transparent 95deg, var(--adaptive-secondary, #94a3b8) 180deg, transparent 285deg, var(--adaptive-primary, #ffffff) 360deg)',
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
        }}
      />
    </div>
  );
};

const DualAlbumGlowRings: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute -inset-5 sm:-inset-6 flex items-center justify-center"
  >
    <div
      className="album-dual-ring-outer absolute inset-0 rounded-full blur-[5px]"
      style={{
        background:
          'conic-gradient(from 0deg, var(--adaptive-primary, #e2e8f0) 0deg, transparent 78deg, var(--adaptive-secondary, #94a3b8) 172deg, transparent 255deg, var(--adaptive-primary, #e2e8f0) 360deg)',
        padding: '4px',
        WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
        WebkitMaskComposite: 'xor',
        maskComposite: 'exclude',
        boxShadow: '0 0 30px var(--adaptive-glow-1, rgba(226,232,240,0.48))',
      }}
    />
    <div
      className="album-dual-ring-inner absolute inset-2 rounded-full blur-[1px]"
      style={{
        background:
          'conic-gradient(from 140deg, var(--adaptive-secondary, #94a3b8) 0deg, var(--adaptive-primary, #e2e8f0) 92deg, transparent 180deg, var(--adaptive-secondary, #94a3b8) 268deg, transparent 348deg)',
        padding: '2.5px',
        WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
        WebkitMaskComposite: 'xor',
        maskComposite: 'exclude',
        boxShadow:
          '0 0 24px var(--adaptive-glow-2, rgba(148,163,184,0.38)), inset 0 0 16px var(--adaptive-glow-1, rgba(226,232,240,0.28))',
      }}
    />
  </div>
);

const SpinningBackdropShape: React.FC<{
  shapeId: SpinningShapeId;
  animClass: string;
  isPlaying: boolean;
}> = ({ shapeId, animClass, isPlaying }) => {
  const counterClass = isPlaying && animClass === 'shape-spin-active'
    ? 'shape-counter-active'
    : 'shape-counter-paused';

  const shapeSvg = (() => {
    switch (shapeId) {
      case 'starburst':
        return (
          <polygon
            points="120,4 142,46 188,22 178,70 228,84 192,120 226,158 176,166 172,216 130,188 94,228 80,178 30,192 52,144 6,120 52,96 30,48 80,62 94,12"
            fill="var(--adaptive-glow-1, rgba(226,232,240,0.18))"
            stroke="var(--adaptive-primary, #e2e8f0)"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        );
      case 'orbital-flower':
        return (
          <g
            fill="var(--adaptive-glow-1, rgba(226,232,240,0.14))"
            stroke="var(--adaptive-primary, #e2e8f0)"
            strokeWidth="2"
          >
            <ellipse cx="120" cy="120" rx="108" ry="44" />
            <ellipse cx="120" cy="120" rx="108" ry="44" transform="rotate(60 120 120)" />
            <ellipse cx="120" cy="120" rx="108" ry="44" transform="rotate(120 120 120)" />
          </g>
        );
      case 'hexagon':
        return (
          <polygon
            points="120,6 220,63 220,177 120,234 20,177 20,63"
            fill="var(--adaptive-glow-1, rgba(226,232,240,0.15))"
            stroke="var(--adaptive-primary, #e2e8f0)"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        );
      case 'octagon':
        return (
          <polygon
            points="74,8 166,8 232,74 232,166 166,232 74,232 8,166 8,74"
            fill="var(--adaptive-glow-1, rgba(226,232,240,0.15))"
            stroke="var(--adaptive-primary, #e2e8f0)"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        );
      case 'prism-diamond':
        return (
          <g>
            <polygon
              points="120,4 236,120 120,236 4,120"
              fill="var(--adaptive-glow-1, rgba(226,232,240,0.16))"
              stroke="var(--adaptive-primary, #e2e8f0)"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <polygon
              points="120,24 216,120 120,216 24,120"
              fill="none"
              stroke="var(--adaptive-secondary, #cbd5e1)"
              strokeOpacity="0.65"
              strokeWidth="1.4"
            />
          </g>
        );
      case 'squircle':
      default:
        return (
          <rect
            x="14"
            y="14"
            width="212"
            height="212"
            rx="72"
            ry="72"
            fill="var(--adaptive-glow-1, rgba(226,232,240,0.15))"
            stroke="var(--adaptive-primary, #e2e8f0)"
            strokeWidth="2.4"
          />
        );
    }
  })();

  return (
    <div
      aria-hidden="true"
      className="absolute -inset-4 sm:-inset-5 pointer-events-none flex items-center justify-center"
    >
      <svg
        viewBox="0 0 240 240"
        className={`w-full h-full ${isPlaying ? 'opacity-90' : 'opacity-60'} transition-opacity duration-300 ${animClass}`}
        style={{
          filter: 'drop-shadow(0 0 22px var(--adaptive-primary, rgba(226,232,240,0.42)))',
        }}
      >
        {shapeSvg}
      </svg>
      <svg
        viewBox="0 0 240 240"
        className={`absolute inset-1.5 w-[calc(100%-0.75rem)] h-[calc(100%-0.75rem)] opacity-65 ${counterClass}`}
      >
        <circle
          cx="120"
          cy="120"
          r="109"
          fill="none"
          stroke="var(--adaptive-secondary, #cbd5e1)"
          strokeWidth="1.25"
          strokeDasharray="6 10"
        />
      </svg>
    </div>
  );
};

function getLineWords(line: LyricLine): WordTiming[] {
  if (line.isPause) return [];
  if (line.words && line.words.length > 0) return line.words;
  return [];
}

const LyricBloodSplatterSvg: React.FC<{ variant: 0 | 1 | 2 | 3; anchorPct: number }> = ({
  variant,
  anchorPct,
}) => {
  return (
    <svg
      viewBox="0 0 180 64"
      aria-hidden="true"
      className="no-escape-blood pointer-events-none absolute top-1/2 -translate-y-1/2 w-32 sm:w-44 h-12 sm:h-16 opacity-80 z-20"
      style={{ left: `${Math.min(72, Math.max(4, anchorPct))}%` }}
      fill="none"
    >
      {variant === 0 && (
        <>
          <path
            d="M14 28 C34 12, 68 18, 84 30 C98 40, 128 24, 146 34 C122 44, 88 42, 54 46 C32 48, 8 38, 14 28 Z"
            fill="#991b1b"
            opacity="0.82"
          />
          <path d="M52 40 L53 60 C53 63, 49 63, 49 60 Z" fill="#dc2626" opacity="0.85" />
          <circle cx="158" cy="24" r="3.5" fill="#dc2626" opacity="0.82" />
          <circle cx="102" cy="14" r="2.8" fill="#b91c1c" opacity="0.78" />
        </>
      )}
      {variant === 1 && (
        <>
          <path
            d="M28 16 C56 24, 86 10, 114 26 C132 36, 98 46, 62 38 C40 33, 20 26, 28 16 Z"
            fill="#7f1d1d"
            opacity="0.86"
          />
          <circle cx="16" cy="36" r="4.5" fill="#dc2626" opacity="0.8" />
          <circle cx="136" cy="18" r="3" fill="#ef4444" opacity="0.72" />
          <path d="M88 34 L90 58 C90 61, 86 61, 86 58 Z" fill="#991b1b" opacity="0.84" />
        </>
      )}
      {variant === 2 && (
        <>
          <path
            d="M8 32 C42 20, 74 28, 108 18 C134 10, 166 22, 144 38 C114 52, 52 44, 8 32 Z"
            fill="#991b1b"
            opacity="0.8"
          />
          <circle cx="64" cy="12" r="3" fill="#dc2626" opacity="0.82" />
          <circle cx="154" cy="44" r="3.5" fill="#b91c1c" opacity="0.76" />
        </>
      )}
      {variant === 3 && (
        <>
          <path
            d="M36 24 C66 8, 94 26, 126 20 C142 17, 134 42, 98 44 C64 46, 30 38, 36 24 Z"
            fill="#7f1d1d"
            opacity="0.84"
          />
          <circle cx="20" cy="22" r="3.2" fill="#dc2626" opacity="0.8" />
          <circle cx="146" cy="30" r="4" fill="#b91c1c" opacity="0.78" />
          <path d="M62 40 L63 59 C63 62, 59 62, 59 59 Z" fill="#dc2626" opacity="0.8" />
        </>
      )}
    </svg>
  );
};

export const FullscreenPlayerModal: React.FC = () => {
  const {
    showFullscreenPlayer,
    setShowFullscreenPlayer,
    setShowQueueDrawer,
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
    dislikedTrackIds,
    trackDetailsMap,
    fetchTrackDetails,
    toggleTrackReaction,
    toggleLikeTrack,
    currentLyrics,
    lyricsStatus,
    lyricsFormat,
    setLyricsFormat,
    showTranslatedLyrics,
    setShowTranslatedLyrics,
    showRomanizedLyrics,
    setShowRomanizedLyrics,
    translateLyricsForTrack,
    lyricOffset,
    adjustLyricOffset,
    providers,
    getTrackProviders,
    hasTrackProviderOverrides,
    toggleProviderForTrack,
    resetTrackProviderOverrides,
    activeProviderId,
    lyricMatchIndex,
    lyricMatchTotal,
    cycleLyricProvider,
    refetchLyrics,
    searchResults,
    recentSearches,
    openArtistProfile,
    openMusicTrackPage,
    cacheTrackOffline,
    attachOfflineAudioFile,
    saveTrackToLocalFolder,
    offlineCache,
    offlineAudioIds,
    activeDownloads,
    autoSongEffects,
    batterySaverActive,
    performanceMode,
    connectedNearbyDevice,
    setShowNearbyModal,
    showNearbyModal,
    showRemoteHud,
    setShowRemoteHud,
    showQueueDrawer,
    sendNearbyCommand,
    isOffline,
    noEscapeActive,
    noEscapeStaticBurst,
    noEscapeGlitchTick,
  } = useApp();

  const [mobileStage, setMobileStage] = useState<'cover' | 'lyrics'>('cover');
  const [showLyricSettings, setShowLyricSettings] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [settingsTargetTrackId, setSettingsTargetTrackId] = useState<string>('');
  const [refetching, setRefetching] = useState(false);
  const [isDesktopIdle, setIsDesktopIdle] = useState(false);

  const activeDesktopLineRef = useRef<HTMLButtonElement | null>(null);
  const activeMobileLineRef = useRef<HTMLButtonElement | null>(null);
  const wordSpanRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const clockAnchorRef = useRef<{ workerTime: number; perfNow: number }>({
    workerTime: 0,
    perfNow: 0,
  });

  useEffect(() => {
    clockAnchorRef.current = {
      workerTime,
      perfNow: typeof performance !== 'undefined' ? performance.now() : 0,
    };
  }, [workerTime, isPlaying, playbackRate, currentTrack?.id]);

  // Reset mobile stage to clean Cover whenever player opens
  useEffect(() => {
    if (showFullscreenPlayer) {
      setMobileStage('cover');
      setShowLyricSettings(false);
      setIsDesktopIdle(false);
    }
  }, [showFullscreenPlayer]);

  // 5-second mouse/cursor idle fade-out on TV & PC desktop split stage
  useEffect(() => {
    if (!showFullscreenPlayer) {
      setIsDesktopIdle(false);
      return;
    }

    const overlayOpen =
      showLyricSettings ||
      showDetailsModal ||
      showNearbyModal ||
      showRemoteHud ||
      showQueueDrawer;
    if (overlayOpen) {
      setIsDesktopIdle(false);
      return;
    }

    let idleTimer: number | null = null;
    const armIdleTimer = () => {
      setIsDesktopIdle(false);
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
      }
      if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
        idleTimer = window.setTimeout(() => {
          setIsDesktopIdle(true);
        }, 5000);
      }
    };

    armIdleTimer();

    const activityEvents: Array<keyof WindowEventMap> = [
      'mousemove',
      'pointermove',
      'mousedown',
      'keydown',
      'wheel',
      'resize',
    ];
    activityEvents.forEach((evt) => {
      window.addEventListener(evt, armIdleTimer, { passive: true });
    });

    return () => {
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
      }
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, armIdleTimer);
      });
    };
  }, [
    showFullscreenPlayer,
    showLyricSettings,
    showDetailsModal,
    showNearbyModal,
    showRemoteHud,
    showQueueDrawer,
  ]);

  // Off-thread Worker monotonic time + offset resolved via O(log N) binary search
  const effectiveTime = workerTime + lyricOffset;
  const activeLineIndex = useMemo(
    () => binarySearchLineIndex(currentLyrics, effectiveTime),
    [currentLyrics, effectiveTime]
  );

  const songFont = useMemo(() => getSongFontProfile(currentTrack), [currentTrack]);
  const activeLyricFont = autoSongEffects ? songFont.fontFamily : 'var(--font-display)';
  const beatDurationSec = useMemo(() => {
    const bpm = currentTrack?.bpm && currentTrack.bpm > 0 ? currentTrack.bpm : 112;
    return `${(60 / bpm).toFixed(3)}s`;
  }, [currentTrack?.bpm]);

  useEffect(() => {
    if (currentTrack?.id) {
      setSettingsTargetTrackId(currentTrack.id);
    }
  }, [currentTrack?.id]);

  // Auto-request & complete missing translations when toggled on
  useEffect(() => {
    if (!showFullscreenPlayer || !showTranslatedLyrics || !currentTrack || currentLyrics.length === 0) {
      return;
    }
    const translatable = currentLyrics.filter((l) => !l.isPause && l.text.trim().length > 0);
    if (translatable.length === 0) return;
    const translatedCount = translatable.filter((l) => Boolean(l.translation?.trim())).length;
    if (translatedCount < Math.ceil(translatable.length * 0.85)) {
      void translateLyricsForTrack(currentTrack.id, currentLyrics);
    }
  }, [showFullscreenPlayer, showTranslatedLyrics, currentTrack, currentLyrics, translateLyricsForTrack]);

  // 60fps requestAnimationFrame DOM mutation using binary search for explicit WBW words
  // or smooth whole-line sweep (--line-progress) for LRC tracks without word timestamps
  useEffect(() => {
    if (!showFullscreenPlayer || currentLyrics.length === 0 || activeLineIndex < 0) {
      return;
    }

    const activeLine = currentLyrics[activeLineIndex];
    if (!activeLine || activeLine.isPause) return;

    const nextBoundary =
      activeLine.stopTime ??
      currentLyrics[activeLineIndex + 1]?.time ??
      Math.max(activeLine.time + 4, playbackDuration || currentTrack?.duration || activeLine.time + 4);
    const lineWords = lyricsFormat === 'wbw' ? getLineWords(activeLine) : [];
    const hasExplicitWords = lineWords.length > 0;

    let rafId = 0;
    const step = () => {
      const elapsedSinceSync = isPlaying
        ? ((performance.now() - clockAnchorRef.current.perfNow) / 1000) * playbackRate
        : 0;
      const rawLiveTime = clockAnchorRef.current.workerTime + elapsedSinceSync + lyricOffset;
      const lineStopped =
        typeof activeLine.stopTime === 'number' && rawLiveTime >= activeLine.stopTime;
      const effectiveLiveTime =
        typeof activeLine.stopTime === 'number'
          ? Math.min(rawLiveTime, activeLine.stopTime)
          : rawLiveTime;

      if (hasExplicitWords) {
        const currentWordIdx = binarySearchWordIndex(lineWords, effectiveLiveTime);
        for (let wIdx = 0; wIdx < lineWords.length; wIdx += 1) {
          const w = lineWords[wIdx];
          const prefixKeys = [`desk-${activeLine.id}-${wIdx}`, `mob-${activeLine.id}-${wIdx}`];
          const clampedEnd =
            typeof activeLine.stopTime === 'number' ? Math.min(w.end, activeLine.stopTime) : w.end;
          let pct = 0;
          if (wIdx < currentWordIdx || effectiveLiveTime >= clampedEnd) {
            pct = 100;
          } else if (wIdx === currentWordIdx) {
            const dur = Math.max(0.06, clampedEnd - w.start);
            pct = Math.max(0, Math.min(100, ((effectiveLiveTime - w.start) / dur) * 100));
          }
          const isCurrentWord =
            isPlaying &&
            !lineStopped &&
            wIdx === currentWordIdx &&
            effectiveLiveTime >= w.start &&
            effectiveLiveTime <= clampedEnd;

          for (const key of prefixKeys) {
            const el = wordSpanRefs.current[key];
            if (!el) continue;
            el.style.setProperty('--word-progress', `${pct.toFixed(1)}%`);
            if (isCurrentWord) {
              el.classList.add('wbw-word-active');
            } else {
              el.classList.remove('wbw-word-active');
            }
          }
        }
      } else {
        const lineSpan = Math.max(0.25, nextBoundary - activeLine.time);
        const linePct = Math.max(
          0,
          Math.min(100, ((effectiveLiveTime - activeLine.time) / lineSpan) * 100)
        );
        if (activeDesktopLineRef.current) {
          activeDesktopLineRef.current.style.setProperty('--line-progress', `${linePct.toFixed(1)}%`);
        }
        if (activeMobileLineRef.current) {
          activeMobileLineRef.current.style.setProperty('--line-progress', `${linePct.toFixed(1)}%`);
        }
      }

      if (isPlaying && !lineStopped) {
        rafId = requestAnimationFrame(step);
      }
    };

    step();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    showFullscreenPlayer,
    lyricsFormat,
    currentLyrics,
    activeLineIndex,
    isPlaying,
    playbackRate,
    lyricOffset,
    playbackDuration,
    currentTrack?.duration,
    workerTime,
    mobileStage,
  ]);

  const targetTrackOptions = useMemo(() => {
    const map = new Map<string, { id: string; title: string; artist: string; isCurrent: boolean }>();
    if (currentTrack) {
      map.set(currentTrack.id, {
        id: currentTrack.id,
        title: currentTrack.title,
        artist: currentTrack.artist,
        isCurrent: true,
      });
    }
    for (const t of searchResults) {
      if (!map.has(t.id)) {
        map.set(t.id, { id: t.id, title: t.title, artist: t.artist, isCurrent: false });
      }
    }
    for (const r of recentSearches) {
      if (r.track && !map.has(r.track.id)) {
        map.set(r.track.id, {
          id: r.track.id,
          title: r.track.title,
          artist: r.track.artist,
          isCurrent: false,
        });
      }
    }
    return Array.from(map.values());
  }, [currentTrack, searchResults, recentSearches]);

  const resolvedSettingsTrackId = settingsTargetTrackId || currentTrack?.id || '';
  const targetTrackProviders = useMemo(
    () => getTrackProviders(resolvedSettingsTrackId),
    [getTrackProviders, resolvedSettingsTrackId]
  );
  const currentTrackProviders = useMemo(
    () => getTrackProviders(currentTrack?.id),
    [getTrackProviders, currentTrack?.id]
  );
  const activeEnabledCount = targetTrackProviders.filter((p) => p.enabled).length;

  useEffect(() => {
    if (!showFullscreenPlayer) return;
    const behavior = performanceMode || batterySaverActive ? 'auto' : 'smooth';
    if (activeDesktopLineRef.current) {
      activeDesktopLineRef.current.scrollIntoView({ behavior, block: 'center' });
    }
    if (mobileStage === 'lyrics' && activeMobileLineRef.current) {
      activeMobileLineRef.current.scrollIntoView({ behavior, block: 'center' });
    }
  }, [activeLineIndex, showFullscreenPlayer, mobileStage, performanceMode, batterySaverActive]);

  const activeProvider =
    currentTrackProviders.find((p) => p.id === activeProviderId) ||
    currentTrackProviders.find((p) => p.enabled) ||
    providers[0];

  const handleRefetch = async () => {
    if (!currentTrack) return;
    setRefetching(true);
    await refetchLyrics(currentTrack.id);
    if (connectedNearbyDevice) {
      void sendNearbyCommand({ type: 'refetchLyrics', trackId: currentTrack.id });
    }
    setTimeout(() => setRefetching(false), 450);
  };

  const handleOpenDetails = async (forceRefresh = true) => {
    if (!currentTrack) return;
    setShowDetailsModal(true);
    setDetailsLoading(true);
    await fetchTrackDetails(currentTrack, forceRefresh);
    setDetailsLoading(false);
  };

  useEffect(() => {
    if (!showDetailsModal || !currentTrack) return;
    const timer = setInterval(() => {
      void fetchTrackDetails(currentTrack, true);
    }, 30000);
    return () => clearInterval(timer);
  }, [showDetailsModal, currentTrack, fetchTrackDetails]);

  const reduceFx = performanceMode || batterySaverActive;

  const isLiked = currentTrack ? likedTrackIds.includes(currentTrack.id) : false;
  const isCached = currentTrack ? Boolean(offlineCache[currentTrack.id]) : false;
  const dlItem = currentTrack ? activeDownloads[currentTrack.id] : undefined;
  const hasRealAudio = currentTrack
    ? offlineAudioIds.has(currentTrack.id) ||
      Boolean(offlineCache[currentTrack.id]?.hasOfflineAudio)
    : false;
  const isDownloadingNow = dlItem?.status === 'downloading' || dlItem?.status === 'saving';
  const totalDur =
    playbackDuration > 0 ? playbackDuration : currentTrack?.duration || 180;
  const remainingSec = Math.max(0, totalDur - workerTime);
  const progressPct = totalDur > 0 ? Math.min(100, Math.max(0, (workerTime / totalDur) * 100)) : 0;

  const shapeAnimClass =
    isPlaying && autoSongEffects && !reduceFx ? 'shape-spin-active' : 'shape-spin-paused';

  const renderLyricsStage = (scope: 'desk' | 'mob') => {
    if (!currentTrack) return null;
    if (lyricsStatus === 'loading') {
      return (
        <div className="space-y-4 py-12">
          <div className="flex items-center gap-2 text-xs font-mono text-primary">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>
              Fetching {lyricsFormat.toUpperCase()} lyrics from{' '}
              {activeProvider?.nickname || 'Unison'}...
            </span>
          </div>
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-9 rounded-lg bg-white/10 animate-pulse"
              style={{ width: `${62 + (n % 3) * 12}%` }}
            />
          ))}
        </div>
      );
    }

    if (currentLyrics.length === 0) {
      return (
        <div className="rounded-2xl glass-card p-6 sm:p-8 space-y-4 max-w-lg mx-auto my-8">
          <Music2 className="w-8 h-8 text-primary opacity-80" />
          <div className="space-y-1.5">
            <h3 className="font-display text-lg font-bold text-white">
              {noEscapeActive
                ? pickNoEscapeStaticPhrase(noEscapeGlitchTick)
                : currentTrackProviders.every((p) => !p.enabled)
                ? 'All lyric providers are disabled for this track'
                : 'No synced lyrics found for this track'}
            </h3>
            <p className="text-xs text-white/65 leading-relaxed">
              {noEscapeActive
                ? 'Listen to the message of hell.'
                : currentTrackProviders.every((p) => !p.enabled)
                ? 'Open Lyric Settings (...) to enable providers like Lyrica or Unison for this song.'
                : 'Switch providers inside Lyric Settings (...), or open Lyrics Sync Studio to drop a custom .lrc file.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRefetch}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refetch Lyrics</span>
            </button>
            <button
              type="button"
              onClick={() => setShowLyricSettings(true)}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-white/10 text-white text-xs font-semibold cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Lyric Settings</span>
            </button>
            {!isOffline && (
              <button
                type="button"
                onClick={() => {
                  setShowFullscreenPlayer(false);
                  setActiveView('studio');
                }}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-white/10 text-white text-xs font-semibold cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Sync Studio</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return currentLyrics.map((line, idx) => {
      const isActive = idx === activeLineIndex;
      const isPast = idx < activeLineIndex;
      const dist = Math.abs(idx - activeLineIndex);
      const blurClass = reduceFx
        ? ''
        : isActive
        ? 'blur-0'
        : dist === 1
        ? 'blur-[0.75px]'
        : dist === 2
        ? 'blur-[1.5px]'
        : 'blur-[2.2px]';

      const opacityClass = isActive
        ? 'opacity-100 scale-[1.01] origin-left'
        : isPast
        ? dist === 1
          ? 'opacity-70 hover:opacity-100 scale-[0.985] origin-left'
          : dist === 2
          ? 'opacity-50 hover:opacity-90 scale-[0.975] origin-left'
          : 'opacity-35 hover:opacity-85 scale-[0.965] origin-left'
        : dist === 1
        ? 'opacity-42 hover:opacity-80 scale-[0.985] origin-left'
        : dist === 2
        ? 'opacity-26 hover:opacity-70 scale-[0.975] origin-left'
        : 'opacity-16 hover:opacity-60 scale-[0.965] origin-left';

      const wordsForLine =
        lyricsFormat === 'wbw' && !line.isPause && line.words && line.words.length > 0
          ? getLineWords(line)
          : null;
      const glitchedLine =
        noEscapeActive && !line.isPause
          ? buildGlitchedLyricDisplay(
              line.text,
              line.id,
              noEscapeGlitchTick,
              isActive,
              noEscapeStaticBurst
            )
          : null;

      return (
        <button
          key={`${scope}-${line.id}`}
          ref={isActive ? (scope === 'desk' ? activeDesktopLineRef : activeMobileLineRef) : null}
          type="button"
          data-tv-focusable="true"
          onClick={() => seekTo(Math.max(0, line.time - lyricOffset))}
          style={{
            fontFamily: activeLyricFont,
            ...(glitchedLine && (isActive || noEscapeStaticBurst)
              ? {
                  transform: `translate3d(${glitchedLine.jitterX}px, 0, 0) skewX(${glitchedLine.skewDeg}deg)`,
                }
              : undefined),
          }}
          className={`dpad-focus lbl-line-transition relative overflow-visible block w-full text-left ${songFont.weightClass} leading-[1.22] ${songFont.trackingClass} cursor-pointer rounded-xl px-2 py-2 ${
            noEscapeActive ? 'noescape-text-twitch' : ''
          } ${
            scope === 'mob'
              ? 'text-[1.65rem] sm:text-[1.95rem]'
              : 'text-2xl sm:text-3xl lg:text-[2.15rem]'
          } ${blurClass} ${opacityClass}`}
        >
          {glitchedLine?.hasBloodSplatter && (
            <LyricBloodSplatterSvg
              variant={glitchedLine.splatterVariant}
              anchorPct={glitchedLine.splatterAnchorPct}
            />
          )}

          {line.isPause ? (
            <span
              aria-label="Instrumental pause"
              className={`block tracking-[0.28em] text-xl sm:text-2xl transition-opacity duration-300 ${
                isActive
                  ? isPlaying
                    ? 'text-white/80 animate-pulse'
                    : 'text-white/50'
                  : 'text-white/30'
              }`}
            >
              {noEscapeActive && noEscapeStaticBurst ? '█ · ▓ · █' : '···'}
            </span>
          ) : lyricsFormat === 'wbw' && wordsForLine ? (
            <span className="relative z-10 flex flex-wrap items-start gap-x-2.5 gap-y-2">
              {wordsForLine.map((w, wIdx) => {
                const wordHash = noEscapeActive
                  ? hashGlitchSeed(`${line.id}:${wIdx}:${Math.floor(noEscapeGlitchTick / 2)}`)
                  : 0;
                const wordBlocked =
                  noEscapeActive &&
                  w.text.trim().length >= 2 &&
                  wordsForLine.length >= 2 &&
                  wordHash % (noEscapeStaticBurst ? 4 : 7) === 0;
                const renderedWord = noEscapeActive
                  ? wordBlocked
                    ? '█▓▒█'.slice(0, Math.max(3, Math.min(6, w.text.length)))
                    : corruptCrazinessText(
                        w.text,
                        `${line.id}-w-${wIdx}`,
                        noEscapeGlitchTick,
                        noEscapeStaticBurst ? 'heavy' : isActive ? 'medium' : 'subtle'
                      )
                  : w.text;

                return (
                  <span
                    key={`${scope}-${line.id}-w-${wIdx}`}
                    className="inline-flex flex-col items-start max-w-full"
                  >
                    {wordBlocked ? (
                      <span
                        ref={
                          isActive
                            ? (el) => {
                                wordSpanRefs.current[`${scope}-${line.id}-${wIdx}`] = el;
                              }
                            : undefined
                        }
                        className={`inline-block px-1.5 py-0.5 font-mono text-[0.82em] leading-[1.08] tracking-tighter select-none ${
                          noEscapeStaticBurst
                            ? 'bg-black text-white border border-white/75'
                            : 'bg-white text-black'
                        }`}
                        style={{ transform: 'skewX(-7deg)' }}
                      >
                        {renderedWord}
                      </span>
                    ) : isActive ? (
                      <span
                        ref={(el) => {
                          wordSpanRefs.current[`${scope}-${line.id}-${wIdx}`] = el;
                        }}
                        className="wbw-word leading-[1.15]"
                      >
                        {renderedWord}
                      </span>
                    ) : (
                      <span
                        className={`leading-[1.15] transition-colors duration-300 ${
                          isPast ? 'text-white/85' : 'text-white/45'
                        }`}
                      >
                        {renderedWord}
                      </span>
                    )}

                    {showRomanizedLyrics && w.romanized && hasNonLatinScript(w.text) && (
                      <span
                        className={`mt-0.5 text-[11px] sm:text-xs font-medium tracking-normal font-body leading-tight ${
                          isActive ? 'text-white/75' : isPast ? 'text-white/55' : 'text-white/35'
                        }`}
                      >
                        {noEscapeActive
                          ? corruptCrazinessText(
                              w.romanized,
                              `${line.id}-r-${wIdx}`,
                              noEscapeGlitchTick,
                              'subtle'
                            )
                          : w.romanized}
                      </span>
                    )}
                  </span>
                );
              })}
            </span>
          ) : (
            <span className="relative z-10 block space-y-1">
              <span
                className={`block transition-colors duration-300 ${
                  isActive
                    ? glitchedLine
                      ? 'text-white'
                      : 'lbl-line-sweep'
                    : isPast
                    ? 'text-white/80'
                    : 'text-white/45'
                }`}
                style={
                  isActive
                    ? { textShadow: '0 0 24px var(--adaptive-glow-1, rgba(255,255,255,0.28))' }
                    : undefined
                }
              >
                {glitchedLine
                  ? glitchedLine.segments.map((seg, sIdx) =>
                      seg.kind === 'blocked' ? (
                        <span
                          key={`${line.id}-blk-${sIdx}`}
                          className={`inline-block px-1.5 py-0.5 mx-0.5 font-mono text-[0.82em] tracking-tighter select-none ${
                            noEscapeStaticBurst
                              ? 'bg-black text-white border border-white/75'
                              : 'bg-white text-black'
                          }`}
                          style={{ transform: 'skewX(-8deg)' }}
                        >
                          {seg.content}
                        </span>
                      ) : (
                        <React.Fragment key={`${line.id}-txt-${sIdx}`}>
                          {seg.content}
                        </React.Fragment>
                      )
                    )
                  : line.text}
              </span>
              {showRomanizedLyrics &&
                ((line.words && line.words.some((w) => w.romanized)) || Boolean(line.romanized)) && (
                  <span className="block text-xs sm:text-sm font-medium tracking-normal font-body text-white/60">
                    {(() => {
                      const rom =
                        line.romanized ||
                        line.words
                          ?.map((w) => w.romanized || w.text)
                          .join(' ')
                          .trim() ||
                        '';
                      return noEscapeActive
                        ? corruptCrazinessText(rom, `${line.id}-rom`, noEscapeGlitchTick, 'subtle')
                        : rom;
                    })()}
                  </span>
                )}
            </span>
          )}

          {showTranslatedLyrics && line.translation && (
            <span
              className={`relative z-10 block text-xs sm:text-sm font-medium mt-1.5 tracking-normal font-body transition-colors duration-300 ${
                isActive ? 'text-white/85' : isPast ? 'text-white/65' : 'text-white/45'
              }`}
            >
              [
              {noEscapeActive
                ? corruptCrazinessText(
                    line.translation,
                    `${line.id}-tr`,
                    noEscapeGlitchTick,
                    noEscapeStaticBurst ? 'medium' : 'subtle'
                  )
                : line.translation}
              ]
            </span>
          )}
        </button>
      );
    });
  };

  return (
    <AnimatePresence>
      {showFullscreenPlayer && currentTrack && (
      <motion.div
        key="fullscreen-player-modal"
        initial={{ opacity: 0, y: 28 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 24 }}
        transition={{ duration: performanceMode ? 0.12 : 0.24 }}
        role="dialog"
        aria-modal="true"
        aria-label="Fullscreen Music Player & Synchronized Lyrics"
        className="fixed inset-0 z-50 isolate flex flex-col overflow-hidden bg-background text-white"
        style={{ '--beat-duration': beatDurationSec } as React.CSSProperties}
      >
        {/* Unified Moving Color Glow + Frosted Album Cover Backdrop */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
          {currentTrack.artworkUrl && (
            <img
              key={currentTrack.id}
              src={currentTrack.artworkUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover scale-125 opacity-75 blur-3xl saturate-150 transition-all duration-700"
            />
          )}

          {/* Moving GPU-Composited Album Color Mesh (frozen during /noescape) */}
          <div
            className={`player-glow-a ${
              !isPlaying || reduceFx || noEscapeActive ? 'player-glow-paused' : ''
            } absolute -top-[22%] -left-[18%] w-[82vw] h-[82vw] max-w-[840px] max-h-[840px] rounded-full blur-[120px] opacity-85 transition-colors duration-700`}
            style={{ backgroundColor: 'var(--adaptive-glow-1)' }}
          />
          <div
            className={`player-glow-b ${
              !isPlaying || reduceFx || noEscapeActive ? 'player-glow-paused' : ''
            } absolute -bottom-[24%] -right-[16%] w-[78vw] h-[78vw] max-w-[780px] max-h-[780px] rounded-full blur-[130px] opacity-80 transition-colors duration-700`}
            style={{ backgroundColor: 'var(--adaptive-glow-2)' }}
          />
          <div
            className={`player-glow-c ${
              !isPlaying || reduceFx || noEscapeActive ? 'player-glow-paused' : ''
            } absolute top-[22%] left-[25%] w-[58vw] h-[58vw] max-w-[620px] max-h-[620px] rounded-full blur-[140px] opacity-45 transition-colors duration-700`}
            style={{ backgroundColor: 'var(--adaptive-primary)' }}
          />

          <div className="absolute inset-0 player-frosted-backdrop" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/15 to-black/72" />

          {/* Heavy Crimson Edge Blood Splatters inside Player when /noescape active */}
          {noEscapeActive && (
            <>
              <svg
                aria-hidden="true"
                viewBox="0 0 280 220"
                className="no-escape-blood pointer-events-none absolute -top-2 -left-2 w-56 sm:w-80 opacity-90 z-10"
                fill="none"
              >
                <path d="M4 6 C46 8, 72 34, 60 62 C52 80, 74 96, 48 112 C26 126, 6 92, 4 46 Z" fill="#7f1d1d" />
                <path d="M44 106 L46 204 C46 212, 40 212, 40 204 L38 106 Z" fill="#dc2626" />
                <path d="M98 22 L101 132 C101 138, 95 138, 95 132 Z" fill="#991b1b" />
                <circle cx="152" cy="40" r="6" fill="#dc2626" />
                <circle cx="192" cy="24" r="4" fill="#b91c1c" />
              </svg>
              <svg
                aria-hidden="true"
                viewBox="0 0 280 220"
                className="no-escape-blood pointer-events-none absolute -bottom-2 -right-2 w-60 sm:w-88 opacity-90 z-10"
                fill="none"
              >
                <path d="M272 212 C226 214, 196 184, 210 152 C218 130, 180 116, 204 94 C228 74, 266 102, 272 156 Z" fill="#7f1d1d" />
                <path d="M168 188 C142 204, 118 186, 134 166 C150 146, 184 166, 168 188 Z" fill="#b91c1c" />
                <circle cx="96" cy="186" r="5" fill="#dc2626" />
                <circle cx="176" cy="64" r="4" fill="#991b1b" />
              </svg>
            </>
          )}
        </div>

        {/* ============================================================ */}
        {/* MOBILE DEDICATED PLAYER (< lg): CLEAN COVER <-> BLURRED LYRICS */}
        {/* ============================================================ */}
        <div className="lg:hidden relative z-10 flex-1 flex flex-col h-full overflow-hidden">
          {mobileStage === 'cover' ? (
            /* MOBILE VIEW 1: CLEAN ARTWORK & PLAYBACK STAGE */
            <div className="flex-1 flex flex-col justify-between px-5 pt-3 pb-5 max-w-md mx-auto w-full h-full">
              {/* Top Minimize + Track Details */}
              <div className="flex items-center justify-between">
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  onClick={() => setShowFullscreenPlayer(false)}
                  aria-label="Minimize Player"
                  className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronDown className="w-5 h-5" />
                </motion.button>

                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/55">
                  {noEscapeActive ? pickNoEscapeStaticPhrase(noEscapeGlitchTick) : 'Now Playing'}
                </span>

                <motion.button
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  onClick={() => void handleOpenDetails()}
                  aria-label="Track Details"
                  className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white cursor-pointer"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </motion.button>
              </div>

              {/* Hero Centered Square Artwork */}
              <div className="flex-1 flex items-center justify-center py-4">
                <div className="relative flex items-center justify-center w-64 h-64 sm:w-80 sm:h-80">
                  {autoSongEffects && !reduceFx && !noEscapeActive && (
                    <>
                      <SongCoverEffects
                        effectId={songFont.effectId}
                        isPlaying={isPlaying}
                      />
                      <SpinningBackdropShape
                        shapeId={songFont.shapeId}
                        animClass={shapeAnimClass}
                        isPlaying={isPlaying}
                      />
                    </>
                  )}
                  <div className="relative z-10 w-[72%] h-[72%] flex items-center justify-center">
                    {!noEscapeActive && <DualAlbumGlowRings />}
                    <motion.div
                      key={currentTrack.id}
                      initial={noEscapeActive ? false : { scale: 0.95, opacity: 0.85 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: noEscapeActive ? 0 : 0.25 }}
                      className={`relative z-10 w-full h-full rounded-2xl overflow-hidden shadow-[0_28px_72px_rgba(0,0,0,0.78)] border border-white/25 ${
                        autoSongEffects && !reduceFx && isPlaying && !noEscapeActive ? 'beat-pulse-active' : ''
                      }`}
                      style={{
                        boxShadow:
                          '0 24px 64px rgba(0,0,0,0.76), 0 0 36px var(--adaptive-glow-1, rgba(226,232,240,0.22))',
                      }}
                    >
                      <ArtworkImage
                        src={currentTrack.artworkUrl}
                        alt={currentTrack.artworkAlt}
                        className="w-full h-full object-cover"
                      />
                      {noEscapeActive && (
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 180 180"
                          className="no-escape-blood pointer-events-none absolute inset-0 w-full h-full opacity-85"
                          fill="none"
                        >
                          <path d="M0 0 L68 0 C62 28, 36 22, 42 56 C46 76, 18 78, 0 64 Z" fill="#7f1d1d" opacity="0.88" />
                          <path d="M24 58 L26 122 C26 128, 20 128, 20 122 Z" fill="#dc2626" opacity="0.9" />
                          <circle cx="144" cy="36" r="6" fill="#dc2626" opacity="0.85" />
                          <circle cx="128" cy="146" r="14" fill="#991b1b" opacity="0.8" />
                          <path d="M126 154 L128 179 C128 182, 123 182, 123 179 Z" fill="#dc2626" opacity="0.85" />
                        </svg>
                      )}
                    </motion.div>
                  </div>
                </div>
              </div>

              {/* Track Meta + Scrubber + Transport + Bottom Icons */}
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2
                      className={`text-xl sm:text-2xl ${songFont.weightClass} ${songFont.trackingClass} text-white truncate ${
                        noEscapeActive ? 'noescape-text-twitch' : ''
                      }`}
                      style={{ fontFamily: activeLyricFont }}
                    >
                      {noEscapeActive
                        ? corruptCrazinessText(
                            currentTrack.title,
                            currentTrack.id,
                            noEscapeGlitchTick,
                            noEscapeStaticBurst ? 'heavy' : 'medium'
                          )
                        : currentTrack.title}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setShowFullscreenPlayer(false);
                        openArtistProfile(currentTrack.artistId, currentTrack.artist);
                      }}
                      className={`text-sm text-white/75 hover:text-white truncate block text-left w-full cursor-pointer ${
                        noEscapeActive ? 'noescape-text-twitch' : ''
                      }`}
                    >
                      {noEscapeActive
                        ? corruptCrazinessText(
                            currentTrack.artist,
                            `${currentTrack.id}-art`,
                            noEscapeGlitchTick,
                            'subtle'
                          )
                        : currentTrack.artist}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleLikeTrack(currentTrack)}
                      aria-label={isLiked ? 'Unlike' : 'Like'}
                      className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        isLiked ? 'bg-white/20 text-white' : 'bg-white/10 text-white/75'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void cacheTrackOffline(currentTrack)}
                      aria-label="Download offline"
                      className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                        hasRealAudio
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : isCached
                          ? 'bg-white/20 text-white'
                          : 'bg-white/10 text-white/75'
                      }`}
                    >
                      {isDownloadingNow ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Scrubber */}
                <div className="space-y-1.5">
                  <div
                    className="h-2 w-full rounded-full bg-white/18 cursor-pointer relative overflow-hidden"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      seekTo(ratio * totalDur);
                    }}
                  >
                    <div
                      className="h-full rounded-full bg-white transition-all duration-100"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs font-mono text-white/65 tabular-nums">
                    <span>{formatTime(workerTime)}</span>
                    <span>-{formatTime(remainingSec)}</span>
                  </div>
                </div>

                {/* Play/Pause/Prev/Next */}
                <div className="flex items-center justify-center gap-9">
                  <motion.button
                    whileTap={{ scale: 0.88 }}
                    type="button"
                    onClick={prevTrack}
                    aria-label="Previous"
                    className="w-12 h-12 flex items-center justify-center text-white cursor-pointer"
                  >
                    <SkipBack className="w-7 h-7 fill-current" />
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-16 h-16 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-2xl cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="w-8 h-8 fill-current" />
                    ) : (
                      <Play className="w-8 h-8 fill-current ml-1" />
                    )}
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.88 }}
                    type="button"
                    onClick={nextTrack}
                    aria-label="Next"
                    className="w-12 h-12 flex items-center justify-center text-white cursor-pointer"
                  >
                    <SkipForward className="w-7 h-7 fill-current" />
                  </motion.button>
                </div>

                {/* Volume Row */}
                <div className="flex items-center gap-3 px-1">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                    className="w-9 h-9 flex items-center justify-center text-white/70 cursor-pointer"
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
                    className="w-full accent-white h-1.5 cursor-pointer"
                  />
                  <Volume2 className="w-4 h-4 text-white/55 shrink-0" />
                </div>

                {/* Mobile Cover Playback Speed */}
                <div
                  role="tablist"
                  aria-label="Playback Speed"
                  className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-black/35 border border-white/10"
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
                        className={`py-1.5 rounded-lg text-[11px] font-mono font-bold tabular-nums cursor-pointer ${
                          active ? 'bg-white text-zinc-950' : 'text-white/65 hover:text-white'
                        }`}
                      >
                        {rate}x
                      </button>
                    );
                  })}
                </div>

                {/* Bottom Action Strip: Lyrics Toggle | Cast | Queue */}
                <div className="flex items-center justify-between pt-1">
                  <motion.button
                    whileTap={{ scale: 0.92 }}
                    type="button"
                    onClick={() => setMobileStage('lyrics')}
                    aria-label="Open Lyrics View"
                    className="inline-flex items-center gap-2 h-11 px-4 rounded-full bg-white/12 hover:bg-white/18 text-white text-xs font-semibold cursor-pointer"
                  >
                    <MessageSquareQuote className="w-4 h-4" />
                    <span>Lyrics</span>
                  </motion.button>

                  {!isOffline && (
                    <button
                      type="button"
                      onClick={() => setShowNearbyModal(true)}
                      aria-label="Cast to Device"
                      className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer ${
                        connectedNearbyDevice ? 'bg-white/25 text-white' : 'text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <Cast className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowQueueDrawer(true)}
                    aria-label="Playback Queue"
                    className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white cursor-pointer"
                  >
                    <ListMusic className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* MOBILE VIEW 2: FULLSCREEN BLURRED WBW/LBL LYRICS STAGE (MATCHING VIDEO) */
            <div className="flex-1 flex flex-col h-full overflow-hidden max-w-md mx-auto w-full">
              {/* Compact Top Header: Mini Artwork + Title/Artist + "..." Lyric Settings + Minimize */}
              <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileStage('cover')}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-lg overflow-hidden border border-white/20 shadow-md shrink-0">
                    <ArtworkImage
                      src={currentTrack.artworkUrl}
                      alt={currentTrack.artworkAlt}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-bold text-white truncate ${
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
                    <p className="text-xs text-white/70 truncate">
                      {noEscapeActive
                        ? corruptCrazinessText(
                            currentTrack.artist,
                            `${currentTrack.id}-mob`,
                            noEscapeGlitchTick,
                            'subtle'
                          )
                        : currentTrack.artist}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowLyricSettings(true)}
                    aria-label="Lyric Settings"
                    title="Lyric Settings"
                    className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                      showLyricSettings ? 'bg-white text-zinc-950' : 'bg-white/14 text-white hover:bg-white/20'
                    }`}
                  >
                    <MoreHorizontal className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowFullscreenPlayer(false)}
                    aria-label="Minimize Player"
                    className="w-11 h-11 rounded-full bg-white/10 text-white/80 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronDown className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Blurred WBW/LBL + Romanization + [Translation] Stage */}
              <div className="flex-1 overflow-y-auto no-scrollbar px-5 py-4 space-y-5">
                {renderLyricsStage('mob')}
                <div className="h-6" />
              </div>

              {/* Bottom Playback Controls Dock */}
              <div className="shrink-0 px-5 pt-2 pb-4 bg-gradient-to-t from-black/75 via-black/45 to-transparent space-y-3.5">
                {/* Thin Scrubber + Elapsed & Negative Remaining */}
                <div className="space-y-1.5">
                  <div
                    className="h-1.5 w-full rounded-full bg-white/20 cursor-pointer relative overflow-hidden"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      seekTo(ratio * totalDur);
                    }}
                  >
                    <div
                      className="h-full rounded-full bg-white transition-all duration-100"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-white/65 tabular-nums">
                    <span>{formatTime(workerTime)}</span>
                    <span>-{formatTime(remainingSec)}</span>
                  </div>
                </div>

                {/* Prev / Play-Pause / Next */}
                <div className="flex items-center justify-center gap-10">
                  <motion.button
                    whileTap={{ scale: 0.88 }}
                    type="button"
                    onClick={prevTrack}
                    aria-label="Previous"
                    className="w-11 h-11 flex items-center justify-center text-white cursor-pointer"
                  >
                    <SkipBack className="w-7 h-7 fill-current" />
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-12 h-12 flex items-center justify-center text-white cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="w-9 h-9 fill-current" />
                    ) : (
                      <Play className="w-9 h-9 fill-current ml-1" />
                    )}
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.88 }}
                    type="button"
                    onClick={nextTrack}
                    aria-label="Next"
                    className="w-11 h-11 flex items-center justify-center text-white cursor-pointer"
                  >
                    <SkipForward className="w-7 h-7 fill-current" />
                  </motion.button>
                </div>

                {/* Volume Row */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                    className="text-white/65 cursor-pointer"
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
                    className="w-full accent-white h-1.5 cursor-pointer"
                  />
                  <Volume2 className="w-4 h-4 text-white/60 shrink-0" />
                </div>

                {/* Mobile Lyrics Playback Speed */}
                <div
                  role="tablist"
                  aria-label="Playback Speed"
                  className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-black/40 border border-white/10"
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
                        className={`py-1 rounded-lg text-[10px] font-mono font-bold tabular-nums cursor-pointer ${
                          active ? 'bg-white text-zinc-950' : 'text-white/65 hover:text-white'
                        }`}
                      >
                        {rate}x
                      </button>
                    );
                  })}
                </div>

                {/* Bottom Lyrics Toggle (Active -> Returns to Cover) & Queue */}
                <div className="flex items-center justify-between pt-0.5">
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={() => setMobileStage('cover')}
                    aria-label="Back to Cover Artwork"
                    className="w-11 h-11 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-lg cursor-pointer"
                  >
                    <MessageSquareQuote className="w-5 h-5" />
                  </motion.button>

                  {!isOffline && (
                    <button
                      type="button"
                      onClick={() => setShowNearbyModal(true)}
                      aria-label="Cast to Device"
                      className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer ${
                        connectedNearbyDevice ? 'bg-white/25 text-white' : 'text-white/65'
                      }`}
                    >
                      <Cast className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowQueueDrawer(true)}
                    aria-label="Playback Queue"
                    className="w-11 h-11 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <ListMusic className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ============================================================ */}
        {/* DESKTOP SPLIT STAGE (lg+): ARTWORK/TRANSPORT + WBW/LBL LYRICS */}
        {/* ============================================================ */}
        <div
          className={`hidden lg:flex lg:flex-col relative z-10 flex-1 overflow-hidden ${
            isDesktopIdle ? 'cursor-none' : ''
          }`}
        >
          <header
            className={`flex flex-wrap items-center justify-between gap-2 px-6 py-4 transition-opacity duration-500 ${
              isDesktopIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            <div className="flex items-center gap-2">
              <motion.button
                whileTap={{ scale: 0.9 }}
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowFullscreenPlayer(false)}
                aria-label="Minimize Fullscreen Player"
                className="dpad-focus w-10 h-10 rounded-xl bg-white/10 text-white hover:bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <ChevronDown className="w-5 h-5" />
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                data-tv-focusable="true"
                onClick={() => void handleOpenDetails()}
                title="Track Details, Likes & YouTube Info"
                className="dpad-focus inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl glass-card text-xs font-semibold text-white hover:border-outline cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4 text-primary" />
                <span>Details</span>
              </motion.button>
            </div>

            {/* Center Lyric Controls Bar */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl glass-card text-xs">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={handleRefetch}
                title="Refetch Synced Lyrics"
                className="dpad-focus p-1.5 rounded-lg text-primary hover:bg-white/10 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    refetching || lyricsStatus === 'loading' ? 'animate-spin' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => cycleLyricProvider(-1)}
                aria-label="Previous lyric provider"
                className="dpad-focus p-1 rounded hover:bg-white/10 text-primary/75 hover:text-primary cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={handleRefetch}
                className="dpad-focus px-1.5 py-0.5 rounded font-semibold text-white hover:text-primary cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>{activeProvider?.nickname || 'Unison'}</span>
                <span className="text-white/60 font-mono text-[11px] tabular-nums">
                  {lyricMatchTotal > 0 ? `${lyricMatchIndex}/${lyricMatchTotal}` : ''}
                </span>
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => cycleLyricProvider(1)}
                aria-label="Next lyric provider"
                className="dpad-focus p-1 rounded hover:bg-white/10 text-primary/75 hover:text-primary cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <span className="h-3.5 w-px bg-white/15 mx-0.5" />

              <div className="flex items-center gap-1 font-mono text-[11px]">
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => adjustLyricOffset(-0.25)}
                  aria-label="Delay lyrics 0.25s"
                  className="dpad-focus p-1 rounded hover:bg-white/10 text-primary/75 hover:text-primary cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="w-12 text-center tabular-nums" title="Lyric Sync Offset">
                  {lyricOffset > 0 ? `+${lyricOffset.toFixed(2)}s` : `${lyricOffset.toFixed(2)}s`}
                </span>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => adjustLyricOffset(0.25)}
                  aria-label="Advance lyrics 0.25s"
                  className="dpad-focus p-1 rounded hover:bg-white/10 text-primary/75 hover:text-primary cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <span className="h-3.5 w-px bg-white/15 mx-0.5" />

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setLyricsFormat(lyricsFormat === 'lbl' ? 'wbw' : 'lbl')}
                className={`dpad-focus px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                  lyricsFormat === 'wbw'
                    ? 'bg-white text-zinc-950'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {lyricsFormat.toUpperCase()}
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowRomanizedLyrics(!showRomanizedLyrics)}
                aria-pressed={showRomanizedLyrics}
                title="Per-word Romanization"
                className={`dpad-focus inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  showRomanizedLyrics
                    ? 'bg-primary/25 text-primary border border-primary/40'
                    : 'text-white/70 hover:text-white hover:bg-white/10'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Romanize</span>
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowTranslatedLyrics(!showTranslatedLyrics)}
                aria-pressed={showTranslatedLyrics}
                title="English [Translation]"
                className={`dpad-focus inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  showTranslatedLyrics
                    ? 'bg-primary/25 text-primary border border-primary/40'
                    : 'text-white/70 hover:text-white hover:bg-white/10'
                }`}
              >
                <Languages className="w-3.5 h-3.5" />
                <span>Translate</span>
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowLyricSettings((s) => !s)}
                aria-expanded={showLyricSettings}
                title="Lyric Settings"
                className={`dpad-focus inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  showLyricSettings || hasTrackProviderOverrides(currentTrack.id)
                    ? 'bg-primary/25 text-primary border border-primary/40'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>...</span>
              </button>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-1.5">
              {!isOffline && (
                <>
                  {connectedNearbyDevice && (
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => setShowRemoteHud(true)}
                      title={`Open Full Remote Control for ${connectedNearbyDevice.name}`}
                      className="dpad-focus inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-primary/20 border border-primary/40 text-primary text-xs font-semibold hover:bg-primary/30 cursor-pointer whitespace-nowrap"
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
                        ? `Playing on ${connectedNearbyDevice.name}`
                        : 'Play on Nearby TV or PC'
                    }
                    className={`dpad-focus p-2 rounded-lg cursor-pointer ${
                      connectedNearbyDevice
                        ? 'text-primary bg-primary/15'
                        : 'text-white/75 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Cast className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      setShowFullscreenPlayer(false);
                      setActiveView('studio');
                    }}
                    title="Open Lyrics Sync Studio"
                    className="dpad-focus p-2 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      setShowFullscreenPlayer(false);
                      setActiveView('share');
                    }}
                    title="Open Raarkk Share Room"
                    className="dpad-focus p-2 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <Radio className="w-4 h-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowFullscreenPlayer(false)}
                aria-label="Close Fullscreen Player"
                className="dpad-focus p-2 rounded-lg text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto px-12 xl:px-16 pb-8 flex items-center justify-center max-w-[1360px] mx-auto w-full">
            <div className="w-full grid grid-cols-12 gap-12 items-center">
              {/* Left Column: Artwork + Transport */}
              <div className="col-span-5 flex flex-col items-center gap-6">
                <div className="relative flex items-center justify-center w-80 h-80">
                  {autoSongEffects && !reduceFx && !noEscapeActive && (
                    <>
                      <SongCoverEffects
                        effectId={songFont.effectId}
                        isPlaying={isPlaying}
                      />
                      <SpinningBackdropShape
                        shapeId={songFont.shapeId}
                        animClass={shapeAnimClass}
                        isPlaying={isPlaying}
                      />
                    </>
                  )}

                  <div className="relative z-10 w-[70%] h-[70%] flex items-center justify-center">
                    {!noEscapeActive && <DualAlbumGlowRings />}
                    <motion.div
                      key={currentTrack.id}
                      initial={noEscapeActive ? false : { scale: 0.94, opacity: 0.8 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: noEscapeActive ? 0 : performanceMode ? 0.1 : 0.25 }}
                      className={`relative z-10 w-full h-full rounded-2xl overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.75)] border border-white/25 ${
                        autoSongEffects && !reduceFx && isPlaying && !noEscapeActive ? 'beat-pulse-active' : ''
                      }`}
                      style={{
                        boxShadow:
                          '0 24px 64px rgba(0,0,0,0.72), 0 0 38px var(--adaptive-glow-1, rgba(226,232,240,0.22))',
                      }}
                    >
                      <ArtworkImage
                        src={currentTrack.artworkUrl}
                        alt={currentTrack.artworkAlt}
                        className="w-full h-full object-cover"
                      />
                      {noEscapeActive && (
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 180 180"
                          className="no-escape-blood pointer-events-none absolute inset-0 w-full h-full opacity-85"
                          fill="none"
                        >
                          <path d="M0 0 L68 0 C62 28, 36 22, 42 56 C46 76, 18 78, 0 64 Z" fill="#7f1d1d" opacity="0.88" />
                          <path d="M24 58 L26 122 C26 128, 20 128, 20 122 Z" fill="#dc2626" opacity="0.9" />
                          <circle cx="144" cy="36" r="6" fill="#dc2626" opacity="0.85" />
                          <circle cx="128" cy="146" r="14" fill="#991b1b" opacity="0.8" />
                          <path d="M126 154 L128 179 C128 182, 123 182, 123 179 Z" fill="#dc2626" opacity="0.85" />
                        </svg>
                      )}
                    </motion.div>
                  </div>
                </div>

                <div className="w-full max-w-[360px] space-y-4">
                  <div
                    className={`flex items-start justify-between gap-3 transition-opacity duration-500 ${
                      isDesktopIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <h2
                        className={`text-2xl ${songFont.weightClass} ${songFont.trackingClass} text-white truncate ${
                          noEscapeActive ? 'noescape-text-twitch' : ''
                        }`}
                        style={{ fontFamily: activeLyricFont }}
                      >
                        {noEscapeActive
                          ? corruptCrazinessText(
                              currentTrack.title,
                              currentTrack.id,
                              noEscapeGlitchTick,
                              noEscapeStaticBurst ? 'heavy' : 'medium'
                            )
                          : currentTrack.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-white/75">
                        <button
                          type="button"
                          data-tv-focusable="true"
                          onClick={() => {
                            setShowFullscreenPlayer(false);
                            openArtistProfile(currentTrack.artistId, currentTrack.artist);
                          }}
                          className={`dpad-focus text-sm text-white/80 hover:text-primary truncate cursor-pointer rounded ${
                            noEscapeActive ? 'noescape-text-twitch' : ''
                          }`}
                        >
                          {noEscapeActive
                            ? corruptCrazinessText(
                                currentTrack.artist,
                                `${currentTrack.id}-dart`,
                                noEscapeGlitchTick,
                                'subtle'
                              )
                            : currentTrack.artist}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] text-white/65">
                          {currentTrack.bpm
                            ? `${currentTrack.bpm} BPM`
                            : autoSongEffects
                            ? songFont.effectLabel
                            : songFont.label}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <motion.button
                        whileTap={{ scale: 0.85 }}
                        type="button"
                        data-tv-focusable="true"
                        onClick={() => toggleLikeTrack(currentTrack)}
                        title={isLiked ? 'In Liked Songs' : 'Add to Liked Songs'}
                        className={`dpad-focus w-9 h-9 rounded-lg flex items-center justify-center border cursor-pointer ${
                          isLiked
                            ? 'bg-primary/20 border-primary/45 text-primary'
                            : 'bg-white/10 border-white/10 text-white hover:bg-white/15'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.85 }}
                        type="button"
                        data-tv-focusable="true"
                        onClick={() => void cacheTrackOffline(currentTrack)}
                        title={
                          isDownloadingNow
                            ? `Downloading ${dlItem.progress}%`
                            : hasRealAudio
                            ? 'Downloaded offline audio & lyrics ready'
                            : 'Download full song audio & lyrics offline'
                        }
                        className={`dpad-focus h-9 px-2.5 min-w-[36px] rounded-lg flex items-center justify-center gap-1 border cursor-pointer ${
                          isDownloadingNow
                            ? 'bg-primary/25 border-primary/60 text-primary'
                            : hasRealAudio
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                            : isCached
                            ? 'bg-primary/20 border-primary/45 text-primary'
                            : 'bg-white/10 border-white/10 text-white hover:bg-white/15'
                        }`}
                      >
                        {isDownloadingNow ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            <span className="text-[10px] font-mono font-bold tabular-nums">
                              {dlItem.progress}%
                            </span>
                          </>
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                      </motion.button>
                    </div>
                  </div>

                  {/* Scrubber */}
                  <div className="space-y-1.5">
                    <div
                      className="h-1.5 w-full rounded-full bg-white/18 cursor-pointer relative overflow-hidden"
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        seekTo(ratio * totalDur);
                      }}
                    >
                      <div
                        className="h-full rounded-full bg-white transition-all duration-100"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] font-mono text-white/65 tabular-nums">
                      <span>{formatTime(workerTime)}</span>
                      <span>-{formatTime(remainingSec)}</span>
                    </div>
                  </div>

                  {/* Transport */}
                  <div
                    className={`flex items-center justify-between px-2 transition-opacity duration-500 ${
                      isDesktopIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                  >
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={toggleShuffle}
                      aria-label="Shuffle"
                      className={`dpad-focus p-2 rounded-lg cursor-pointer ${
                        shuffle ? 'text-primary' : 'text-white/65 hover:text-white'
                      }`}
                    >
                      <Shuffle className="w-4 h-4" />
                    </button>
                    <motion.button
                      whileTap={{ scale: 0.88 }}
                      type="button"
                      data-tv-focusable="true"
                      onClick={prevTrack}
                      aria-label="Previous"
                      className="dpad-focus p-2 rounded-lg text-white hover:text-primary cursor-pointer"
                    >
                      <SkipBack className="w-6 h-6 fill-current" />
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.07 }}
                      whileTap={{ scale: 0.92 }}
                      type="button"
                      data-tv-focusable="true"
                      onClick={togglePlay}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      className="dpad-focus w-12 h-12 rounded-2xl bg-white text-zinc-950 flex items-center justify-center shadow-xl cursor-pointer"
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
                      data-tv-focusable="true"
                      onClick={nextTrack}
                      aria-label="Next"
                      className="dpad-focus p-2 rounded-lg text-white hover:text-primary cursor-pointer"
                    >
                      <SkipForward className="w-6 h-6 fill-current" />
                    </motion.button>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={cycleRepeat}
                      aria-label="Repeat"
                      className={`dpad-focus p-2 rounded-lg cursor-pointer relative ${
                        repeat !== 'off' ? 'text-primary' : 'text-white/65 hover:text-white'
                      }`}
                    >
                      <Repeat className="w-4 h-4" />
                      {repeat === 'one' && (
                        <span className="absolute top-1 right-1 text-[8px] font-bold">1</span>
                      )}
                    </button>
                  </div>

                  {/* Volume */}
                  <div
                    className={`flex items-center gap-3 px-4 transition-opacity duration-500 ${
                      isDesktopIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                  >
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={toggleMute}
                      aria-label={isMuted ? 'Unmute' : 'Mute'}
                      className="dpad-focus rounded text-white/70 hover:text-white cursor-pointer"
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
                      className="w-full accent-white h-1 cursor-pointer"
                    />
                  </div>

                  {/* Desktop Playback Speed Selector (0.5x – 2x) */}
                  <div
                    role="tablist"
                    aria-label="Playback Speed"
                    className={`grid grid-cols-6 gap-1 p-1 rounded-xl bg-black/35 border border-white/10 transition-opacity duration-500 ${
                      isDesktopIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => {
                      const active = Math.abs(playbackRate - rate) < 0.05;
                      return (
                        <button
                          key={rate}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          data-tv-focusable="true"
                          onClick={() => setPlaybackRate(rate)}
                          className={`dpad-focus py-1.5 rounded-lg text-[11px] font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'bg-white text-zinc-950 shadow-sm'
                              : 'text-white/65 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          {rate}x
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: WBW/LBL Lyrics + Romanization + [Translation] */}
              <div className="col-span-7 max-h-[72vh] overflow-y-auto no-scrollbar py-6 space-y-5">
                {renderLyricsStage('desk')}
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* SHARED LYRIC SETTINGS MODAL ("..." ON MOBILE LYRICS & DESK)   */}
        {/* ============================================================ */}
        <AnimatePresence>
          {showLyricSettings && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[65] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setShowLyricSettings(false)}
            >
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                role="dialog"
                aria-modal="true"
                aria-label="Lyric Settings"
                className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl glass-panel border border-white/15 p-5 sm:p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Settings2 className="w-4 h-4 text-primary" />
                    <h3 className="font-display text-base font-bold text-white">Lyric Settings</h3>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-primary">
                      {activeEnabledCount}/{targetTrackProviders.length} ON
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLyricSettings(false)}
                    aria-label="Close Lyric Settings"
                    className="w-9 h-9 rounded-lg bg-white/10 text-white/75 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Format + Romanization + Translation Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/35 border border-white/10">
                    <div>
                      <p className="text-xs font-semibold text-white">Lyric Timing Mode</p>
                      <p className="text-[11px] text-white/55">Word-by-Word vs Line-by-Line</p>
                    </div>
                    <div className="flex items-center rounded-lg bg-white/10 p-0.5 font-mono text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setLyricsFormat('wbw')}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          lyricsFormat === 'wbw' ? 'bg-white text-zinc-950' : 'text-white/70'
                        }`}
                      >
                        WBW
                      </button>
                      <button
                        type="button"
                        onClick={() => setLyricsFormat('lbl')}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          lyricsFormat === 'lbl' ? 'bg-white text-zinc-950' : 'text-white/70'
                        }`}
                      >
                        LBL
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/35 border border-white/10">
                    <div>
                      <p className="text-xs font-semibold text-white">Sync Offset</p>
                      <p className="text-[11px] font-mono text-primary tabular-nums">
                        {lyricOffset > 0 ? `+${lyricOffset.toFixed(2)}s` : `${lyricOffset.toFixed(2)}s`}
                      </p>
                    </div>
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
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/35 border border-white/10 cursor-pointer text-left"
                  >
                    <div>
                      <p className="text-xs font-semibold text-white">Per-Word Romanization</p>
                      <p className="text-[11px] text-white/55">Pronunciation beneath words</p>
                    </div>
                    <span
                      className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                        showRomanizedLyrics ? 'bg-white' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full transition-transform ${
                          showRomanizedLyrics
                            ? 'translate-x-4 bg-zinc-950'
                            : 'translate-x-0 bg-slate-400'
                        }`}
                      />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowTranslatedLyrics(!showTranslatedLyrics)}
                    aria-pressed={showTranslatedLyrics}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/35 border border-white/10 cursor-pointer text-left"
                  >
                    <div>
                      <p className="text-xs font-semibold text-white">English [Translation]</p>
                      <p className="text-[11px] text-white/55">Full-song line translations</p>
                    </div>
                    <span
                      className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                        showTranslatedLyrics ? 'bg-white' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full transition-transform ${
                          showTranslatedLyrics
                            ? 'translate-x-4 bg-zinc-950'
                            : 'translate-x-0 bg-slate-400'
                        }`}
                      />
                    </span>
                  </button>
                </div>

                {/* Active Lyric Provider Selector */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-black/35 border border-white/10 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => cycleLyricProvider(-1)}
                      aria-label="Previous lyric provider"
                      className="w-8 h-8 rounded-lg bg-white/10 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <div className="px-2">
                      <p className="font-semibold text-white">
                        {activeProvider?.nickname || 'Unison'}
                      </p>
                      <p className="text-[10px] font-mono text-white/60 tabular-nums">
                        {lyricMatchTotal > 0 ? `Match ${lyricMatchIndex}/${lyricMatchTotal}` : 'Auto match'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => cycleLyricProvider(1)}
                      aria-label="Next lyric provider"
                      className="w-8 h-8 rounded-lg bg-white/10 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleRefetch}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white/12 text-white font-semibold hover:bg-white/20 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refetching ? 'animate-spin' : ''}`} />
                    <span>Refetch</span>
                  </button>
                </div>

                {targetTrackOptions.length > 1 && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-white/70 block">
                      Configure Providers for Song:
                    </label>
                    <select
                      value={resolvedSettingsTrackId}
                      onChange={(e) => setSettingsTargetTrackId(e.target.value)}
                      className="w-full rounded-xl bg-black/45 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-primary"
                    >
                      {targetTrackOptions.map((opt) => (
                        <option key={opt.id} value={opt.id} className="bg-zinc-900 text-white">
                          {opt.isCurrent
                            ? `Now Playing: ${opt.title} — ${opt.artist}`
                            : `${opt.title} — ${opt.artist}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {targetTrackProviders.map((prov) => (
                    <div
                      key={prov.id}
                      className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-black/30 border border-white/10"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {prov.nickname}
                          {prov.maintainer ? ` · ${prov.maintainer}` : ''}
                        </p>
                        <p className="text-[10px] font-mono text-white/50 truncate">{prov.tag}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={prov.enabled}
                        onClick={() => toggleProviderForTrack(resolvedSettingsTrackId, prov.id)}
                        className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                          prov.enabled ? 'bg-white' : 'bg-white/15 border border-white/15'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full shadow transition-transform ${
                            prov.enabled
                              ? 'translate-x-4 bg-zinc-950'
                              : 'translate-x-0 bg-slate-400'
                          }`}
                        />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void refetchLyrics(resolvedSettingsTrackId);
                        if (connectedNearbyDevice) {
                          void sendNearbyCommand({
                            type: 'refetchLyrics',
                            trackId: resolvedSettingsTrackId,
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Apply &amp; Refetch</span>
                    </button>
                    {!isOffline && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowLyricSettings(false);
                          setShowFullscreenPlayer(false);
                          setActiveView('studio');
                        }}
                        className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-white/10 text-white text-xs font-semibold hover:bg-white/15 cursor-pointer"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Sync Studio</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowLyricSettings(false);
                        void handleOpenDetails();
                      }}
                      className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-white/10 text-white text-xs font-semibold hover:bg-white/15 cursor-pointer"
                    >
                      <span>Track Details</span>
                    </button>
                  </div>
                  {hasTrackProviderOverrides(resolvedSettingsTrackId) && (
                    <button
                      type="button"
                      onClick={() => resetTrackProviderOverrides(resolvedSettingsTrackId)}
                      className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-white/10 text-white text-xs font-medium hover:bg-white/15 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top "..." Track Details Modal (YouTube Data API v3 Real-Time Details) */}
        <AnimatePresence>
          {showDetailsModal && (() => {
            const details = trackDetailsMap[currentTrack.id];
            const isDisliked = dislikedTrackIds.includes(currentTrack.id);
            const exactVideoId =
              details?.youtubeVideoId ||
              currentTrack.youtubeVideoId ||
              (currentTrack.id.startsWith('yt-') ? currentTrack.id.slice(3) : '');
            const displayThumb =
              details?.thumbnailUrl || currentTrack.thumbnailUrl || currentTrack.artworkUrl;
            const displayVideoTitle =
              details?.videoTitle || currentTrack.videoTitle || currentTrack.title;
            const displayChannel =
              details?.channelTitle || currentTrack.channelTitle || currentTrack.artist;
            const displayUploadDate = details?.publishedAt || currentTrack.publishedAt || '—';
            const displayDuration =
              details?.youtubeDurationFormatted ||
              currentTrack.youtubeDurationFormatted ||
              currentTrack.durationFormatted;
            const displayViews =
              typeof details?.youtubeViews === 'number'
                ? details.youtubeViews.toLocaleString()
                : details?.youtubeViewsFormatted || currentTrack.viewCountFormatted || '—';
            const displayLikes =
              typeof details?.youtubeLikes === 'number'
                ? details.youtubeLikes.toLocaleString()
                : details?.youtubeLikesFormatted || '—';
            const lastSyncedLabel = details?.fetchedAt
              ? new Date(details.fetchedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })
              : null;

            return (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
                onClick={() => setShowDetailsModal(false)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Track Details"
                  className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl glass-panel border border-white/15 p-5 sm:p-6 space-y-4 shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-24 h-16 sm:w-28 sm:h-20 rounded-xl overflow-hidden border border-white/15 shrink-0 bg-black/40">
                        <ArtworkImage
                          src={displayThumb}
                          alt={displayVideoTitle}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-base sm:text-lg text-white leading-snug line-clamp-2">
                          {displayVideoTitle}
                        </h3>
                        <p className="text-xs text-white/80 truncate mt-0.5">
                          {displayChannel}
                          {currentTrack.artist &&
                          displayChannel.toLowerCase() !== currentTrack.artist.toLowerCase()
                            ? ` · ${currentTrack.artist}`
                            : ''}
                        </p>
                        <p className="text-[11px] font-mono text-primary mt-1 tabular-nums truncate">
                          {currentTrack.album}
                          {currentTrack.bpm ? ` · ${currentTrack.bpm} BPM` : ''} · {displayDuration}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowDetailsModal(false)}
                      aria-label="Close Track Details"
                      className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* YouTube Data API v3 Live Metadata Grid (All 9 Fields) */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl bg-black/35 border border-white/10 px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-white/50">Views</div>
                      <div className="font-mono font-semibold text-white tabular-nums mt-0.5 truncate">
                        {displayViews}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/35 border border-white/10 px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-white/50">YouTube Likes</div>
                      <div className="font-mono font-semibold text-white tabular-nums mt-0.5 truncate">
                        {displayLikes}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/35 border border-white/10 px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-white/50">Duration</div>
                      <div className="font-mono font-semibold text-white tabular-nums mt-0.5 truncate">
                        {displayDuration}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/35 border border-white/10 px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-white/50">Upload Date</div>
                      <div className="font-mono font-semibold text-white tabular-nums mt-0.5 truncate">
                        {displayUploadDate}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/35 border border-white/10 px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-white/50">Channel</div>
                      <div className="font-medium text-white mt-0.5 truncate" title={displayChannel}>
                        {displayChannel}
                      </div>
                    </div>
                    <div className="rounded-xl bg-black/35 border border-white/10 px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-white/50">Video ID</div>
                      <div className="font-mono font-semibold text-primary tabular-nums mt-0.5 truncate">
                        {exactVideoId || '—'}
                      </div>
                    </div>
                  </div>

                  {/* Graceful Quota / API Status Notice */}
                  {details?.ytApiStatus && details.ytApiStatus !== 'ok' && details.ytErrorMessage && (
                    <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-3.5 py-2 text-[11px] text-amber-200 leading-relaxed">
                      {details.ytErrorMessage}
                    </div>
                  )}

                  {/* Persistent Like / Dislike Counters */}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => void toggleTrackReaction(currentTrack, 'like')}
                      className={`dpad-focus flex items-center justify-between px-4 py-3 rounded-xl border transition-colors cursor-pointer ${
                        isLiked
                          ? 'bg-primary/20 border-primary/45 text-primary'
                          : 'bg-black/30 border-white/10 text-white hover:bg-white/10'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-semibold">
                        <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                        <span>Like</span>
                      </span>
                      <span className="font-mono text-xs font-bold tabular-nums">
                        {details?.likesCount ?? currentTrack.likesCount ?? 0}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => void toggleTrackReaction(currentTrack, 'dislike')}
                      className={`dpad-focus flex items-center justify-between px-4 py-3 rounded-xl border transition-colors cursor-pointer ${
                        isDisliked
                          ? 'bg-rose-500/20 border-rose-400/45 text-rose-300'
                          : 'bg-black/30 border-white/10 text-white hover:bg-white/10'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-semibold">
                        <ThumbsDown className={`w-4 h-4 ${isDisliked ? 'fill-current' : ''}`} />
                        <span>Dislike</span>
                      </span>
                      <span className="font-mono text-xs font-bold tabular-nums">
                        {details?.dislikesCount ?? currentTrack.dislikesCount ?? 0}
                      </span>
                    </button>
                  </div>

                  {/* YouTube Video Description + Live Refresh */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/60">
                      <span>YouTube Video Description</span>
                      <div className="flex items-center gap-2 normal-case font-mono text-[10px]">
                        {lastSyncedLabel && (
                          <span className="text-white/50 tabular-nums">Synced {lastSyncedLabel}</span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleOpenDetails(true)}
                          disabled={detailsLoading}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-white cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${detailsLoading ? 'animate-spin' : ''}`} />
                          <span>Refresh Stats</span>
                        </button>
                      </div>
                    </div>
                    <div className="max-h-40 overflow-y-auto rounded-xl bg-black/35 border border-white/10 p-3.5 text-xs text-white/80 leading-relaxed whitespace-pre-line">
                      {detailsLoading && !details ? (
                        <span className="inline-flex items-center gap-2 text-white/60">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                          Loading live YouTube Data API v3 details...
                        </span>
                      ) : (
                        details?.description ||
                        currentTrack.description ||
                        `${displayVideoTitle} by ${displayChannel} · Album: ${currentTrack.album} (${currentTrack.source.toUpperCase()})`
                      )}
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowDetailsModal(false);
                          setShowFullscreenPlayer(false);
                          openArtistProfile(currentTrack.artistId, currentTrack.artist);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
                      >
                        <UserIcon className="w-3.5 h-3.5 text-primary" />
                        <span>Go to Artist</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowDetailsModal(false);
                          setShowFullscreenPlayer(false);
                          openMusicTrackPage(currentTrack, false);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
                      >
                        <Music2 className="w-3.5 h-3.5 text-primary" />
                        <span>Song Page</span>
                      </button>

                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-primary" />
                        <span>Attach Audio</span>
                        <input
                          type="file"
                          accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) void attachOfflineAudioFile(currentTrack, file);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void saveTrackToLocalFolder(currentTrack)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer whitespace-nowrap"
                      >
                        <FolderPlus className="w-3.5 h-3.5 text-primary" />
                        <span>Save to Folder</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void cacheTrackOffline(currentTrack)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-zinc-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{hasRealAudio ? 'Downloaded Offline' : 'Download Offline'}</span>
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            );
          })()}
        </AnimatePresence>
      </motion.div>
      )}
    </AnimatePresence>
  );
};
