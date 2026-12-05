import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Download, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DownloadProgressItem } from '../types/music';
import { formatBytes } from '../utils/offlineAudioDb';
import { ArtworkImage } from './ArtworkImage';

export const DownloadProgressTray: React.FC = () => {
  const { activeDownloads } = useApp();
  const items = Object.values(activeDownloads) as DownloadProgressItem[];

  if (items.length === 0) return null;

  const activeItems = items.filter((i) => i.status === 'downloading' || i.status === 'saving');
  const overallProgress =
    items.length > 0
      ? Math.round(items.reduce((sum, item) => sum + item.progress, 0) / items.length)
      : 0;

  return (
    <AnimatePresence>
      <motion.aside
        aria-label="Offline Song Download Progress"
        initial={{ opacity: 0, y: 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.96 }}
        transition={{ duration: 0.18 }}
        className="fixed bottom-[140px] md:bottom-[92px] left-4 right-4 sm:left-auto sm:right-6 sm:w-[360px] z-[60] rounded-2xl glass-panel border border-primary/35 shadow-2xl p-3.5 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-on-surface">
            <Download className="w-3.5 h-3.5 text-primary animate-pulse" />
            <span>
              {activeItems.length > 0
                ? `Downloading ${activeItems.length} song${activeItems.length > 1 ? 's' : ''} offline`
                : 'Offline Download'}
            </span>
          </div>
          <span className="font-mono text-[11px] font-bold text-primary tabular-nums">
            {overallProgress}%
          </span>
        </div>

        <div className="space-y-2 max-h-48 overflow-y-auto no-scrollbar">
          {items.slice(0, 4).map((item) => {
            const sizeLabel =
              item.totalBytes > 0
                ? `${formatBytes(item.loadedBytes)} / ${formatBytes(item.totalBytes)}`
                : item.loadedBytes > 0
                ? formatBytes(item.loadedBytes)
                : 'Connecting...';

            return (
              <div
                key={item.trackId}
                className="rounded-xl bg-black/30 border border-outline-variant p-2.5 space-y-1.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0 border border-white/10">
                    <ArtworkImage
                      src={item.artworkUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-on-surface truncate">{item.title}</p>
                    <p className="text-[10px] text-on-surface-variant truncate tabular-nums">
                      {item.status === 'error'
                        ? item.error || 'Download failed'
                        : item.status === 'saving'
                        ? 'Saving audio to device...'
                        : item.status === 'done'
                        ? `Saved offline (${formatBytes(item.loadedBytes)})`
                        : `${item.progress}% · ${sizeLabel}`}
                    </p>
                  </div>
                  <div className="shrink-0">
                    {item.status === 'done' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : item.status === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-rose-400" />
                    ) : (
                      <Loader2 className="w-4 h-4 text-primary animate-spin" />
                    )}
                  </div>
                </div>

                {/* Real-time progress bar */}
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${item.status === 'error' ? 100 : Math.max(3, item.progress)}%`,
                      backgroundColor:
                        item.status === 'error'
                          ? '#f43f5e'
                          : item.status === 'done'
                          ? '#34d399'
                          : 'var(--adaptive-primary)',
                    }}
                  />
                </div>
              </div>
            );
          })}
          {items.length > 4 && (
            <p className="text-[10px] text-on-surface-variant text-right tabular-nums">
              +{items.length - 4} more in queue
            </p>
          )}
        </div>
      </motion.aside>
    </AnimatePresence>
  );
};
