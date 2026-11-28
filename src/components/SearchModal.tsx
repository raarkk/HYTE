import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Download,
  Heart,
  ListPlus,
  Loader2,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

export const SearchModal: React.FC = () => {
  const {
    showSearchModal,
    setShowSearchModal,
    recentSearches,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
    searchResults,
    searchSource,
    isSearching,
    searchYouTubeMusic,
    playTrack,
    openArtistProfile,
    likedTrackIds,
    toggleLikeTrack,
    cacheTrackOffline,
    offlineCache,
    playlists,
    addTrackToPlaylist,
  } = useApp();

  const [queryText, setQueryText] = useState('');
  const [playlistMenuTrackId, setPlaylistMenuTrackId] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearchModal(true);
      } else if (e.key === 'Escape' && showSearchModal) {
        setShowSearchModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSearchModal, setShowSearchModal]);

  useEffect(() => {
    if (!showSearchModal) return;
    const trimmed = queryText.trim();
    if (!trimmed) return;
    const timer = setTimeout(() => {
      void searchYouTubeMusic(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [queryText, showSearchModal, searchYouTubeMusic]);

  const handlePlaySearchedTrack = (track: Track) => {
    addRecentSearch({
      id: `rs-${Date.now()}`,
      type: 'track',
      label: track.title,
      sublabel: track.artist,
      durationFormatted: track.durationFormatted,
      artworkUrl: track.artworkUrl,
      track,
    });
    playTrack(track, 0);
    setShowSearchModal(false);
  };

  return (
    <AnimatePresence>
      {showSearchModal && (
        <motion.div
          key="search-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-start justify-center pt-14 sm:pt-20 px-4"
          onClick={() => setShowSearchModal(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            role="dialog"
            aria-modal="true"
            aria-label="Search YouTube Music & Live Catalog"
            className="w-full max-w-[580px] rounded-2xl bg-surface-container-high/95 border border-outline-variant shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search Input Header */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-outline-variant bg-surface-container-highest/60">
              <Search className="w-4 h-4 text-on-surface-variant shrink-0" />
              <input
                type="text"
                autoFocus
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && queryText.trim()) {
                    addRecentSearch({
                      id: `rs-q-${Date.now()}`,
                      type: 'query',
                      label: queryText.trim(),
                    });
                    void searchYouTubeMusic(queryText.trim());
                  }
                }}
                placeholder="Search live songs, artists, or YouTube Music..."
                className="w-full bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none"
              />
              {isSearching && <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" />}
              {queryText && (
                <button
                  type="button"
                  onClick={() => setQueryText('')}
                  aria-label="Clear search query"
                  className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Body */}
            <div className="max-h-[65vh] overflow-y-auto p-3 space-y-1">
              {!queryText.trim() ? (
                <>
                  <div className="flex items-center justify-between px-2 py-1.5">
                    <span className="text-xs font-medium text-on-surface-variant">
                      Recent searches
                    </span>
                    {recentSearches.length > 0 && (
                      <button
                        type="button"
                        onClick={clearRecentSearches}
                        className="text-xs text-on-surface-variant hover:text-on-surface cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {recentSearches.length === 0 ? (
                    <p className="text-xs text-on-surface-variant text-center py-8">
                      Type any song or artist to search live audio &amp; YouTube Music.
                    </p>
                  ) : (
                    recentSearches.map((item) => {
                      if (item.type === 'query') {
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-surface-container-highest/60 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => setQueryText(item.label)}
                              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <Search className="w-4 h-4 text-on-surface-variant shrink-0 ml-1" />
                              <span className="text-sm text-on-surface truncate">{item.label}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => removeRecentSearch(item.id)}
                              aria-label={`Remove ${item.label}`}
                              className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-surface-container-highest/60 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (item.type === 'artist' && item.artistId) {
                                openArtistProfile(item.artistId, item.label);
                              } else if (item.track) {
                                playTrack(item.track, 0);
                                setShowSearchModal(false);
                              }
                            }}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div
                              className={`w-10 h-10 overflow-hidden shrink-0 border border-outline-variant ${
                                item.type === 'artist' ? 'rounded-full' : 'rounded-lg'
                              }`}
                            >
                              <ArtworkImage
                                src={item.artworkUrl || ''}
                                alt={item.label}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-on-surface truncate">
                                {item.label}
                              </p>
                              {item.sublabel && (
                                <p className="text-xs text-on-surface-variant truncate">
                                  {item.sublabel}
                                </p>
                              )}
                            </div>
                          </button>

                          <div className="flex items-center gap-2 shrink-0 text-on-surface-variant">
                            {item.durationFormatted && (
                              <span className="text-xs font-mono tabular-nums mr-1">
                                {item.durationFormatted}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => removeRecentSearch(item.id)}
                              aria-label={`Remove ${item.label}`}
                              className="p-1 hover:text-on-surface cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between px-2 py-1.5">
                    <span className="text-xs font-medium text-on-surface-variant flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-primary" />
                      {searchSource === 'youtube_api'
                        ? 'Live YouTube + Audio Results'
                        : 'Live Audio Catalog Results'}
                    </span>
                    <span className="text-[11px] font-mono text-on-surface-variant">
                      {searchResults.length} results
                    </span>
                  </div>

                  {isSearching && searchResults.length === 0 ? (
                    <div className="space-y-2 py-4">
                      {[1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className="h-14 rounded-xl bg-surface-container-highest/50 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : !isSearching && searchResults.length === 0 ? (
                    <p className="text-xs text-on-surface-variant text-center py-8">
                      No live tracks found for &ldquo;{queryText.trim()}&rdquo;.
                    </p>
                  ) : (
                    searchResults.map((track, idx) => {
                      const isLiked = likedTrackIds.includes(track.id);
                      const isCached = Boolean(offlineCache[track.id]);
                      return (
                        <motion.div
                          key={track.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: Math.min(idx * 0.025, 0.25) }}
                          className="relative flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-surface-container-highest/65 transition-colors group"
                        >
                          <button
                            type="button"
                            onClick={() => handlePlaySearchedTrack(track)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
                              <ArtworkImage
                                src={track.artworkUrl}
                                alt={track.artworkAlt}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                <Play className="w-4 h-4 text-white fill-current" />
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-on-surface truncate">
                                {track.title}
                              </p>
                              <p className="text-xs text-on-surface-variant truncate">
                                {track.artist} ·{' '}
                                <span className="font-mono text-primary/90">
                                  {track.bpm
                                    ? `${track.bpm} BPM`
                                    : track.source.toUpperCase()}
                                </span>
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-xs font-mono text-on-surface-variant mr-1">
                              {track.durationFormatted}
                            </span>
                            {playlists.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPlaylistMenuTrackId(
                                    playlistMenuTrackId === track.id ? null : track.id
                                  )
                                }
                                title="Add to Playlist"
                                className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary cursor-pointer"
                              >
                                <ListPlus className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleLikeTrack(track)}
                              title="Like song"
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                isLiked
                                  ? 'text-primary'
                                  : 'text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                            </button>
                            <button
                              type="button"
                              onClick={() => cacheTrackOffline(track)}
                              title={
                                isCached
                                  ? 'Cached with preloaded lyrics'
                                  : 'Download offline with preloaded lyrics'
                              }
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                isCached
                                  ? 'text-primary'
                                  : 'text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </div>

                          {playlistMenuTrackId === track.id && playlists.length > 0 && (
                            <div className="absolute right-3 top-12 z-20 w-48 rounded-xl bg-surface-container-highest border border-outline-variant shadow-xl p-1.5 space-y-0.5">
                              {playlists.map((pl) => (
                                <button
                                  key={pl.id}
                                  type="button"
                                  onClick={() => {
                                    void addTrackToPlaylist(pl.id, track);
                                    setPlaylistMenuTrackId(null);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-on-surface hover:bg-primary/15 hover:text-primary truncate cursor-pointer"
                                >
                                  + {pl.title}
                                </button>
                              ))}
                            </div>
                          )}
                        </motion.div>
                      );
                    })
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
