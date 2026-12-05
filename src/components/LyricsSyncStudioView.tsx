import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ClipboardPaste,
  Cloud,
  Download,
  FileText,
  FileUp,
  FolderPlus,
  Hand,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Sliders,
  Smartphone,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { formatTime, useApp } from '../context/AppContext';
import { AudioProfileId, LyricMatchCandidate } from '../types/music';
import { audioEngine } from '../utils/audioEngine';
import { trackHasWordTimings } from '../utils/lyricsEngine';
import { matchesHorrorSearchTrigger } from '../utils/noEscapeGlitch';
import { ArtworkImage } from './ArtworkImage';

const STUDIO_AUDIO_PROFILES: Array<{
  id: AudioProfileId;
  label: string;
  shortDesc: string;
  curve: number[];
}> = [
  {
    id: 'flat',
    label: '<FLAT>',
    shortDesc: 'Flat Music Audio · Neutral Studio Reference',
    curve: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
  },
  {
    id: 'speech',
    label: 'Speech',
    shortDesc: 'Speech Focused · Crisp Vocal Midrange (+6.5dB)',
    curve: [0.22, 0.35, 0.72, 0.88, 0.86, 0.76, 0.55, 0.38],
  },
  {
    id: 'instrumental',
    label: 'Instrumental',
    shortDesc: 'Instrumental Focused · Recessed Vocal + Crisp Detail',
    curve: [0.76, 0.68, 0.32, 0.25, 0.35, 0.62, 0.78, 0.84],
  },
  {
    id: 'rock',
    label: 'Rock',
    shortDesc: 'Rock · Punchy Bass + Driven Upper Mids',
    curve: [0.85, 0.74, 0.48, 0.58, 0.72, 0.8, 0.84, 0.78],
  },
  {
    id: 'stadium',
    label: 'Stadium',
    shortDesc: 'Live Concert Hall Reverb + Wide Arena EQ',
    curve: [0.88, 0.78, 0.58, 0.65, 0.76, 0.82, 0.86, 0.8],
  },
];

function serializeMatchToLrc(candidate: LyricMatchCandidate): string {
  return candidate.lines
    .map((line) => {
      const m = Math.floor(line.time / 60);
      const s = (line.time % 60).toFixed(2).padStart(5, '0');
      const stamp = `[${String(m).padStart(2, '0')}:${s}]`;
      if (line.words && line.words.length > 0) {
        const wbwText = line.words
          .map((w) => {
            const wm = Math.floor(w.start / 60);
            const ws = (w.start % 60).toFixed(2).padStart(5, '0');
            return `<${String(wm).padStart(2, '0')}:${ws}> ${w.text}`;
          })
          .join(' ');
        return `${stamp} ${wbwText}`;
      }
      return `${stamp} ${line.text}`;
    })
    .join('\n');
}

