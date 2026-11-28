import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Cloud,
  Download,
  FileText,
  Hand,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { formatTime, useApp } from '../context/AppContext';
import { ArtworkImage } from './ArtworkImage';

export const LyricsSyncStudioView: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    togglePlay,
    currentTime,
    playbackDuration,
    seekTo,
    currentLyrics,
    lyricsFormat,
    setLyricsFormat,
    refetchLyrics,
    updateLyricLine,
    addLyricLine,
    autoSyncLyrics,
    saveCustomLyricsToCloud,
    cacheTrackOffline,
    exportTrackLrc,
    setShowSearchModal,
    showToast,
  } = useApp();

  const [selectedLineId, setSelectedLineId] = useState<string>(currentLyrics[0]?.id || '');
  const [newLineText, setNewLineText] = useState('');

  useEffect(() => {
    if (!currentLyrics.some((l) => l.id === selectedLineId) && currentLyrics[0]) {
      setSelectedLineId(currentLyrics[0].id);
    }
  }, [currentLyrics, selectedLineId]);

  const handleTapToSync = () => {
    if (!currentTrack) return;
    const idx = currentLyrics.findIndex((l) => l.id === selectedLineId);
    const target = idx >= 0 ? currentLyrics[idx] : currentLyrics[0];
    if (!target) return;

    updateLyricLine(currentTrack.id, target.id, {
      time: Number(currentTime.toFixed(2)),
    });
    showToast(`Stamped "${target.text.slice(0, 26)}..." at ${formatTime(currentTime, true)}`);

    if (idx >= 0 && idx + 1 < currentLyrics.length) {
      setSelectedLineId(currentLyrics[idx + 1].id);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
  }, [selectedLineId, currentTime, currentTrack?.id, currentLyrics]);

  if (!currentTrack) {
    return (
      <div className="px-4 sm:px-6 lg:px-8 pt-6 pb-8 max-w-4xl mx-auto">
        <div className="rounded-2xl bg-surface/85 border border-outline-variant p-8 text-center space-y-4">
          <Sparkles className="w-8 h-8 text-primary mx-auto" />
          <h1 className="font-display text-xl font-bold text-on-surface">Lyrics Sync Studio</h1>
          <p className="text-xs text-on-surface-variant">
            Select or search any live track first to edit WBW/LBL lyric timestamps and download
            offline bundles.
          </p>
          <button
            type="button"
            onClick={() => setShowSearchModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search Live Track</span>
          </button>
        </div>
      </div>
    );
  }

  const totalDur = playbackDuration > 0 ? playbackDuration : currentTrack.duration || 30;

  const handleDownloadWithPreloadedLyrics = () => {
    cacheTrackOffline(currentTrack);
    exportTrackLrc(currentTrack.id, true);
  };

  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-8 max-w-[1360px] mx-auto space-y-6">
      {/* Studio Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl bg-surface/85 border border-outline-variant p-5">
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
              Lyrics Sync Studio ·{' '}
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
            onClick={togglePlay}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-on-surface text-background text-xs font-semibold cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </motion.button>

          <button
            type="button"
            onClick={() => setLyricsFormat(lyricsFormat === 'wbw' ? 'lbl' : 'wbw')}
            className="px-3 py-2 rounded-xl bg-surface-container-high border border-outline-variant text-xs font-mono font-semibold text-primary cursor-pointer"
          >
            Mode: {lyricsFormat === 'wbw' ? 'Word-by-Word (WBW)' : 'Line-by-Line (LBL)'}
          </button>

          <button
            type="button"
            onClick={() => void refetchLyrics(currentTrack.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-xs font-medium text-on-surface cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-primary" />
            <span>Refetch Live</span>
          </button>

          <button
            type="button"
            onClick={() => autoSyncLyrics(currentTrack.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-xs font-medium text-on-surface cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5 text-primary" />
            <span>{currentTrack.bpm ? `Snap ${currentTrack.bpm} BPM` : 'Snap Grid'}</span>
          </button>

          <button
            type="button"
            onClick={() => void saveCustomLyricsToCloud(currentTrack.id)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant text-xs font-medium text-on-surface cursor-pointer"
          >
            <Cloud className="w-3.5 h-3.5 text-primary" />
            <span>Save Cloud</span>
          </button>

          <motion.button
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={handleDownloadWithPreloadedLyrics}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold shadow-md hover:brightness-105 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download + Preloaded Lyrics</span>
          </motion.button>
        </div>
      </div>

      {/* Tap to Sync & Timeline Control Bar */}
      <div className="rounded-2xl bg-surface/85 border border-outline-variant p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4 w-full sm:w-auto">
          <div className="px-3 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant font-mono text-sm font-semibold text-primary tabular-nums">
            {formatTime(currentTime, true)}
          </div>
          <input
            type="range"
            min={0}
            max={totalDur}
            step={0.1}
            value={Math.min(currentTime, totalDur)}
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
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-on-primary text-xs font-bold shadow-lg hover:brightness-105 transition-all cursor-pointer disabled:opacity-50"
          >
            <Hand className="w-4 h-4" />
            <span>Tap to Sync Line (Spacebar)</span>
          </motion.button>
          <button
            type="button"
            onClick={() => exportTrackLrc(currentTrack.id, false)}
            title="Export .LRC file"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-surface-container-high border border-outline-variant text-xs font-medium text-on-surface hover:border-primary/40 cursor-pointer shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-secondary" />
            <span>.LRC</span>
          </button>
        </div>
      </div>

      {/* Editable Lines Workspace */}
      <div className="rounded-2xl bg-surface/85 border border-outline-variant overflow-hidden">
        <div className="px-5 py-3 border-b border-outline-variant flex items-center justify-between bg-surface-container-high/50">
          <span className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            Timed Lyric Lines ({currentLyrics.length})
          </span>
          <span className="text-[11px] text-on-surface-variant">
            Select a line and press Spacebar to stamp exact timestamp
          </span>
        </div>

        <div className="divide-y divide-outline-variant max-h-[420px] overflow-y-auto">
          {currentLyrics.length === 0 ? (
            <p className="text-xs text-on-surface-variant text-center py-10">
              No fetched lyric lines for this track yet — add your own lines below or click Refetch
              Live above.
            </p>
          ) : (
            currentLyrics.map((line) => {
              const isSelected = line.id === selectedLineId;
              return (
                <div
                  key={line.id}
                  onClick={() => setSelectedLineId(line.id)}
                  className={`flex flex-wrap sm:flex-nowrap items-center gap-3 px-4 py-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-primary/10' : 'hover:bg-surface-container-high/40'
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
                      className="p-1 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        seekTo(line.time);
                      }}
                      className="w-20 text-center font-mono text-xs font-semibold text-primary bg-surface-container-high px-2 py-1 rounded border border-outline-variant tabular-nums cursor-pointer"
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
                      className="p-1 rounded bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface cursor-pointer"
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

                  {line.words && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant shrink-0">
                      {line.words.length} WBW tokens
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
            const created = addLyricLine(currentTrack.id, newLineText.trim(), currentTime);
            setSelectedLineId(created.id);
            setNewLineText('');
          }}
          className="p-4 border-t border-outline-variant bg-surface-container-low flex items-center gap-2"
        >
          <input
            type="text"
            value={newLineText}
            onChange={(e) => setNewLineText(e.target.value)}
            placeholder="Add new lyric line at current playback time..."
            className="flex-1 px-3.5 py-2 rounded-xl bg-surface-container-high border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary/50"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            Add Line
          </button>
        </form>
      </div>
    </div>
  );
};
