import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  Disc,
  Download,
  ExternalLink,
  Heart,
  LayoutGrid,
  ListMusic,
  ListPlus,
  Loader2,
  MoreVertical,
  Music2,
  Play,
  Quote,
  RotateCcw,
  Search,
  SlidersHorizontal,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import {
  corruptCrazinessText,
  matchesHorrorSearchTrigger,
  pickNoEscapeStaticPhrase,
} from '../utils/noEscapeGlitch';

type SearchTabId = 'all' | 'songs' | 'lyrics' | 'artists' | 'albums' | 'playlists';

const AUTO_SEARCH_DELAY_MS = 350;

export const SearchModal: React.FC = () => {
  const {
    hasCompletedSetup,
    activeView,
    showSearchModal,
    setShowSearchModal,
    recentSearches,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
    lastSearchQuery,
    searchResults,
    searchLyricMatches,
    searchArtists,
    searchAlbums,
    searchPlaylists,
    isSearching,
    searchYouTubeMusic,
    clearActiveSearch,
    playTrack,
    openArtistProfile,
    openMusicTrackPage,
    openAlbumPage,
    openPlaylistPage,
    openSearchPage,
    likedTrackIds,
    toggleLikeTrack,
    cacheTrackOffline,
    offlineCache,
    playlists,
    addTrackToPlaylist,
    reorderQueuePlayNext,
    getTrackProviders,
    hasTrackProviderOverrides,
    toggleProviderForTrack,
    resetTrackProviderOverrides,
    refetchLyrics,
    currentTrack,
    previewAlbumVignette,
    clearAlbumVignette,
    noEscapeActive,
    activateNoEscape,
    deactivateNoEscape,
  } = useApp();

  const [queryText, setQueryText] = useState(lastSearchQuery || '');
  const [activeTab, setActiveTab] = useState<SearchTabId>('all');
  const [menuTrackId, setMenuTrackId] = useState<string | null>(null);
  const [playlistSubmenuId, setPlaylistSubmenuId] = useState<string | null>(null);
  const [providerSubmenuId, setProviderSubmenuId] = useState<string | null>(null);
  const lastExecutedQueryRef = useRef<string>(lastSearchQuery || '');
  const wasOpenRef = useRef<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const justOpened = showSearchModal && !wasOpenRef.current;
    wasOpenRef.current = showSearchModal;
    if (justOpened && !queryText && lastSearchQuery) {
      lastExecutedQueryRef.current = lastSearchQuery;
      setQueryText(lastSearchQuery);
    }
  }, [showSearchModal, queryText, lastSearchQuery]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!hasCompletedSetup || activeView === 'onboarding') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearchModal(true);
      } else if (e.key === 'Escape' && showSearchModal) {
        setShowSearchModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasCompletedSetup, activeView, showSearchModal, setShowSearchModal]);

  // Fast 350ms Pause Auto-Search (Immediate search right when typing pauses)
  useEffect(() => {
    if (!showSearchModal) {
      clearAlbumVignette();
      return;
    }
    const trimmed = queryText.trim();
    const trigger = matchesHorrorSearchTrigger(trimmed);
    if (trigger === 'enter') {
      setQueryText('');
      lastExecutedQueryRef.current = '';
      clearActiveSearch();
      setShowSearchModal(false);
      activateNoEscape();
      return;
    }
    if (trigger === 'exit' && noEscapeActive) {
      setQueryText('');
      lastExecutedQueryRef.current = '';
      clearActiveSearch();
      setShowSearchModal(false);
      deactivateNoEscape();
      return;
    }
    if (!trimmed) {
      lastExecutedQueryRef.current = '';
      return;
    }
    if (trimmed === lastExecutedQueryRef.current) {
      return;
    }

    const timer = setTimeout(() => {
      lastExecutedQueryRef.current = trimmed;
      void searchYouTubeMusic(trimmed);
    }, AUTO_SEARCH_DELAY_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [
    queryText,
    showSearchModal,
    searchYouTubeMusic,
    clearAlbumVignette,
    clearActiveSearch,
    setShowSearchModal,
    noEscapeActive,
    activateNoEscape,
    deactivateNoEscape,
  ]);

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

  const handleOpenArtist = (id: string, name: string, artworkUrl?: string) => {
    addRecentSearch({
      id: `rs-art-${Date.now()}`,
      type: 'artist',
      label: name,
      artistId: id,
      artworkUrl,
    });
    setShowSearchModal(false);
    openArtistProfile(id, name);
  };

  const combinedLyricHits = useMemo(() => {
    const map = new Map<string, Track>();
    for (const hit of searchLyricMatches) {
      map.set(hit.id, hit);
    }
    for (const tr of searchResults) {
      if (tr.lyricSnippet && !map.has(tr.id)) {
        map.set(tr.id, tr);
      }
    }
    return Array.from(map.values());
  }, [searchLyricMatches, searchResults]);

  const allTabTracks = useMemo(() => {
    const map = new Map<string, Track>();
    for (const tr of searchResults) map.set(tr.id, tr);
    for (const lhit of combinedLyricHits) {
      if (!map.has(lhit.id)) map.set(lhit.id, lhit);
    }
    return Array.from(map.values());
  }, [searchResults, combinedLyricHits]);

  const tabs: Array<{ id: SearchTabId; label: string; icon: React.ReactNode }> = [
    { id: 'all', label: 'All', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { id: 'songs', label: 'Songs', icon: <Music2 className="w-3.5 h-3.5" /> },
    { id: 'lyrics', label: 'Lyrics', icon: <Quote className="w-3.5 h-3.5" /> },
    { id: 'artists', label: 'Artists', icon: <UserIcon className="w-3.5 h-3.5" /> },
    { id: 'albums', label: 'Albums', icon: <Disc className="w-3.5 h-3.5" /> },
    { id: 'playlists', label: 'Playlists', icon: <ListMusic className="w-3.5 h-3.5" /> },
  ];

  const hasQuery = Boolean(queryText.trim());
  const topArtist = searchArtists[0];
  const visibleTrackList =
    activeTab === 'lyrics'
      ? combinedLyricHits
      : activeTab === 'songs'
      ? searchResults
      : activeTab === 'all'
      ? allTabTracks
      : [];

  return (
    <AnimatePresence>
      {showSearchModal && hasCompletedSetup && activeView !== 'onboarding' && (
        <motion.div
          key="search-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-12 sm:pt-16 px-4"
          onClick={() => {
            setMenuTrackId(null);
            setShowSearchModal(false);
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            role="dialog"
            aria-modal="true"
            aria-label="Search Songs, Lyrics, Artists, Albums and Playlists"
            className="w-full max-w-[620px] rounded-2xl glass-panel shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Search Bar */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-outline-variant bg-black/25">
              <Search className="w-4 h-4 text-primary shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                autoFocus
                data-tv-focusable="true"
                value={queryText}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  const trig = matchesHorrorSearchTrigger(nextVal);
                  if (trig === 'enter') {
                    setQueryText('');
                    lastExecutedQueryRef.current = '';
                    clearActiveSearch();
                    setShowSearchModal(false);
                    activateNoEscape();
                    return;
                  }
                  if (trig === 'exit' && noEscapeActive) {
                    setQueryText('');
                    lastExecutedQueryRef.current = '';
                    clearActiveSearch();
                    setShowSearchModal(false);
                    deactivateNoEscape();
                    return;
                  }
                  setQueryText(nextVal);
                  if (!nextVal.trim()) {
                    lastExecutedQueryRef.current = '';
                    clearActiveSearch();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && queryText.trim()) {
                    const trimmed = queryText.trim();
                    const trig = matchesHorrorSearchTrigger(trimmed);
                    if (trig === 'enter') {
                      setQueryText('');
                      setShowSearchModal(false);
                      activateNoEscape();
                      return;
                    }
                    if (trig === 'exit' && noEscapeActive) {
                      setQueryText('');
                      setShowSearchModal(false);
                      deactivateNoEscape();
                      return;
                    }
                    lastExecutedQueryRef.current = trimmed;
                    addRecentSearch({
                      id: `rs-q-${Date.now()}`,
                      type: 'query',
                      label: trimmed,
                    });
                    void searchYouTubeMusic(trimmed);
                  }
                }}
                placeholder={
                  noEscapeActive
                    ? `${pickNoEscapeStaticPhrase(0)} — Search if you dare...`
                    : 'Search songs, lyrics snippets, artists, or albums...'
                }
                className="dpad-focus w-full bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none rounded px-1"
              />
              {isSearching && <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0" />}
              {queryText && (
                <>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      const trimmed = queryText.trim();
                      if (trimmed) openSearchPage(trimmed);
                    }}
                    title="Open Full Search Page (/search)"
                    aria-label="Open Full Search Page"
                    className="dpad-focus px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-medium text-primary cursor-pointer shrink-0 inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span className="hidden sm:inline">/search</span>
                  </button>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      setQueryText('');
                      lastExecutedQueryRef.current = '';
                      clearActiveSearch();
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search query"
                    className="dpad-focus w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>

            {/* Category Filter Tabs */}
            {hasQuery && (
              <div className="flex items-center gap-1.5 px-3.5 py-2.5 border-b border-outline-variant overflow-x-auto no-scrollbar bg-black/15">
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  const countBadge =
                    tab.id === 'lyrics' && combinedLyricHits.length > 0
                      ? combinedLyricHits.length
                      : null;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => setActiveTab(tab.id)}
                      className={`dpad-focus inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-surface-container-highest text-on-surface border border-outline'
                          : 'text-on-surface-variant hover:text-on-surface hover:bg-white/5'
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                      {countBadge !== null && (
                        <span className="text-[10px] font-mono text-primary tabular-nums">
                          {countBadge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Results / Recent Body */}
            <div className="max-h-[62vh] overflow-y-auto p-3 space-y-1">
              {!hasQuery ? (
                <>
                  <div className="flex items-center justify-between px-2 py-1.5">
                    <span className="text-xs font-medium text-on-surface-variant">
                      Recent searches
                    </span>
                    {recentSearches.length > 0 && (
                      <button
                        type="button"
                        data-tv-focusable="true"
                        onClick={clearRecentSearches}
                        className="dpad-focus text-xs text-on-surface-variant hover:text-on-surface cursor-pointer rounded px-1.5 py-0.5"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {recentSearches.length === 0 ? (
                    <p className="text-xs text-on-surface-variant text-center py-8">
                      {noEscapeActive
                        ? corruptCrazinessText(
                            'You have no escape. Listen to the message of hell.',
                            'search-empty',
                            1,
                            'medium'
                          )
                        : 'Type an artist, song, album, or lyric phrase — searches automatically as soon as you pause typing.'}
                    </p>
                  ) : (
                    recentSearches.map((item) => {
                      if (item.type === 'query') {
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-white/5 transition-colors"
                          >
                            <button
                              type="button"
                              data-tv-focusable="true"
                              onClick={() => setQueryText(item.label)}
                              className="dpad-focus flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer rounded"
                            >
                              <Search className="w-4 h-4 text-on-surface-variant shrink-0 ml-1" />
                              <span className="text-sm text-on-surface truncate">{item.label}</span>
                            </button>
                            <button
                              type="button"
                              data-tv-focusable="true"
                              onClick={() => removeRecentSearch(item.id)}
                              aria-label={`Remove ${item.label}`}
                              className="dpad-focus p-1 text-on-surface-variant hover:text-on-surface cursor-pointer rounded"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-white/5 transition-colors"
                        >
                          <button
                            type="button"
                            data-tv-focusable="true"
                            onClick={() => {
                              if (item.type === 'artist' && item.artistId) {
                                setShowSearchModal(false);
                                openArtistProfile(item.artistId, item.label);
                              } else if (item.track) {
                                playTrack(item.track, 0);
                                setShowSearchModal(false);
                              }
                            }}
                            className="dpad-focus flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer rounded"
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
                              data-tv-focusable="true"
                              onClick={() => removeRecentSearch(item.id)}
                              aria-label={`Remove ${item.label}`}
                              className="dpad-focus p-1 hover:text-on-surface cursor-pointer rounded"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </>
              ) : isSearching && allTabTracks.length === 0 && searchArtists.length === 0 ? (
                <div className="space-y-2 py-4 px-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <div
                      key={n}
                      className="h-14 rounded-xl bg-surface-container-highest/50 animate-pulse"
                    />
                  ))}
                </div>
              ) : (
                <>
                  {/* Top Artist Row in All Tab, or full Artists Tab */}
                  {(activeTab === 'all' || activeTab === 'artists') &&
                    (activeTab === 'all' ? (topArtist ? [topArtist] : []) : searchArtists).map(
                      (artist) => (
                        <div
                          key={artist.id}
                          className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-white/5 transition-colors"
                        >
                          <button
                            type="button"
                            data-tv-focusable="true"
                            onClick={() =>
                              handleOpenArtist(artist.id, artist.name, artist.artworkUrl)
                            }
                            className="dpad-focus flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer rounded"
                          >
                            <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 border border-outline-variant bg-surface-container-high">
                              <ArtworkImage
                                src={artist.artworkUrl}
                                alt={artist.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-semibold text-on-surface truncate">
                                  {artist.name}
                                </span>
                                {artist.verified && (
                                  <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                )}
                              </div>
                              {activeTab === 'artists' && (
                                <p className="text-xs text-on-surface-variant truncate">
                                  {artist.followers && artist.followers > 0
                                    ? `${artist.followers.toLocaleString()} fans`
                                    : 'Artist'}
                                </p>
                              )}
                            </div>
                          </button>

                          <button
                            type="button"
                            data-tv-focusable="true"
                            onClick={() =>
                              handleOpenArtist(artist.id, artist.name, artist.artworkUrl)
                            }
                            aria-label={`Open ${artist.name}`}
                            className="dpad-focus p-2 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </div>
                      )
                    )}

                  {/* Songs / Lyric Matches List */}
                  {visibleTrackList.map((track) => {
                    const isLiked = likedTrackIds.includes(track.id);
                    const isCached = Boolean(offlineCache[track.id]);
                    const menuOpen = menuTrackId === track.id;

                    return (
                      <div
                        key={track.id}
                        className="relative flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-white/5 transition-colors group"
                      >
                        <button
                          type="button"
                          data-tv-focusable="true"
                          onClick={() => handlePlaySearchedTrack(track)}
                          className="dpad-focus flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer rounded"
                        >
                          <div className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
                            <ArtworkImage
                              src={track.artworkUrl}
                              alt={track.artworkAlt}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <Play className="w-4 h-4 text-white fill-current" />
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-on-surface truncate">
                              {track.title}
                            </p>
                            <p className="text-xs text-on-surface-variant truncate">
                              <span>{track.artist}</span>
                              {track.viewCountFormatted && (
                                <span className="font-mono text-[11px] text-primary/80 tabular-nums">
                                  {' · '}
                                  {track.viewCountFormatted} views
                                </span>
                              )}
                            </p>
                            {track.lyricSnippet && (
                              <p className="text-[11px] text-primary/90 italic truncate mt-0.5 flex items-center gap-1">
                                <Quote className="w-3 h-3 shrink-0 opacity-75" />
                                <span className="truncate">&ldquo;{track.lyricSnippet}&rdquo;</span>
                              </p>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          {hasTrackProviderOverrides(track.id) && (
                            <span className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/30">
                              {getTrackProviders(track.id).filter((p) => p.enabled).length} Lyrics ON
                            </span>
                          )}
                          <span className="text-xs font-mono text-on-surface-variant tabular-nums">
                            {track.durationFormatted}
                          </span>

                          <button
                            type="button"
                            data-tv-focusable="true"
                            onClick={() => {
                              setPlaylistSubmenuId(null);
                              setProviderSubmenuId(null);
                              setMenuTrackId(menuOpen ? null : track.id);
                            }}
                            aria-label="Track options"
                            className="dpad-focus p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </div>

                        {menuOpen && (
                          <div className="absolute right-3 top-12 z-30 w-64 rounded-xl glass-panel shadow-2xl p-1.5 space-y-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                reorderQueuePlayNext(track.id);
                                setMenuTrackId(null);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-on-surface hover:bg-white/10 cursor-pointer text-left"
                            >
                              <Play className="w-3.5 h-3.5 text-primary" />
                              <span>Play Next</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                toggleLikeTrack(track);
                                setMenuTrackId(null);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-on-surface hover:bg-white/10 cursor-pointer text-left"
                            >
                              <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current text-primary' : ''}`} />
                              <span>{isLiked ? 'Remove from Liked' : 'Add to Liked'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                cacheTrackOffline(track);
                                setMenuTrackId(null);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-on-surface hover:bg-white/10 cursor-pointer text-left"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{isCached ? 'Cached Offline' : 'Download Offline'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                openMusicTrackPage(track, true);
                                setMenuTrackId(null);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-on-surface hover:bg-white/10 cursor-pointer text-left"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-primary" />
                              <span>Open Song Page</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowSearchModal(false);
                                openArtistProfile(track.artistId, track.artist);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-on-surface hover:bg-white/10 cursor-pointer text-left"
                            >
                              <UserIcon className="w-3.5 h-3.5" />
                              <span>Go to Artist</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setPlaylistSubmenuId(null);
                                setProviderSubmenuId(
                                  providerSubmenuId === track.id ? null : track.id
                                );
                              }}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-on-surface hover:bg-white/10 cursor-pointer text-left"
                            >
                              <span className="flex items-center gap-2">
                                <SlidersHorizontal className="w-3.5 h-3.5 text-primary" />
                                <span>Lyric Providers for Song</span>
                              </span>
                              <span className="text-[10px] font-mono text-primary">
                                {getTrackProviders(track.id).filter((p) => p.enabled).length}/
                                {getTrackProviders(track.id).length}
                              </span>
                            </button>

                            {providerSubmenuId === track.id && (
                              <div className="px-2 py-2 space-y-1.5 border-t border-outline-variant bg-black/35 rounded-lg">
                                <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
                                  {getTrackProviders(track.id).map((prov) => (
                                    <div
                                      key={prov.id}
                                      className="flex items-center justify-between gap-2 py-1 px-1.5 rounded hover:bg-white/5"
                                    >
                                      <span className="text-[11px] text-on-surface truncate">
                                        {prov.nickname}
                                      </span>
                                      <button
                                        type="button"
                                        role="switch"
                                        aria-checked={prov.enabled}
                                        onClick={() => toggleProviderForTrack(track.id, prov.id)}
                                        className={`w-8 h-4.5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                                          prov.enabled
                                            ? 'bg-on-surface'
                                            : 'bg-white/15 border border-white/15'
                                        }`}
                                      >
                                        <div
                                          className={`w-3.5 h-3.5 rounded-full shadow transition-transform ${
                                            prov.enabled
                                              ? 'translate-x-3.5 bg-background'
                                              : 'translate-x-0 bg-slate-400'
                                          }`}
                                        />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                                <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/10">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (currentTrack?.id === track.id) {
                                        void refetchLyrics(track.id);
                                      } else {
                                        handlePlaySearchedTrack(track);
                                      }
                                      setMenuTrackId(null);
                                    }}
                                    className="flex-1 py-1 px-2 rounded bg-on-surface text-background text-[11px] font-semibold cursor-pointer text-center"
                                  >
                                    {currentTrack?.id === track.id ? 'Refetch Lyrics' : 'Play & Fetch'}
                                  </button>
                                  {hasTrackProviderOverrides(track.id) && (
                                    <button
                                      type="button"
                                      onClick={() => resetTrackProviderOverrides(track.id)}
                                      title="Reset providers for this track"
                                      className="p-1 rounded bg-white/10 text-on-surface-variant hover:text-on-surface cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}

                            {playlists.length > 0 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProviderSubmenuId(null);
                                    setPlaylistSubmenuId(
                                      playlistSubmenuId === track.id ? null : track.id
                                    );
                                  }}
                                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-on-surface hover:bg-white/10 cursor-pointer text-left"
                                >
                                  <ListPlus className="w-3.5 h-3.5" />
                                  <span>Add to Playlist</span>
                                </button>
                                {playlistSubmenuId === track.id && (
                                  <div className="pl-3 pt-1 space-y-0.5 border-t border-outline-variant">
                                    {playlists.map((pl) => (
                                      <button
                                        key={pl.id}
                                        type="button"
                                        onClick={() => {
                                          void addTrackToPlaylist(pl.id, track);
                                          setMenuTrackId(null);
                                        }}
                                        className="w-full text-left px-2 py-1.5 rounded text-[11px] text-primary hover:bg-white/10 truncate cursor-pointer"
                                      >
                                        + {pl.title}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {activeTab === 'lyrics' && !isSearching && combinedLyricHits.length === 0 && (
                    <p className="text-xs text-on-surface-variant text-center py-8">
                      No matching lyric lines found for &ldquo;{queryText.trim()}&rdquo;. Press Enter
                      to query LRCLIB lyrics.
                    </p>
                  )}

                  {/* Albums Tab */}
                  {activeTab === 'albums' &&
                    (searchAlbums.length === 0 ? (
                      <p className="text-xs text-on-surface-variant text-center py-8">
                        No matching albums found for &ldquo;{queryText.trim()}&rdquo;.
                      </p>
                    ) : (
                      searchAlbums.map((alb) => (
                        <button
                          key={alb.id}
                          type="button"
                          data-tv-focusable="true"
                          onMouseEnter={() => previewAlbumVignette(alb.artworkUrl, alb.title)}
                          onMouseLeave={clearAlbumVignette}
                          onFocus={() => previewAlbumVignette(alb.artworkUrl, alb.title)}
                          onBlur={clearAlbumVignette}
                          onClick={() => {
                            clearAlbumVignette();
                            openAlbumPage(alb, false);
                          }}
                          className="dpad-focus w-full flex items-center gap-3.5 px-2.5 py-2 rounded-xl hover:bg-white/5 transition-colors text-left cursor-pointer"
                        >
                          <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
                            <ArtworkImage
                              src={alb.artworkUrl}
                              alt={alb.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-on-surface truncate">
                              {alb.title}
                            </p>
                            <p className="text-xs text-on-surface-variant truncate">
                              {alb.artist}
                              {alb.releaseYear ? ` · ${alb.releaseYear}` : ''}
                            </p>
                          </div>
                        </button>
                      ))
                    ))}

                  {/* Playlists Tab */}
                  {activeTab === 'playlists' &&
                    (searchPlaylists.length === 0 ? (
                      <p className="text-xs text-on-surface-variant text-center py-8">
                        No matching playlists found for &ldquo;{queryText.trim()}&rdquo;.
                      </p>
                    ) : (
                      searchPlaylists.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          data-tv-focusable="true"
                          onClick={() => {
                            openPlaylistPage(pl);
                          }}
                          className="dpad-focus w-full flex items-center gap-3.5 px-2.5 py-2 rounded-xl hover:bg-white/5 transition-colors text-left cursor-pointer"
                        >
                          <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
                            <ArtworkImage
                              src={pl.artworkUrl}
                              alt={pl.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-on-surface truncate">
                              {pl.title}
                            </p>
                            <p className="text-xs text-on-surface-variant truncate">
                              {pl.ownerName} · {pl.trackCount} tracks
                            </p>
                          </div>
                        </button>
                      ))
                    ))}

                  {!isSearching &&
                    activeTab === 'all' &&
                    allTabTracks.length === 0 &&
                    searchArtists.length === 0 && (
                      <p className="text-xs text-on-surface-variant text-center py-8">
                        No live results found for &ldquo;{queryText.trim()}&rdquo;.
                      </p>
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