export const LyricsSyncStudioView: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    workerTime,
    playbackDuration,
    seekTo,
    currentLyrics,
    lyricsFormat,
    setLyricsFormat,
    refetchLyrics,
    updateLyricLine,
    addLyricLine,
    importLrcContent,
    autoSyncLyrics,
    saveCustomLyricsToCloud,
    cacheTrackOffline,
    exportTrackLrc,
    exportTrackCompactJson,
    setShowSearchModal,
    showToast,
    getTrackProviders,
    hasTrackProviderOverrides,
    toggleProviderForTrack,
    resetTrackProviderOverrides,
    audioProfile,
    setAudioProfile,
    attachOfflineAudioFile,
    saveTrackToLocalFolder,
    connectedNearbyDevice,
    setShowRemoteHud,
    sendNearbyCommand,
    noEscapeActive,
    activateNoEscape,
    deactivateNoEscape,
  } = useApp();

  const [selectedLineId, setSelectedLineId] = useState<string>(currentLyrics[0]?.id || '');
  const [newLineText, setNewLineText] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [showLrclibModal, setShowLrclibModal] = useState(false);
  const [lrclibQuery, setLrclibQuery] = useState('');
  const [lrclibLoading, setLrclibLoading] = useState(false);
  const [lrclibMatches, setLrclibMatches] = useState<LyricMatchCandidate[]>([]);
  const [showProviderPanel, setShowProviderPanel] = useState(false);
  const [pastedLrcText, setPastedLrcText] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [eqBars, setEqBars] = useState<number[]>(() => Array.from({ length: 16 }, () => 0.14));
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasLrclibOpenRef = useRef(false);

  // Live 16-band Studio EQ visualizer driven by AudioEngine AnalyserNode + profile curve
  useEffect(() => {
    const profileMeta =
      STUDIO_AUDIO_PROFILES.find((p) => p.id === audioProfile) || STUDIO_AUDIO_PROFILES[0];
    if (!isPlaying) {
      setEqBars(
        Array.from({ length: 16 }, (_, i) => {
          const shape = profileMeta.curve[Math.floor(i / 2)] ?? 0.5;
          return 0.12 + shape * 0.28;
        })
      );
      return;
    }

    let rafId = 0;
    const renderLoop = (now: number) => {
      const fftBands = audioEngine.getFrequencyBands(16);
      const hasLiveFft = fftBands.some((v) => v > 0.16);
      const next = fftBands.map((val, i) => {
        const shape = profileMeta.curve[Math.floor(i / 2)] ?? 0.5;
        if (hasLiveFft) {
          return Math.min(1, Math.max(0.12, val * (0.75 + shape * 0.45)));
        }
        const wave = 0.5 + 0.45 * Math.sin(now * 0.0065 + i * 0.65);
        return Math.min(1, Math.max(0.14, (0.28 + wave * 0.62) * (0.65 + shape * 0.55)));
      });
      setEqBars(next);
      rafId = window.requestAnimationFrame(renderLoop);
    };
    rafId = window.requestAnimationFrame(renderLoop);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, audioProfile]);

  useEffect(() => {
    if (!currentLyrics.some((l) => l.id === selectedLineId) && currentLyrics[0]) {
      setSelectedLineId(currentLyrics[0].id);
    }
  }, [currentLyrics, selectedLineId]);

  useEffect(() => {
    const justOpened = showLrclibModal && !wasLrclibOpenRef.current;
    wasLrclibOpenRef.current = showLrclibModal;
    if (justOpened && currentTrack) {
      setLrclibQuery((prev) => prev || `${currentTrack.title} ${currentTrack.artist}`);
    }
  }, [showLrclibModal, currentTrack]);

  const handleTapToSync = () => {
    if (!currentTrack) return;
    const idx = currentLyrics.findIndex((l) => l.id === selectedLineId);
    const target = idx >= 0 ? currentLyrics[idx] : currentLyrics[0];
    if (!target) return;

    updateLyricLine(currentTrack.id, target.id, {
      time: Number(workerTime.toFixed(2)),
    });
    showToast(`Stamped "${target.text.slice(0, 26)}..." at ${formatTime(workerTime, true)}`);

    if (idx >= 0 && idx + 1 < currentLyrics.length) {
      setSelectedLineId(currentLyrics[idx + 1].id);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showImportModal || showLrclibModal) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTapToSync();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLineId, workerTime, currentTrack?.id, currentLyrics, showImportModal, showLrclibModal]);

  const handleImportSubmit = (rawText: string, sourceLabel: string) => {
    if (!currentTrack || !rawText.trim()) return;
    const res = importLrcContent(currentTrack.id, rawText, sourceLabel);
    if (res.ok) {
      setPastedLrcText('');
      setShowImportModal(false);
    }
  };

  const handleReadFile = async (file: File) => {
    try {
      const text = await file.text();
      if (text.trim()) {
        handleImportSubmit(text, file.name);
      } else {
        showToast('Uploaded file was empty');
      }
    } catch {
      showToast('Could not read .lrc file');
    }
  };

  const handleSearchLrclib = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = lrclibQuery.trim();
    if (!clean) return;
    const trig = matchesHorrorSearchTrigger(clean);
    if (trig === 'enter') {
      setLrclibQuery('');
      setShowLrclibModal(false);
      activateNoEscape();
      return;
    }
    if (trig === 'exit' && noEscapeActive) {
      setLrclibQuery('');
      setShowLrclibModal(false);
      deactivateNoEscape();
      return;
    }
    setLrclibLoading(true);
    try {
      const res = await fetch(`/api/lyrics/search?q=${encodeURIComponent(clean)}`);
      if (!res.ok) throw new Error('Search failed');
      const data = (await res.json()) as { matches?: LyricMatchCandidate[] };
      setLrclibMatches(data.matches || []);
      if (!data.matches || data.matches.length === 0) {
        showToast(`No LRCLIB matches for "${clean}"`);
      }
    } catch {
      showToast('Unable to search LRCLIB right now');
    } finally {
      setLrclibLoading(false);
    }
  };

  const handleApplyLrclibCandidate = (candidate: LyricMatchCandidate) => {
    if (!currentTrack || !candidate.lines?.length) return;
    const lrcText = serializeMatchToLrc(candidate);
    const res = importLrcContent(
      currentTrack.id,
      lrcText,
      `${candidate.providerNickname} (${candidate.trackName || currentTrack.title})`
    );
    if (res.ok) {
      setShowLrclibModal(false);
    }
  };

  if (!currentTrack) {
    return (
      <div className="px-4 sm:px-6 lg:px-8 pt-6 pb-8 max-w-4xl mx-auto">
        <div className="rounded-2xl glass-panel p-8 text-center space-y-4">
          <Sparkles className="w-8 h-8 text-primary mx-auto" />
          <h1 className="font-display text-xl font-bold text-on-surface">
            Raarkk Lyrics Sync Studio
          </h1>
          <p className="text-xs text-on-surface-variant">
            Select or search any track first to edit WBW &amp; LBL timestamps, search LRCLIB
            directly, drop or paste an <code>.lrc</code> file, and cache offline bundles.
          </p>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setShowSearchModal(true)}
            className="dpad-focus inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search Live Track</span>
          </button>
        </div>
      </div>
    );
  }

  const totalDur = playbackDuration > 0 ? playbackDuration : currentTrack.duration || 180;

  const handleDownloadWithPreloadedLyrics = () => {
    cacheTrackOffline(currentTrack);
    exportTrackLrc(currentTrack.id, true);
  };

  return (
    <div
      className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-8 max-w-[1360px] mx-auto space-y-6"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void handleReadFile(file);
      }}
    >
      {/* Studio Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl glass-panel p-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-xl overflow-hidden border border-outline-variant shrink-0">
            <ArtworkImage
              src={currentTrack.artworkUrl}
              alt={currentTrack.artworkAlt}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              Raarkk Sync Studio ·{' '}
              {currentTrack.bpm ? `${currentTrack.bpm} BPM` : `${currentTrack.source.toUpperCase()} LIVE`}
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-on-surface truncate">
              {currentTrack.title}
            </h1>
            <p className="text-xs text-on-surface-variant truncate">
              {currentTrack.artist} · {currentTrack.album}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            data-tv-focusable="true"
            onClick={togglePlay}
            className="dpad-focus inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </motion.button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setLyricsFormat(lyricsFormat === 'wbw' ? 'lbl' : 'wbw')}
            className="dpad-focus px-3 py-2 rounded-xl glass-card text-xs font-mono font-semibold text-primary cursor-pointer"
          >
            Mode: {lyricsFormat === 'wbw' ? 'Word-by-Word (WBW)' : 'Line-by-Line (LBL)'}
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setShowLrclibModal(true)}
            className="dpad-focus inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-card hover:border-outline text-xs font-medium text-on-surface cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-primary" />
            <span>Search LRCLIB</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setShowImportModal(true)}
            className="dpad-focus inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-card hover:border-outline text-xs font-medium text-on-surface cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-primary" />
            <span>Import / Paste .LRC</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              void refetchLyrics(currentTrack.id);
              if (connectedNearbyDevice) {
                void sendNearbyCommand({ type: 'refetchLyrics', trackId: currentTrack.id });
              }
            }}
            className="dpad-focus inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-card hover:border-outline text-xs font-medium text-on-surface cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-primary" />
            <span>Refetch</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => autoSyncLyrics(currentTrack.id)}
            className="dpad-focus inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-card hover:border-outline text-xs font-medium text-on-surface cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5 text-primary" />
            <span>{currentTrack.bpm ? `Snap ${currentTrack.bpm} BPM` : 'Snap Grid'}</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setShowProviderPanel((s) => !s)}
            className={`dpad-focus inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
              showProviderPanel || hasTrackProviderOverrides(currentTrack.id)
                ? 'bg-primary/20 border border-primary/40 text-primary'
                : 'glass-card hover:border-outline text-on-surface'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5 text-primary" />
            <span>Lyric Providers</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => void saveCustomLyricsToCloud(currentTrack.id)}
            className="dpad-focus inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-card hover:border-outline text-xs font-medium text-on-surface cursor-pointer"
          >
            <Cloud className="w-3.5 h-3.5 text-primary" />
            <span>Save Cloud</span>
          </button>

          <motion.button
            whileTap={{ scale: 0.95 }}
            type="button"
            data-tv-focusable="true"
            onClick={handleDownloadWithPreloadedLyrics}
            className="dpad-focus inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold shadow-md hover:opacity-90 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Bundle</span>
          </motion.button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => exportTrackCompactJson(currentTrack.id)}
            title="Export Compact Word-Level JSON (.lyrics.json)"
            className="dpad-focus inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-card hover:border-outline text-xs font-mono font-semibold text-primary cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Export .lyrics.json</span>
          </button>

          <label
            title="Attach full-length local audio (.mp3, .m4a, .wav) for offline playback"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-card hover:border-outline text-xs font-medium text-on-surface cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-primary" />
            <span>Attach Full Audio</span>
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
            data-tv-focusable="true"
            onClick={() => void saveTrackToLocalFolder(currentTrack)}
            title="Save paired audio + .lrc + .json to Local Music Folder"
            className="dpad-focus inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-card hover:border-outline text-xs font-semibold text-on-surface cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5 text-primary" />
            <span>Save to Folder</span>
          </button>
        </div>
      </div>

      {connectedNearbyDevice && (
        <div className="rounded-xl bg-primary/10 border border-primary/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-on-surface">
            <Smartphone className="w-4 h-4 text-primary shrink-0" />
            <span>
              Remote Sync active on{' '}
              <strong className="text-primary">{connectedNearbyDevice.name}</strong> — Studio EQ,
              playback &amp; lyric changes apply live.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowRemoteHud(true)}
            className="px-3 py-1 rounded-lg bg-on-surface text-background text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Remote HUD
          </button>
        </div>
      )}

      {/* Studio Audio Mode Selector Bar (Pill-less Segmented Controls + Live EQ Bars) */}
      <section
        aria-label="Studio Audio Equalization and Room Profiles"
        className="rounded-2xl glass-panel p-4 sm:p-5 border border-outline-variant space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/10 border border-outline-variant flex items-center justify-center text-primary shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-on-surface">
                Studio Sound Profile
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                {(STUDIO_AUDIO_PROFILES.find((p) => p.id === audioProfile) || STUDIO_AUDIO_PROFILES[0]).shortDesc}
              </p>
            </div>
          </div>

          {/* Live 16-Band EQ Meter */}
          <div
            aria-hidden="true"
            className="h-9 px-3 rounded-lg bg-black/45 border border-outline-variant flex items-end gap-1 py-1.5 shrink-0"
          >
            {eqBars.map((level, idx) => (
              <span
                key={idx}
                className="w-1.5 rounded-xs transition-[height] duration-75"
                style={{
                  height: `${Math.round(level * 100)}%`,
                  backgroundColor:
                    audioProfile === 'stadium'
                      ? 'var(--adaptive-primary, #f8fafc)'
                      : 'var(--adaptive-secondary, #cbd5e1)',
                  opacity: isPlaying ? 0.92 : 0.45,
                }}
              />
            ))}
          </div>
        </div>

        {/* Prominent Pill-Less Segmented Audio Profile Selector */}
        <div
          role="tablist"
          aria-label="Studio EQ Profiles"
          className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 rounded-xl bg-black/45 border border-outline-variant"
        >
          {STUDIO_AUDIO_PROFILES.map((profile) => {
            const active = audioProfile === profile.id;
            return (
              <button
                key={profile.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-tv-focusable="true"
                onClick={() => {
                  setAudioProfile(profile.id);
                  showToast(`Audio Profile: ${profile.label}`);
                }}
                className={`dpad-focus px-3 py-2.5 rounded-lg text-xs font-mono font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 text-center ${
                  active
                    ? 'bg-on-surface text-background shadow-md'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-white/5'
                }`}
              >
                {profile.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Collapsible Per-Track Lyric Providers Settings Panel */}
      <AnimatePresence>
        {showProviderPanel && (() => {
          const trackProviders = getTrackProviders(currentTrack.id);
          const enabledCount = trackProviders.filter((p) => p.enabled).length;
          return (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="rounded-2xl glass-panel p-5 space-y-4 border border-outline-variant"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Settings2 className="w-4 h-4 text-primary" />
                    <h2 className="font-display text-sm font-bold text-on-surface">
                      Lyric Providers for &ldquo;{currentTrack.title}&rdquo;
                    </h2>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-primary">
                      {enabledCount}/{trackProviders.length} active
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Toggle Lyrica, lyrics.ovh + MusicBrainz, Unison, and other providers on or off
                    for this track.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {hasTrackProviderOverrides(currentTrack.id) && (
                    <button
                      type="button"
                      onClick={() => resetTrackProviderOverrides(currentTrack.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg glass-card text-xs text-on-surface-variant hover:text-on-surface cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Defaults</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void refetchLyrics(currentTrack.id);
                      if (connectedNearbyDevice) {
                        void sendNearbyCommand({
                          type: 'refetchLyrics',
                          trackId: currentTrack.id,
                        });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-on-surface text-background text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refetch with Selection</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {trackProviders.map((prov) => (
                  <div
                    key={prov.id}
                    className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl glass-card"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-on-surface truncate">
                        {prov.nickname}
                      </p>
                      <p className="text-[10px] font-mono text-on-surface-variant truncate">
                        {prov.maintainer || prov.tag}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prov.enabled}
                      data-tv-focusable="true"
                      onClick={() => toggleProviderForTrack(currentTrack.id, prov.id)}
                      className={`dpad-focus w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                        prov.enabled ? 'bg-on-surface' : 'bg-white/10 border border-outline-variant'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full shadow transition-transform ${
                          prov.enabled ? 'translate-x-4 bg-background' : 'translate-x-0 bg-slate-400'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Drag & Drop .LRC Quick Zone */}
      <div
        onClick={() => setShowImportModal(true)}
        className={`rounded-2xl border-2 border-dashed p-4 transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-3 ${
          isDraggingFile
            ? 'border-primary bg-primary/10'
            : 'border-outline-variant glass-card hover:border-outline'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-primary shrink-0">
            <FileUp className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-on-surface">
              Drop an .LRC file anywhere here, or click to paste LRC / enhanced timestamps
            </p>
            <p className="text-[11px] text-on-surface-variant">
              Supports standard [mm:ss.xx] timestamps, enhanced &lt;mm:ss.xx&gt; WBW tags, or plain
              verse paste.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-xs font-medium text-on-surface">
          <ClipboardPaste className="w-3.5 h-3.5" />
          <span>Paste / Browse</span>
        </span>
      </div>

      {/* Tap to Sync & Timeline Control Bar */}
      <div className="rounded-2xl glass-panel p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4 w-full sm:w-auto">
          <div className="px-3 py-1.5 rounded-lg glass-card font-mono text-sm font-semibold text-primary tabular-nums">
            {formatTime(workerTime, true)}
          </div>
          <input
            type="range"
            min={0}
            max={totalDur}
            step={0.1}
            value={Math.min(workerTime, totalDur)}
            onChange={(e) => seekTo(Number(e.target.value))}
            aria-label="Track Timeline"
            className="w-full sm:w-64 accent-primary cursor-pointer"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={handleTapToSync}
            disabled={currentLyrics.length === 0}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-on-surface text-background text-xs font-bold shadow-lg hover:opacity-90 transition-all cursor-pointer disabled:opacity-50"
          >
            <Hand className="w-4 h-4" />
            <span>Tap to Sync Line (Spacebar)</span>
          </motion.button>
          <button
            type="button"
            onClick={() => exportTrackLrc(currentTrack.id, false)}
            title="Export .LRC file"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-primary" />
            <span>Export .LRC</span>
          </button>
          <button
            type="button"
            onClick={() => exportTrackCompactJson(currentTrack.id)}
            title="Export Compact Word-Level JSON (.lyrics.json)"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl glass-card text-xs font-mono font-semibold text-primary hover:border-outline cursor-pointer shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>.lyrics.json</span>
          </button>
        </div>
      </div>

      {/* Editable Lines Workspace */}
      <div className="rounded-2xl glass-panel overflow-hidden">
        <div className="px-5 py-3 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2 bg-black/20">
          <span className="text-xs font-semibold text-on-surface flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            <span>Timed Lyric Lines ({currentLyrics.length})</span>
            <span className="text-on-surface-variant">·</span>
            <span className="font-mono text-[11px] text-primary">
              {trackHasWordTimings(currentLyrics)
                ? 'Word-Level JSON Ready'
                : 'Line-Level LRC (Smooth Line Sync)'}
            </span>
          </span>
          <span className="text-[11px] text-on-surface-variant">
            Select a line and press Spacebar to stamp exact time
          </span>
        </div>

        <div className="divide-y divide-outline-variant max-h-[420px] overflow-y-auto">
          {currentLyrics.length === 0 ? (
            <p className="text-xs text-on-surface-variant text-center py-10">
              No lyric lines loaded yet — paste or drop an .lrc file above, click Search LRCLIB, or
              add your first line below.
            </p>
          ) : (
            currentLyrics.map((line) => {
              const isSelected = line.id === selectedLineId;
              return (
                <div
                  key={line.id}
                  onClick={() => setSelectedLineId(line.id)}
                  className={`flex flex-wrap sm:flex-nowrap items-center gap-3 px-4 py-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-white/10' : 'hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLyricLine(currentTrack.id, line.id, {
                          time: Number(Math.max(0, line.time - 0.5).toFixed(2)),
                        });
                      }}
                      title="Nudge -0.5s"
                      className="p-1 rounded glass-card text-on-surface-variant hover:text-on-surface cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        seekTo(line.time);
                      }}
                      className="w-20 text-center font-mono text-xs font-semibold text-primary glass-card px-2 py-1 rounded tabular-nums cursor-pointer"
                    >
                      {formatTime(line.time, true)}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLyricLine(currentTrack.id, line.id, {
                          time: Number((line.time + 0.5).toFixed(2)),
                        });
                      }}
                      title="Nudge +0.5s"
                      className="p-1 rounded glass-card text-on-surface-variant hover:text-on-surface cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={line.text}
                    onChange={(e) =>
                      updateLyricLine(currentTrack.id, line.id, { text: e.target.value })
                    }
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 min-w-[200px] bg-transparent text-sm text-on-surface focus:outline-none border-b border-transparent focus:border-primary/50 py-1"
                  />

                  {lyricsFormat === 'wbw' && line.words && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-on-surface-variant shrink-0 tabular-nums">
                      {line.words.length} WBW words
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Add New Line */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newLineText.trim()) return;
            const created = addLyricLine(currentTrack.id, newLineText.trim(), workerTime);
            setSelectedLineId(created.id);
            setNewLineText('');
          }}
          className="p-4 border-t border-outline-variant bg-black/20 flex items-center gap-2"
        >
          <input
            type="text"
            value={newLineText}
            onChange={(e) => setNewLineText(e.target.value)}
            placeholder="Add new lyric line at current playback time..."
            className="flex-1 px-3.5 py-2 rounded-xl glass-card text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary/50"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer"
          >
            Add Line
          </button>
        </form>
      </div>

      {/* Custom Search LRCLIB Modal */}
      <AnimatePresence>
        {showLrclibModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowLrclibModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="w-full max-w-xl rounded-2xl glass-panel p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display font-bold text-base text-on-surface">
                    Search Custom Song in LRCLIB
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Type any song title or artist to load matching LRC / synced lines directly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLrclibModal(false)}
                  aria-label="Close Search LRCLIB"
                  className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSearchLrclib} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    autoFocus
                    value={lrclibQuery}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      const trig = matchesHorrorSearchTrigger(nextVal);
                      if (trig === 'enter') {
                        setLrclibQuery('');
                        setShowLrclibModal(false);
                        activateNoEscape();
                        return;
                      }
                      if (trig === 'exit' && noEscapeActive) {
                        setLrclibQuery('');
                        setShowLrclibModal(false);
                        deactivateNoEscape();
                        return;
                      }
                      setLrclibQuery(nextVal);
                    }}
                    placeholder="Enter custom song name & artist..."
                    className="w-full pl-3.5 pr-9 py-2.5 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                  />
                  {lrclibQuery && (
                    <button
                      type="button"
                      onClick={() => setLrclibQuery('')}
                      aria-label="Clear LRCLIB search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={lrclibLoading || !lrclibQuery.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {lrclibLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  <span>Search</span>
                </button>
              </form>

              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {lrclibMatches.length === 0 ? (
                  <p className="text-xs text-on-surface-variant text-center py-6">
                    Enter a query above and press Search to browse LRCLIB matches.
                  </p>
                ) : (
                  lrclibMatches.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl glass-card p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-on-surface truncate">
                            {m.trackName || currentTrack.title}
                          </p>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-primary/15 text-primary shrink-0">
                            {m.status.toUpperCase()} · {m.lines.length} lines
                          </span>
                        </div>
                        <p className="text-xs text-on-surface-variant truncate">
                          {m.artistName || currentTrack.artist}
                          {m.albumName ? ` · ${m.albumName}` : ''}
                          {m.duration ? ` · ${formatTime(m.duration)}` : ''}
                        </p>
                        {m.lines[0] && (
                          <p className="text-[11px] text-on-surface-variant/85 italic truncate">
                            &ldquo;{m.lines[0].text}&rdquo;
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleApplyLrclibCandidate(m)}
                        className="px-3 py-1.5 rounded-lg bg-on-surface text-background text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        Load Lyrics
                      </button>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Paste / Drop .LRC Import Modal */}
      <AnimatePresence>
        {showImportModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowImportModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="w-full max-w-lg rounded-2xl glass-panel p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-on-surface">
                  Import .LRC File or Paste Lyrics
                </h2>
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  aria-label="Close"
                  className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleReadFile(file);
                }}
                className={`rounded-xl border-2 border-dashed p-4 text-center space-y-2 transition-colors ${
                  isDraggingFile
                    ? 'border-primary bg-primary/10'
                    : 'border-outline-variant bg-black/20'
                }`}
              >
                <FileUp className="w-6 h-6 text-primary mx-auto" />
                <p className="text-xs text-on-surface">
                  Drag and drop your <code>.lrc</code> or <code>.txt</code> file here
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".lrc,.txt,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleReadFile(file);
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg glass-card text-xs font-semibold text-primary cursor-pointer"
                >
                  Choose .LRC File
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-on-surface-variant">
                  Or paste .LRC / Enhanced LRC text (e.g. [00:12.40] &lt;00:12.40&gt; Word):
                </label>
                <textarea
                  rows={7}
                  value={pastedLrcText}
                  onChange={(e) => setPastedLrcText(e.target.value)}
                  placeholder={`[00:12.40] <00:12.40> Enhanced <00:13.10> or standard LRC...\n[00:16.80] Or paste plain lyric lines to time them with Spacebar.`}
                  className="w-full rounded-xl bg-surface-low border border-outline-variant p-3 text-xs font-mono text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!pastedLrcText.trim()}
                  onClick={() => handleImportSubmit(pastedLrcText, 'Pasted LRC')}
                  className="px-4 py-2 rounded-lg bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Load into Studio
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
