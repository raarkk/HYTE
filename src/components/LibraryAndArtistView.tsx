import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  Clock,
  Download,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  Heart,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  MoreVertical,
  Play,
  Plus,
  Search,
  Share2,
  Shuffle,
  ThumbsUp,
  Trash2,
  Upload,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GUEST_OFFLINE_CACHE_LIMIT } from '../utils/offlineCache';
import { formatBytes } from '../utils/offlineAudioDb';
import { ArtworkImage } from './ArtworkImage';
import { LocalMusicFolderShelf } from './LocalMusicFolderShelf';
import { matchesHorrorSearchTrigger, pickNoEscapeStaticPhrase } from '../utils/noEscapeGlitch';

export const LibraryAndArtistView: React.FC = () => {
  const {
    activeView,
    setActiveView,
    playlists,
    createPlaylist,
    importPlaylistFromUrl,
    togglePlaylistDownloaded,
    tracks,
    artistProfile,
    artistLoading,
    artistError,
    knownArtists,
    openArtistProfile,
    openMusicTrackPage,
    openAlbumPage,
    openPlaylistPage,
    likedTrackIds,
    toggleLikeTrack,
    followedArtistIds,
    toggleFollowArtist,
    offlineCache,
    offlineAudioIds,
    activeDownloads,
    cacheTrackOffline,
    uncacheTrackOffline,
    attachOfflineAudioFile,
    localFolderConfig,
    localFolderTracks,
    saveTrackToLocalFolder,
    playTrack,
    isGuest,
    authUser,
    showToast,
    isOffline,
    libraryShelf,
    setLibraryShelf,
    previewAlbumVignette,
    clearAlbumVignette,
    noEscapeActive,
    activateNoEscape,
    deactivateNoEscape,
    noEscapeGlitchTick,
  } = useApp();

  const [filterTab, setFilterTab] = useState<'all' | 'playlists' | 'artists'>('all');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [importDownloadNow, setImportDownloadNow] = useState(false);
  const [importingPlaylist, setImportingPlaylist] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const selectedShelf = libraryShelf;
  const setSelectedShelf = setLibraryShelf;

  // Artist Page States
  const [bioExpanded, setBioExpanded] = useState(false);
  const [showAllPopularSongs, setShowAllPopularSongs] = useState(false);
  const [artistMenuTrackId, setArtistMenuTrackId] = useState<string | null>(null);

  const cachedList = Object.values(offlineCache);
  const q = libraryQuery.trim().toLowerCase();

  // While offline, restrict playlists strictly to Downloaded Playlists (pl.isDownloaded === true)
  const filteredPlaylists = playlists.filter((pl) => {
    if (isOffline && !pl.isDownloaded) return false;
    if (filterTab === 'playlists' && pl.type !== 'Playlist') return false;
    if (filterTab === 'artists') return false;
    if (q && !pl.title.toLowerCase().includes(q) && !(pl.subtitle || '').toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  const handleImportUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importUrl.trim()) return;
    setImportFeedback(null);
    setImportingPlaylist(true);
    const res = await importPlaylistFromUrl(importUrl.trim(), importDownloadNow);
    setImportingPlaylist(false);
    if (res.ok) {
      setImportUrl('');
      setImportDownloadNow(false);
      setShowImportModal(false);
    } else if (res.message) {
      setImportFeedback(res.message);
    }
  };

  // Live Artist Profile View
  if (activeView === 'artist') {
    if (artistLoading) {
      return (
        <div className="px-4 sm:px-6 lg:px-8 pt-6 pb-8 max-w-[1360px] mx-auto space-y-6">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView('library')}
            className="dpad-focus text-xs font-medium text-on-surface-variant hover:text-primary cursor-pointer rounded px-2 py-1"
          >
            ← Back to Library
          </button>
          <div className="rounded-2xl glass-panel p-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 text-primary animate-spin" />
            <p className="text-xs text-on-surface-variant">Fetching live artist discography...</p>
          </div>
        </div>
      );
    }

    if (artistError || !artistProfile) {
      return (
        <div className="px-4 sm:px-6 lg:px-8 pt-6 pb-8 max-w-[1360px] mx-auto space-y-6">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView('library')}
            className="dpad-focus text-xs font-medium text-on-surface-variant hover:text-primary cursor-pointer rounded px-2 py-1"
          >
            ← Back to Library
          </button>
          <div className="rounded-2xl glass-panel p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-on-surface">
              {artistError || 'Select an artist from any track or search result'}
            </p>
          </div>
        </div>
      );
    }

    const isFollowing = followedArtistIds.includes(artistProfile.id);
    const audienceLabel =
      artistProfile.monthlyAudience ||
      (artistProfile.followers > 0
        ? `${artistProfile.followersFormatted} monthly audience`
        : artistProfile.followersFormatted);
    const popularSongs = showAllPopularSongs
      ? artistProfile.topTracks
      : artistProfile.topTracks.slice(0, 5);

    const handleShuffleArtist = () => {
      if (artistProfile.topTracks.length === 0) return;
      const randomIdx = Math.floor(Math.random() * artistProfile.topTracks.length);
      playTrack(artistProfile.topTracks[randomIdx], 0);
    };

    const handleShareArtist = async () => {
      try {
        await navigator.clipboard?.writeText(window.location.href);
        showToast(`Copied link for ${artistProfile.name}`);
      } catch {
        showToast(`Ready to share ${artistProfile.name}`);
      }
    };

    return (
      <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-10 max-w-[1360px] mx-auto space-y-8">
        <button
          type="button"
          data-tv-focusable="true"
          onClick={() => setActiveView('library')}
          className="dpad-focus text-xs font-medium text-on-surface-variant hover:text-primary transition-colors cursor-pointer rounded px-2 py-1"
        >
          ← Back to Library
        </button>

        {/* Artist Hero */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-8"
        >
          <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden border border-outline-variant shadow-2xl shrink-0 bg-surface-container-high">
            <ArtworkImage
              src={artistProfile.avatarUrl}
              alt={artistProfile.name}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-on-surface truncate">
                {artistProfile.name}
              </h1>
              {artistProfile.verified && (
                <BadgeCheck className="w-6 h-6 text-sky-400 fill-sky-400/20 shrink-0" />
              )}
            </div>

            <p className="text-sm sm:text-base text-on-surface-variant font-medium tabular-nums">
              {audienceLabel}
            </p>

            {artistProfile.bio && (
              <div className="max-w-2xl space-y-1">
                <p
                  className={`text-xs sm:text-sm text-on-surface-variant leading-relaxed ${
                    bioExpanded ? '' : 'line-clamp-2'
                  }`}
                >
                  {artistProfile.bio}
                </p>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => setBioExpanded(!bioExpanded)}
                  className="dpad-focus text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer rounded"
                >
                  {bioExpanded ? 'Show less' : 'Show all'}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {artistProfile.topTracks[0] && (
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => playTrack(artistProfile.topTracks[0], 0)}
                  className="dpad-focus px-6 py-2.5 rounded-full bg-on-surface text-background font-semibold text-sm flex items-center gap-2 shadow-lg hover:opacity-90 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play</span>
                </motion.button>
              )}

              <button
                type="button"
                data-tv-focusable="true"
                onClick={handleShuffleArtist}
                title="Shuffle artist tracks"
                aria-label="Shuffle artist tracks"
                className="dpad-focus w-10 h-10 rounded-full glass-card flex items-center justify-center text-on-surface hover:border-outline cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => toggleFollowArtist(artistProfile.id, artistProfile.name)}
                title={isFollowing ? 'In Library' : 'Add to Library'}
                aria-label={isFollowing ? 'Remove from Library' : 'Add to Library'}
                className={`dpad-focus w-10 h-10 rounded-full glass-card flex items-center justify-center cursor-pointer ${
                  isFollowing ? 'text-primary border-primary/50' : 'text-on-surface'
                }`}
              >
                {isFollowing ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => void handleShareArtist()}
                title="Share Artist"
                aria-label="Share Artist"
                className="dpad-focus w-10 h-10 rounded-full glass-card flex items-center justify-center text-on-surface hover:border-outline cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </motion.section>

        {/* Popular Songs */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg sm:text-xl font-bold text-on-surface">
              Popular Songs
            </h2>
            {artistProfile.topTracks.length > 5 && (
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowAllPopularSongs(!showAllPopularSongs)}
                className="dpad-focus text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer rounded px-2 py-1"
              >
                {showAllPopularSongs ? 'Show less' : 'Show all'}
              </button>
            )}
          </div>

          <div className="space-y-1">
            {popularSongs.map((track) => {
              const isLiked = likedTrackIds.includes(track.id);
              const menuOpen = artistMenuTrackId === track.id;
              return (
                <div
                  key={track.id}
                  className="relative flex items-center justify-between gap-4 px-3 py-2.5 rounded-xl hover:bg-white/5 transition-colors group"
                >
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => playTrack(track, 0)}
                    className="dpad-focus flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer rounded"
                  >
                    <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
                      <ArtworkImage
                        src={track.artworkUrl}
                        alt={track.artworkAlt}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-on-surface truncate">
                        {track.title}
                      </p>
                      <p className="text-xs text-on-surface-variant truncate">{track.artist}</p>
                    </div>
                  </button>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-xs text-on-surface-variant tabular-nums">
                      {track.durationFormatted}
                    </span>
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => setArtistMenuTrackId(menuOpen ? null : track.id)}
                      aria-label={`Options for ${track.title}`}
                      className="dpad-focus p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </div>

                  {menuOpen && (
                    <div className="absolute right-4 top-12 z-20 w-44 rounded-xl glass-panel shadow-xl p-1.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          openMusicTrackPage(track, true);
                          setArtistMenuTrackId(null);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-on-surface hover:bg-white/10 cursor-pointer text-left"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-primary" />
                        <span>Open Song Page</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          toggleLikeTrack(track);
                          setArtistMenuTrackId(null);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-on-surface hover:bg-white/10 cursor-pointer text-left"
                      >
                        <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current text-primary' : ''}`} />
                        <span>{isLiked ? 'Liked' : 'Like Song'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          cacheTrackOffline(track);
                          setArtistMenuTrackId(null);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-on-surface hover:bg-white/10 cursor-pointer text-left"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Offline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void saveTrackToLocalFolder(track);
                          setArtistMenuTrackId(null);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-on-surface hover:bg-white/10 cursor-pointer text-left"
                      >
                        <FolderPlus className="w-3.5 h-3.5 text-primary" />
                        <span>Save to Local Folder</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Albums Shelf */}
        {artistProfile.albums.length > 0 && (
          <section className="space-y-3.5">
            <h2 className="font-display text-lg sm:text-xl font-bold text-on-surface">Albums</h2>
            <div className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2">
              {artistProfile.albums.map((alb) => (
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
                  className="dpad-focus w-40 sm:w-44 shrink-0 space-y-2 cursor-pointer group text-left rounded-xl"
                >
                  <div className="aspect-square rounded-xl overflow-hidden border border-outline-variant bg-surface-container-high shadow-md">
                    <ArtworkImage
                      src={alb.artworkUrl}
                      alt={alb.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-on-surface truncate">{alb.title}</p>
                    {alb.releaseYear && (
                      <p className="text-xs text-on-surface-variant tabular-nums">
                        {alb.releaseYear}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Singles Shelf */}
        {artistProfile.singles && artistProfile.singles.length > 0 && (
          <section className="space-y-3.5">
            <h2 className="font-display text-lg sm:text-xl font-bold text-on-surface">Singles</h2>
            <div className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2">
              {artistProfile.singles.map((sgl) => (
                <button
                  key={sgl.id}
                  type="button"
                  data-tv-focusable="true"
                  onMouseEnter={() => previewAlbumVignette(sgl.artworkUrl, sgl.title)}
                  onMouseLeave={clearAlbumVignette}
                  onFocus={() => previewAlbumVignette(sgl.artworkUrl, sgl.title)}
                  onBlur={clearAlbumVignette}
                  onClick={() => {
                    clearAlbumVignette();
                    openAlbumPage(sgl, false);
                  }}
                  className="dpad-focus w-40 sm:w-44 shrink-0 space-y-2 cursor-pointer group text-left rounded-xl"
                >
                  <div className="aspect-square rounded-xl overflow-hidden border border-outline-variant bg-surface-container-high shadow-md">
                    <ArtworkImage
                      src={sgl.artworkUrl}
                      alt={sgl.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-on-surface truncate">{sgl.title}</p>
                    {sgl.releaseYear && (
                      <p className="text-xs text-on-surface-variant tabular-nums">
                        {sgl.releaseYear}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // Library View — Spotify & YouTube Link Importer + Per-Playlist Offline Download + Strict Offline Mode
  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-8 max-w-[1440px] mx-auto space-y-6">
      {isOffline && (
        <div className="rounded-2xl glass-panel border border-amber-400/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300 shrink-0">
              <WifiOff className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-on-surface">
                Offline PWA Mode Active
              </p>
              <p className="text-[11px] text-on-surface-variant">
                Showing Downloaded Songs ({cachedList.length}), Cached, and Downloaded Playlists
                only. Settings also remains accessible.
              </p>
            </div>
          </div>
          {selectedShelf !== 'cached' && (
            <button
              type="button"
              onClick={() => {
                setFilterTab('all');
                setSelectedShelf('cached');
              }}
              className="px-3 py-1.5 rounded-lg bg-on-surface text-background text-xs font-semibold cursor-pointer"
            >
              Show Cached Songs
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
            Library
          </h1>

          {!isOffline && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => {
                  setImportFeedback(null);
                  setShowImportModal(true);
                }}
                className="dpad-focus inline-flex items-center gap-2 px-3.5 py-2 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-outline cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-primary" />
                <span>Import Spotify / YouTube Link</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(
              isOffline
                ? ([
                    ['all', 'Offline Ready'],
                    ['playlists', 'Downloaded Playlists'],
                  ] as const)
                : ([
                    ['all', 'All'],
                    ['playlists', 'Playlists'],
                    ['artists', 'Artists'],
                  ] as const)
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                data-tv-focusable="true"
                onClick={() => {
                  setFilterTab(tab);
                  setSelectedShelf(null);
                }}
                className={`dpad-focus px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  filterTab === tab
                    ? 'bg-on-surface text-background'
                    : 'glass-card text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={libraryQuery}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  const trig = matchesHorrorSearchTrigger(nextVal);
                  if (trig === 'enter') {
                    setLibraryQuery('');
                    activateNoEscape();
                    return;
                  }
                  if (trig === 'exit' && noEscapeActive) {
                    setLibraryQuery('');
                    deactivateNoEscape();
                    return;
                  }
                  setLibraryQuery(nextVal);
                }}
                placeholder={
                  noEscapeActive
                    ? pickNoEscapeStaticPhrase(noEscapeGlitchTick)
                    : 'Search library'
                }
                className="pl-8 pr-7 py-1.5 rounded-lg glass-card text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary/50 w-44 sm:w-52"
              />
              {libraryQuery && (
                <button
                  type="button"
                  onClick={() => setLibraryQuery('')}
                  aria-label="Clear library search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>

            <div className="flex items-center rounded-lg glass-card p-0.5">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={`dpad-focus p-1.5 rounded-md cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-surface-container-highest text-on-surface'
                    : 'text-on-surface-variant'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={`dpad-focus p-1.5 rounded-md cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-surface-container-highest text-on-surface'
                    : 'text-on-surface-variant'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>

            {!isOffline && (
              <motion.button
                whileTap={{ scale: 0.95 }}
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowCreateModal(true)}
                className="dpad-focus inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-on-surface text-background text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create playlist</span>
              </motion.button>
            )}
          </div>
        </div>
      </div>

      {/* Artists Grid (Online Only) */}
      {filterTab === 'artists' && !isOffline ? (
        knownArtists.length === 0 ? (
          <div className="rounded-2xl glass-panel p-8 text-center space-y-2">
            <Users className="w-8 h-8 text-primary mx-auto opacity-80" />
            <p className="text-sm font-semibold text-on-surface">No visited artists yet</p>
            <p className="text-xs text-on-surface-variant">
              Tap any artist name on Home or in Search to view their discography, bio, and singles.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {knownArtists.map((artist, idx) => (
              <motion.button
                key={artist.id}
                data-tv-focusable="true"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
                type="button"
                onClick={() => openArtistProfile(artist.id, artist.name)}
                className="dpad-focus text-left group space-y-2.5 p-3 rounded-2xl glass-card hover:border-outline transition-colors cursor-pointer"
              >
                <div className="aspect-square rounded-full overflow-hidden border border-outline-variant">
                  <ArtworkImage
                    src={artist.avatarUrl}
                    alt={artist.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="text-center space-y-0.5">
                  <p className="font-semibold text-sm text-on-surface inline-flex items-center gap-1 justify-center">
                    {artist.name}
                    {artist.verified && <BadgeCheck className="w-3.5 h-3.5 text-sky-400" />}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {artist.monthlyAudience || artist.followersFormatted}
                  </p>
                </div>
              </motion.button>
            ))}
          </div>
        )
      ) : (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5'
              : 'space-y-2'
          }
        >
          {/* Offline-Always Shelves: Cached & Downloaded Songs */}
          {(filterTab === 'all' || filterTab === 'playlists') && (
            <>
              <motion.button
                whileHover={{ y: -3 }}
                type="button"
                data-tv-focusable="true"
                onClick={() => setSelectedShelf(selectedShelf === 'cached' ? null : 'cached')}
                className={`dpad-focus text-left group cursor-pointer rounded-xl ${
                  viewMode === 'list'
                    ? 'flex items-center gap-4 p-2.5 glass-card w-full'
                    : 'space-y-2'
                }`}
              >
                <div
                  className={`${
                    viewMode === 'list' ? 'w-14 h-14' : 'aspect-square w-full'
                  } rounded-xl bg-gradient-to-br from-neutral-900 via-zinc-900 to-slate-800 flex items-center justify-center border border-outline-variant shadow-lg`}
                >
                  <Clock className="w-1/3 h-1/3 text-slate-300" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-on-surface">Cached</p>
                  <p className="text-xs text-on-surface-variant tabular-nums">
                    {cachedList.length}
                    {isGuest ? ` / ${GUEST_OFFLINE_CACHE_LIMIT} (Guest)` : ' tracks'}
                  </p>
                </div>
              </motion.button>

              <motion.button
                whileHover={{ y: -3 }}
                type="button"
                data-tv-focusable="true"
                onClick={() => setSelectedShelf(selectedShelf === 'device' ? null : 'device')}
                className={`dpad-focus text-left group cursor-pointer rounded-xl ${
                  viewMode === 'list'
                    ? 'flex items-center gap-4 p-2.5 glass-card w-full'
                    : 'space-y-2'
                }`}
              >
                <div
                  className={`${
                    viewMode === 'list' ? 'w-14 h-14' : 'aspect-square w-full'
                  } rounded-xl bg-gradient-to-br from-zinc-950 via-zinc-800 to-zinc-900 flex items-center justify-center border border-outline-variant shadow-lg`}
                >
                  <FolderOpen className="w-1/3 h-1/3 text-slate-300" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-on-surface">Downloaded Songs</p>
                  <p className="text-xs text-on-surface-variant tabular-nums">
                    {cachedList.length} offline-ready
                  </p>
                </div>
              </motion.button>

              <motion.button
                whileHover={{ y: -3 }}
                type="button"
                data-tv-focusable="true"
                onClick={() =>
                  setSelectedShelf(selectedShelf === 'local-folder' ? null : 'local-folder')
                }
                className={`dpad-focus text-left group cursor-pointer rounded-xl ${
                  viewMode === 'list'
                    ? 'flex items-center gap-4 p-2.5 glass-card w-full'
                    : 'space-y-2'
                }`}
              >
                <div
                  className={`${
                    viewMode === 'list' ? 'w-14 h-14' : 'aspect-square w-full'
                  } rounded-xl bg-gradient-to-br from-slate-900 via-zinc-900 to-neutral-800 flex items-center justify-center border ${
                    selectedShelf === 'local-folder'
                      ? 'border-primary/60'
                      : 'border-outline-variant'
                  } shadow-lg relative`}
                >
                  <FolderPlus className="w-1/3 h-1/3 text-primary" />
                  {localFolderConfig.permissionState === 'needs_permission' && (
                    <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-semibold text-amber-300">
                      Reconnect
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-on-surface truncate">
                    {localFolderConfig.permissionState !== 'unconfigured'
                      ? `Local Folder · ${localFolderConfig.folderName}`
                      : 'Local Folder'}
                  </p>
                  <p className="text-xs text-on-surface-variant tabular-nums truncate">
                    {localFolderConfig.permissionState === 'unconfigured'
                      ? 'Pick folder · Audio + .LRC'
                      : localFolderConfig.permissionState === 'needs_permission'
                      ? 'Tap to restore access'
                      : `${localFolderTracks.length} local file${localFolderTracks.length === 1 ? '' : 's'}`}
                  </p>
                </div>
              </motion.button>

              {!isOffline && (
                <>
                  <motion.button
                    whileHover={{ y: -3 }}
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => setSelectedShelf(selectedShelf === 'liked' ? null : 'liked')}
                    className={`dpad-focus text-left group cursor-pointer rounded-xl ${
                      viewMode === 'list'
                        ? 'flex items-center gap-4 p-2.5 glass-card w-full'
                        : 'space-y-2'
                    }`}
                  >
                    <div
                      className={`${
                        viewMode === 'list' ? 'w-14 h-14' : 'aspect-square w-full'
                      } rounded-xl bg-gradient-to-br from-zinc-900 via-neutral-800 to-zinc-700 flex items-center justify-center border border-outline-variant shadow-lg`}
                    >
                      <Heart className="w-1/3 h-1/3 text-slate-200 fill-slate-200/80" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-on-surface">Liked Songs</p>
                      <p className="text-xs text-on-surface-variant tabular-nums">
                        {likedTrackIds.length} songs
                      </p>
                    </div>
                  </motion.button>

                  <motion.button
                    whileHover={{ y: -3 }}
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => setSelectedShelf(selectedShelf === 'liked' ? null : 'liked')}
                    className={`dpad-focus text-left group cursor-pointer rounded-xl ${
                      viewMode === 'list'
                        ? 'flex items-center gap-4 p-2.5 glass-card w-full'
                        : 'space-y-2'
                    }`}
                  >
                    <div
                      className={`${
                        viewMode === 'list' ? 'w-14 h-14' : 'aspect-square w-full'
                      } rounded-xl bg-gradient-to-br from-slate-700 via-zinc-900 to-black flex items-center justify-center border border-outline-variant shadow-lg`}
                    >
                      <ThumbsUp className="w-1/3 h-1/3 text-slate-100 fill-slate-100" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-on-surface">Liked Music</p>
                      <p className="text-xs text-on-surface-variant">
                        Auto playlist · {authUser ? authUser.displayName || 'You' : 'Local'} ·{' '}
                        {likedTrackIds.length} songs
                      </p>
                    </div>
                  </motion.button>
                </>
              )}
            </>
          )}

          {/* User + Spotify/YouTube Imported Playlists */}
          {filteredPlaylists.map((pl, idx) => (
            <motion.div
              key={pl.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.04, 0.25) }}
              className={`relative group ${
                viewMode === 'list'
                  ? 'flex items-center justify-between gap-4 p-2.5 glass-card rounded-xl w-full'
                  : 'space-y-2'
              }`}
            >
              <button
                data-tv-focusable="true"
                type="button"
                onMouseEnter={() => {
                  if (pl.type === 'Album') previewAlbumVignette(pl.artworkUrl, pl.title);
                }}
                onMouseLeave={clearAlbumVignette}
                onFocus={() => {
                  if (pl.type === 'Album') previewAlbumVignette(pl.artworkUrl, pl.title);
                }}
                onBlur={clearAlbumVignette}
                onClick={() => setSelectedShelf(selectedShelf === pl.id ? null : pl.id)}
                className={`dpad-focus text-left cursor-pointer rounded-xl ${
                  viewMode === 'list' ? 'flex items-center gap-4 min-w-0 flex-1' : 'w-full space-y-2'
                }`}
              >
                <div
                  className={`${
                    viewMode === 'list' ? 'w-14 h-14 shrink-0' : 'aspect-square w-full'
                  } rounded-xl overflow-hidden bg-surface-container-high border border-outline-variant shadow-lg relative`}
                >
                  {pl.mosaicUrls && pl.mosaicUrls.length >= 4 ? (
                    <div className="grid grid-cols-2 grid-rows-2 w-full h-full">
                      {pl.mosaicUrls.slice(0, 4).map((url, mIdx) => (
                        <ArtworkImage
                          key={`${pl.id}-m-${mIdx}`}
                          src={url}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ))}
                    </div>
                  ) : (
                    <ArtworkImage
                      src={pl.artworkUrl}
                      alt={pl.artworkAlt}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  )}

                  {pl.isDownloaded && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-emerald-500/85 text-[10px] font-mono font-bold text-zinc-950 inline-flex items-center gap-1">
                      <Download className="w-2.5 h-2.5" />
                      <span>OFFLINE</span>
                    </span>
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-sm font-semibold text-on-surface truncate">{pl.title}</p>
                  <p className="text-xs text-on-surface-variant truncate">
                    {pl.subtitle || `${pl.type} · ${pl.trackCount} songs`}
                  </p>
                </div>
              </button>

              {!isOffline && (
                <button
                  type="button"
                  onClick={() => togglePlaylistDownloaded(pl.id)}
                  title={
                    pl.isDownloaded
                      ? 'Downloaded for offline playback (tap to unmark)'
                      : 'Download playlist for offline playback'
                  }
                  aria-label="Toggle playlist offline download"
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                    viewMode === 'list'
                      ? ''
                      : 'absolute top-2 right-2 backdrop-blur-md bg-black/55'
                  } ${
                    pl.isDownloaded
                      ? 'border-primary/50 text-primary'
                      : 'border-white/15 text-white/80 hover:text-white'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              )}
            </motion.div>
          ))}
        </div>
      )}

      {/* Expanded Shelf Tracks Drawer */}
      {selectedShelf && (
        <section className="rounded-2xl glass-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-on-surface">
              {selectedShelf === 'liked'
                ? 'Liked Songs'
                : selectedShelf === 'cached'
                ? 'Cached Songs with Preloaded Lyrics'
                : selectedShelf === 'device'
                ? 'Downloaded Songs on This Device'
                : selectedShelf === 'local-folder'
                ? `Local Music Folder · ${localFolderConfig.folderName}`
                : playlists.find((p) => p.id === selectedShelf)?.title || 'Playlist Tracks'}
            </h2>
            <div className="flex items-center gap-2">
              {!isOffline &&
                selectedShelf !== 'liked' &&
                selectedShelf !== 'cached' &&
                selectedShelf !== 'device' &&
                selectedShelf !== 'local-folder' &&
                (() => {
                  const targetPl = playlists.find((p) => p.id === selectedShelf);
                  if (!targetPl) return null;
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => openPlaylistPage(targetPl)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg glass-card text-xs font-semibold text-on-surface hover:border-outline cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-primary" />
                        <span>Open Page</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePlaylistDownloaded(targetPl.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          targetPl.isDownloaded
                            ? 'bg-primary/20 border border-primary/40 text-primary'
                            : 'glass-card text-on-surface hover:border-outline'
                        }`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{targetPl.isDownloaded ? 'Downloaded Offline' : 'Download Playlist'}</span>
                      </button>
                    </>
                  );
                })()}

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setSelectedShelf(null)}
                className="dpad-focus text-xs text-on-surface-variant hover:text-on-surface cursor-pointer rounded px-2 py-1"
              >
                Close
              </button>
            </div>
          </div>

          {selectedShelf === 'local-folder' ? (
            <LocalMusicFolderShelf externalQuery={libraryQuery} />
          ) : selectedShelf === 'cached' || selectedShelf === 'device' ? (
            cachedList.length === 0 ? (
              <p className="text-xs text-on-surface-variant py-4">
                No tracks cached offline yet. Tap Download on any track or playlist to download full
                audio and lyrics onto this device.
              </p>
            ) : (
              <div className="divide-y divide-outline-variant">
                {cachedList.map((bundle) => {
                  const dlItem = activeDownloads[bundle.track.id];
                  const hasRealAudio =
                    offlineAudioIds.has(bundle.track.id) || Boolean(bundle.hasOfflineAudio);
                  const isPreview =
                    (bundle.audioKind || bundle.track.audioKind) === 'preview_30s';
                  const isDownloadingNow =
                    dlItem?.status === 'downloading' || dlItem?.status === 'saving';
                  return (
                    <div key={bundle.track.id} className="py-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          data-tv-focusable="true"
                          onClick={() => playTrack(bundle.track, 0)}
                          className="dpad-focus flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer rounded"
                        >
                          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0">
                            <ArtworkImage
                              src={bundle.track.artworkUrl}
                              alt={bundle.track.artworkAlt}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-medium text-on-surface truncate">
                                {bundle.track.title}
                              </p>
                              {isPreview && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/45 text-[10px] font-semibold text-amber-300 shrink-0">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>30s Preview</span>
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-on-surface-variant truncate">
                              {bundle.track.artist} · {bundle.lyrics.length} lines (
                              {bundle.providerNickname})
                              {hasRealAudio && bundle.audioSizeBytes
                                ? ` · ${formatBytes(bundle.audioSizeBytes)} Offline Audio`
                                : !hasRealAudio
                                ? ' · Audio not downloaded'
                                : ' · Offline Audio Ready'}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!hasRealAudio && !isOffline && !isDownloadingNow && (
                            <button
                              type="button"
                              onClick={() => void cacheTrackOffline(bundle.track)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/20 border border-primary/45 text-primary text-[11px] font-semibold cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>Download Audio</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void saveTrackToLocalFolder(bundle.track)}
                            title="Save paired audio + .lrc + .json to Local Music Folder"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass-card border border-outline-variant hover:border-primary/45 text-[11px] font-medium text-on-surface cursor-pointer whitespace-nowrap"
                          >
                            <FolderPlus className="w-3 h-3 text-primary" />
                            <span>Save to Folder</span>
                          </button>
                          <label
                            title="Attach full-length local audio file (.mp3, .m4a, .wav)"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass-card border border-outline-variant hover:border-primary/45 text-[11px] font-medium text-on-surface cursor-pointer whitespace-nowrap"
                          >
                            <Upload className="w-3 h-3 text-primary" />
                            <span>Attach Full Audio</span>
                            <input
                              type="file"
                              accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (file) void attachOfflineAudioFile(bundle.track, file);
                              }}
                            />
                          </label>
                          {isDownloadingNow && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 text-primary font-mono text-[11px] tabular-nums">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>{dlItem.progress}%</span>
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => uncacheTrackOffline(bundle.track.id)}
                            aria-label="Remove cached track"
                            className="p-1.5 text-on-surface-variant hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isDownloadingNow && (
                        <div className="space-y-1 pl-[52px]">
                          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-150"
                              style={{
                                width: `${Math.max(4, dlItem.progress)}%`,
                                backgroundColor: 'var(--adaptive-primary)',
                              }}
                            />
                          </div>
                          <p className="text-[10px] font-mono text-on-surface-variant tabular-nums">
                            {dlItem.status === 'saving'
                              ? 'Saving audio to device...'
                              : dlItem.totalBytes > 0
                              ? `${dlItem.progress}% · ${formatBytes(dlItem.loadedBytes)} / ${formatBytes(dlItem.totalBytes)}`
                              : `${dlItem.progress}% · ${formatBytes(dlItem.loadedBytes)}`}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            (() => {
              const targetPlaylist = playlists.find((p) => p.id === selectedShelf);
              const shelfTracks =
                selectedShelf === 'liked'
                  ? tracks.filter((t) => likedTrackIds.includes(t.id))
                  : targetPlaylist?.tracksMeta && targetPlaylist.tracksMeta.length > 0
                  ? targetPlaylist.tracksMeta
                  : tracks.filter((t) => targetPlaylist?.trackIds.includes(t.id));

              if (shelfTracks.length === 0) {
                return (
                  <p className="text-xs text-on-surface-variant py-4">
                    No tracks here yet. Heart tracks, import a Spotify/YouTube playlist link, or add
                    tracks from Search.
                  </p>
                );
              }
              return (
                <div className="divide-y divide-outline-variant">
                  {shelfTracks.map((track) => {
                    const dlItem = activeDownloads[track.id];
                    const hasRealAudio =
                      offlineAudioIds.has(track.id) || Boolean(offlineCache[track.id]?.hasOfflineAudio);
                    const isDownloadingNow =
                      dlItem?.status === 'downloading' || dlItem?.status === 'saving';
                    return (
                      <div key={track.id} className="py-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <button
                            type="button"
                            data-tv-focusable="true"
                            onClick={() => playTrack(track, 0)}
                            className="dpad-focus flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer rounded"
                          >
                            <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0">
                              <ArtworkImage
                                src={track.artworkUrl}
                                alt={track.artworkAlt}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-on-surface truncate">
                                {track.title}
                              </p>
                              <p className="text-xs text-on-surface-variant truncate">
                                {track.artist}
                                {track.durationFormatted ? ` · ${track.durationFormatted}` : ''}
                                {hasRealAudio ? ' · Offline Ready' : ''}
                              </p>
                            </div>
                          </button>
                          {!isOffline && (
                            <button
                              type="button"
                              onClick={() => void cacheTrackOffline(track)}
                              title={
                                isDownloadingNow
                                  ? `Downloading ${dlItem.progress}%`
                                  : hasRealAudio
                                  ? 'Downloaded offline'
                                  : 'Download full audio & lyrics offline'
                              }
                              className={`p-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1 ${
                                isDownloadingNow
                                  ? 'text-primary'
                                  : hasRealAudio
                                  ? 'text-emerald-400'
                                  : 'text-on-surface-variant hover:text-primary'
                              }`}
                            >
                              {isDownloadingNow ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span className="text-[11px] font-mono tabular-nums">
                                    {dlItem.progress}%
                                  </span>
                                </>
                              ) : hasRealAudio ? (
                                <Check className="w-4 h-4" />
                              ) : (
                                <Download className="w-4 h-4" />
                              )}
                            </button>
                          )}
                        </div>
                        {isDownloadingNow && (
                          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden ml-[52px] max-w-[calc(100%-52px)]">
                            <div
                              className="h-full rounded-full transition-all duration-150"
                              style={{
                                width: `${Math.max(4, dlItem.progress)}%`,
                                backgroundColor: 'var(--adaptive-primary)',
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()
          )}
        </section>
      )}

      {/* Import Spotify or YouTube Playlist Link Modal */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowImportModal(false)}
        >
          <form
            onSubmit={handleImportUrlSubmit}
            className="w-full max-w-md rounded-2xl glass-panel p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-primary" />
                <h2 className="font-display font-bold text-lg text-on-surface">
                  Import Spotify / YouTube Playlist
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                aria-label="Close"
                className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-on-surface-variant leading-relaxed">
              Paste a public Spotify or YouTube playlist URL to import its tracklist directly into
              your Library.
            </p>

            <input
              type="text"
              required
              autoFocus
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              placeholder="open.spotify.com/playlist/... or youtube.com/playlist?list=..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-low border border-outline-variant text-xs text-on-surface focus:outline-none focus:border-primary"
            />

            <label className="flex items-center gap-2.5 text-xs text-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={importDownloadNow}
                onChange={(e) => setImportDownloadNow(e.target.checked)}
                className="accent-primary"
              />
              <span>Download tracks for offline PWA playback</span>
            </label>

            {importFeedback && <p className="text-xs text-rose-400">{importFeedback}</p>}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={importingPlaylist || !importUrl.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-on-surface text-background text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {importingPlaylist && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{importingPlaylist ? 'Importing...' : 'Add to Library'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Playlist Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl glass-panel p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display font-bold text-lg text-on-surface">Create Playlist</h2>
            <input
              type="text"
              autoFocus
              value={newPlaylistTitle}
              onChange={(e) => setNewPlaylistTitle(e.target.value)}
              placeholder="Playlist name (e.g., Late Night Silver)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (newPlaylistTitle.trim()) {
                    void createPlaylist(newPlaylistTitle);
                    setNewPlaylistTitle('');
                    setShowCreateModal(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-on-surface text-background text-xs font-semibold cursor-pointer"
              >
                Create &amp; Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
