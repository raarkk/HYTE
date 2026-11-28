import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ListMusic, Play, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ArtworkImage } from './ArtworkImage';

export const QueueDrawerModal: React.FC = () => {
  const {
    showQueueDrawer,
    setShowQueueDrawer,
    currentTrack,
    queue,
    playTrack,
    reorderQueuePlayNext,
  } = useApp();

  return (
    <AnimatePresence>
      {showQueueDrawer && (
        <motion.div
          key="queue-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-end"
          onClick={() => setShowQueueDrawer(false)}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            aria-label="Playback Queue"
            className="w-full max-w-sm bg-surface border-l border-outline-variant h-full flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListMusic className="w-4 h-4 text-primary" />
                <h2 className="font-display font-bold text-base text-on-surface">Up Next</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowQueueDrawer(false)}
                aria-label="Close queue"
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {currentTrack && (
              <div className="p-4 border-b border-outline-variant bg-surface-container-high/40">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary mb-2">
                  Now Playing
                </p>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0">
                    <ArtworkImage
                      src={currentTrack.artworkUrl}
                      alt={currentTrack.artworkAlt}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-on-surface truncate">
                      {currentTrack.title}
                    </p>
                    <p className="text-xs text-on-surface-variant truncate">
                      {currentTrack.artist}
                      {currentTrack.bpm ? ` · ${currentTrack.bpm} BPM` : ''}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {queue.length === 0 ? (
                <p className="text-xs text-on-surface-variant text-center py-8">
                  Queue is empty. Play tracks from Search or Global Charts to populate Up Next.
                </p>
              ) : (
                queue.map((track, idx) => (
                  <motion.div
                    key={track.id}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(idx * 0.025, 0.25) }}
                    className="flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-surface-container-high/60 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => playTrack(track, 0)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 relative group">
                        <ArtworkImage
                          src={track.artworkUrl}
                          alt={track.artworkAlt}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center">
                          <Play className="w-3.5 h-3.5 text-white fill-current" />
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-on-surface truncate">
                          {track.title}
                        </p>
                        <p className="text-[11px] text-on-surface-variant truncate">
                          {track.artist} · {track.durationFormatted}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => reorderQueuePlayNext(track.id)}
                      className="px-2 py-1 rounded text-[10px] font-medium bg-surface-container-high text-on-surface-variant hover:text-primary cursor-pointer shrink-0"
                    >
                      Play next
                    </button>
                  </motion.div>
                ))
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
