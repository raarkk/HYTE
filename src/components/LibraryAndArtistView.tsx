import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  BadgeCheck,
  Clock,
  Disc,
  Download,
  FolderOpen,
  Heart,
  LayoutGrid,
  List,
  Loader2,
  Play,
  Plus,
  Search,
  ThumbsUp,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GUEST_OFFLINE_CACHE_LIMIT } from '../utils/offlineCache';
import { ArtworkImage } from './ArtworkImage';

export const LibraryAndArtistView: React.FC = () => {
  const {
    activeView,
    setActiveView,
    playlists,
    createPlaylist,
    tracks,
    artistProfile,
    artistLoading,
    artistError,
    knownArtists,
    openArtistProfile,
    likedTrackIds,
    followedArtistIds,
    toggleFollowArtist,
    offlineCache,
    cacheTrackOffline,
    uncacheTrackOffline,
    playTrack,
    isGuest,
    firebaseUser,
  } = useApp();

  const [filterTab, setFilterTab] = useState<'all' | 'playlists' | 'albums' | 'artists'>('all');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const [selectedShelf, setSelectedShelf] = useState<
    null | 'liked' | 'cached' | 'device' | string
  >(null);

  const cachedList = Object.values(offlineCache);
  const q = libraryQuery.trim().toLowerCase();

  const filteredPlaylists = playlists.filter((pl) => {
    if (filterTab === 'playlists' && pl.type !== 'Playlist') return false;
    if (filterTab === 'albums' && pl.type !== 'Album') return false;
    if (filterTab === 'artists') return false;
    if (q && !pl.title.toLowerCase().includes(q) && !(pl.subtitle || '').toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  // Live Artist Profile View
  if (activeView === 'artist') {
    if (artistLoading) {
      return (
        <div className="px-4 sm:px-6 lg:px-8 pt-6 pb-8 max-w-[1360px] mx-auto space-y-6">
          <button
            type="button"
            onClick={() => setActiveView('library')}
            className="text-xs font-medium text-on-surface-variant hover:text-primary cursor-pointer"
          >
            ← Back to Library
          </button>
          <div className="rounded-2xl bg-surface-container-high/60 border border-outline-variant p-12 flex flex-col items-center justify-center gap-3">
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
            onClick={() => setActiveView('library')}
            className="text-xs font-medium text-on-surface-variant hover:text-primary cursor-pointer"
          >
            ← Back to Library
          </button>
          <div className="rounded-2xl bg-surface-container-high/60 border border-outline-variant p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-on-surface">
              {artistError || 'Select an artist from any track or search result'}
            </p>
          </div>
        </div>
      );
    }

    const isFollowing = followedArtistIds.includes(artistProfile.id);
    const displayFollowers =
      artistProfile.followers > 0
        ? (artistProfile.followers + (isFollowing ? 1 : 0)).toLocaleString()
        : artistProfile.followersFormatted;

    return (
      <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-8 max-w-[1360px] mx-auto space-y-8">
        <button
          type="button"
          onClick={() => setActiveView('library')}
          className="text-xs font-medium text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
        >
          ← Back to Library
        </button>

        {/* Live Artist Hero Banner */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative rounded-2xl overflow-hidden border border-outline-variant bg-surface-container-high shadow-2xl"
        >
          <div className="h-56 sm:h-72 relative">
            <ArtworkImage
              src={artistProfile.heroImage || artistProfile.avatarUrl}
              alt={artistProfile.name}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" />
          </div>

          <div className="relative px-6 sm:px-8 pb-7 -mt-20 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="flex items-end gap-4">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-2 border-primary/50 shadow-xl shrink-0">
                <ArtworkImage
                  src={artistProfile.avatarUrl}
                  alt={artistProfile.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-2">
                {artistProfile.verified && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/15 border border-primary/35 text-primary text-xs font-semibold">
                    <BadgeCheck className="w-4 h-4 fill-primary/20" />
                    <span>Verified Artist</span>
                  </div>
                )}
                <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-on-surface">
                  {artistProfile.name}
                </h1>
                <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-on-surface-variant">
                  <span className="inline-flex items-center gap-1.5 font-mono text-on-surface font-semibold">
                    <Users className="w-3.5 h-3.5 text-primary" />
                    {displayFollowers}{' '}
                    <span className="font-body font-normal text-on-surface-variant">
                      {artistProfile.followers > 0 ? 'followers' : ''}
                    </span>
                  </span>
                  {typeof artistProfile.albumCount === 'number' && artistProfile.albumCount > 0 && (
                    <>
                      <span className="text-outline">•</span>
                      <span className="inline-flex items-center gap-1.5">
                        <Disc className="w-3.5 h-3.5 text-secondary" />
                        {artistProfile.albumCount} albums
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {artistProfile.topTracks[0] && (
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => playTrack(artistProfile.topTracks[0], 0)}
                  className="px-5 py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm flex items-center gap-2 shadow-lg hover:brightness-105 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Play Top Track
                </motion.button>
              )}
              <motion.button
                whileTap={{ scale: 0.94 }}
                type="button"
                onClick={() => toggleFollowArtist(artistProfile.id, artistProfile.name)}
                className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                  isFollowing
                    ? 'bg-primary/15 border-primary text-primary'
                    : 'bg-surface-container-highest border-outline-variant text-on-surface hover:border-primary/40'
                }`}
              >
                {isFollowing ? 'Following' : 'Follow'}
              </motion.button>
            </div>
          </div>
        </motion.div>

        {/* Live Popular Tracks */}
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-on-surface">Top Tracks</h2>
          <div className="rounded-2xl bg-surface/80 border border-outline-variant divide-y divide-outline-variant overflow-hidden">
            {artistProfile.topTracks.map((track, idx) => (
              <div
                key={track.id}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-surface-container-high/60 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => playTrack(track, 0)}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span className="w-5 text-xs font-mono text-on-surface-variant text-right">
                    {idx + 1}
                  </span>
                  <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0">
                    <ArtworkImage
                      src={track.artworkUrl}
                      alt={track.artworkAlt}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-on-surface truncate">{track.title}</p>
                    <p className="text-xs text-on-surface-variant truncate">{track.album}</p>
                  </div>
                </button>
                <div className="flex items-center gap-3 shrink-0">
                  {track.bpm && (
                    <span className="hidden sm:inline font-mono text-xs text-primary bg-primary/10 px-2 py-0.5 rounded">
                      {track.bpm} BPM
                    </span>
                  )}
                  <span className="font-mono text-xs text-on-surface-variant">
                    {track.durationFormatted}
                  </span>
                  <button
                    type="button"
                    onClick={() => cacheTrackOffline(track)}
                    title="Download with preloaded lyrics"
                    className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Live Discography Albums */}
        {artistProfile.albums.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-on-surface">Albums &amp; Releases</h2>
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
              {artistProfile.albums.map((alb) => (
                <div
                  key={alb.id}
                  onClick={() => alb.firstTrack && playTrack(alb.firstTrack, 0)}
                  className="w-40 shrink-0 space-y-2 cursor-pointer group"
                >
                  <div className="aspect-square rounded-xl overflow-hidden border border-outline-variant bg-surface-container-high">
                    <ArtworkImage
                      src={alb.artworkUrl}
                      alt={alb.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <p className="text-xs font-semibold text-on-surface truncate">{alb.title}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // Library View
  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-8 max-w-[1440px] mx-auto space-y-6">
      <div className="flex flex-col gap-4">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
          Library
        </h1>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(['all', 'playlists', 'albums', 'artists'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setFilterTab(tab);
                  setSelectedShelf(null);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  filterTab === tab
                    ? 'bg-on-surface text-background'
                    : 'bg-surface-container-high text-on-surface-variant hover:text-on-surface border border-outline-variant'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={libraryQuery}
                onChange={(e) => setLibraryQuery(e.target.value)}
                placeholder="Search library"
                className="pl-8 pr-3 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-primary/50 w-44 sm:w-52"
              />
            </div>

            <div className="flex items-center rounded-lg bg-surface-container-high border border-outline-variant p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-surface-container-highest text-on-surface'
                    : 'text-on-surface-variant'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-surface-container-highest text-on-surface'
                    : 'text-on-surface-variant'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>

            <motion.button
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-on-surface text-background text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create playlist</span>
            </motion.button>
          </div>
        </div>
      </div>

      {/* Artists Grid */}
      {filterTab === 'artists' ? (
        knownArtists.length === 0 ? (
          <div className="rounded-2xl bg-surface/75 border border-outline-variant p-8 text-center space-y-2">
            <Users className="w-8 h-8 text-primary mx-auto opacity-80" />
            <p className="text-sm font-semibold text-on-surface">No visited artists yet</p>
            <p className="text-xs text-on-surface-variant">
              Tap any artist name on Home or in Search to inspect their live discography and
              followers.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {knownArtists.map((artist, idx) => (
              <motion.button
                key={artist.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
                type="button"
                onClick={() => openArtistProfile(artist.id, artist.name)}
                className="text-left group space-y-2.5 p-3 rounded-2xl bg-surface-container-high/50 hover:bg-surface-container-high border border-outline-variant transition-colors cursor-pointer"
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
                    {artist.verified && <BadgeCheck className="w-3.5 h-3.5 text-primary" />}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {artist.followers > 0
                      ? `${artist.followersFormatted} followers`
                      : artist.followersFormatted}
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
          {(filterTab === 'all' || filterTab === 'playlists') && (
            <>
              <motion.button
                whileHover={{ y: -3 }}
                type="button"
                onClick={() => setSelectedShelf(selectedShelf === 'liked' ? null : 'liked')}
                className={`text-left group cursor-pointer ${
                  viewMode === 'list'
                    ? 'flex items-center gap-4 p-2.5 rounded-xl bg-surface-container-high/50 border border-outline-variant w-full'
                    : 'space-y-2'
                }`}
              >
                <div
                  className={`${
                    viewMode === 'list' ? 'w-14 h-14' : 'aspect-square w-full'
                  } rounded-xl bg-gradient-to-br from-indigo-900 via-slate-900 to-blue-800 flex items-center justify-center border border-outline-variant shadow-lg`}
                >
                  <Heart className="w-1/3 h-1/3 text-slate-200 fill-slate-200/80" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-on-surface">Liked Songs</p>
                  <p className="text-xs text-on-surface-variant">{likedTrackIds.length} songs</p>
                </div>
              </motion.button>

              <motion.button
                whileHover={{ y: -3 }}
                type="button"
                onClick={() => setSelectedShelf(selectedShelf === 'cached' ? null : 'cached')}
                className={`text-left group cursor-pointer ${
                  viewMode === 'list'
                    ? 'flex items-center gap-4 p-2.5 rounded-xl bg-surface-container-high/50 border border-outline-variant w-full'
                    : 'space-y-2'
                }`}
              >
                <div
                  className={`${
                    viewMode === 'list' ? 'w-14 h-14' : 'aspect-square w-full'
                  } rounded-xl bg-gradient-to-br from-amber-900/90 via-stone-900 to-orange-950 flex items-center justify-center border border-outline-variant shadow-lg`}
                >
                  <Clock className="w-1/3 h-1/3 text-amber-100/85" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-on-surface">Cached songs</p>
                  <p className="text-xs text-on-surface-variant">
                    {cachedList.length}
                    {isGuest ? ` / ${GUEST_OFFLINE_CACHE_LIMIT} (Guest)` : ' songs'}
                  </p>
                </div>
              </motion.button>

              <motion.button
                whileHover={{ y: -3 }}
                type="button"
                onClick={() => setSelectedShelf(selectedShelf === 'device' ? null : 'device')}
                className={`text-left group cursor-pointer ${
                  viewMode === 'list'
                    ? 'flex items-center gap-4 p-2.5 rounded-xl bg-surface-container-high/50 border border-outline-variant w-full'
                    : 'space-y-2'
                }`}
              >
                <div
                  className={`${
                    viewMode === 'list' ? 'w-14 h-14' : 'aspect-square w-full'
                  } rounded-xl bg-gradient-to-br from-teal-900 via-slate-900 to-cyan-950 flex items-center justify-center border border-outline-variant shadow-lg`}
                >
                  <FolderOpen className="w-1/3 h-1/3 text-cyan-100/85" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-on-surface">On this device</p>
                  <p className="text-xs text-on-surface-variant">
                    {cachedList.length} preloaded
                  </p>
                </div>
              </motion.button>

              <motion.button
                whileHover={{ y: -3 }}
                type="button"
                onClick={() => setSelectedShelf(selectedShelf === 'liked' ? null : 'liked')}
                className={`text-left group cursor-pointer ${
                  viewMode === 'list'
                    ? 'flex items-center gap-4 p-2.5 rounded-xl bg-surface-container-high/50 border border-outline-variant w-full'
                    : 'space-y-2'
                }`}
              >
                <div
                  className={`${
                    viewMode === 'list' ? 'w-14 h-14' : 'aspect-square w-full'
                  } rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-500 to-pink-500 flex items-center justify-center border border-outline-variant shadow-lg`}
                >
                  <ThumbsUp className="w-1/3 h-1/3 text-white fill-white" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-on-surface">Liked Music</p>
                  <p className="text-xs text-on-surface-variant">
                    Auto playlist · {firebaseUser ? firebaseUser.displayName || 'You' : 'Local'} ·{' '}
                    {likedTrackIds.length} songs
                  </p>
                </div>
              </motion.button>
            </>
          )}

          {/* User Playlists */}
          {filteredPlaylists.map((pl, idx) => (
            <motion.button
              key={pl.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.04, 0.25) }}
              whileHover={{ y: -3 }}
              type="button"
              onClick={() => setSelectedShelf(selectedShelf === pl.id ? null : pl.id)}
              className={`text-left group cursor-pointer ${
                viewMode === 'list'
                  ? 'flex items-center gap-4 p-2.5 rounded-xl bg-surface-container-high/50 border border-outline-variant w-full'
                  : 'space-y-2'
              }`}
            >
              <div
                className={`${
                  viewMode === 'list' ? 'w-14 h-14' : 'aspect-square w-full'
                } rounded-xl overflow-hidden bg-surface-container-high border border-outline-variant shadow-lg`}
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
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-on-surface truncate">{pl.title}</p>
                <p className="text-xs text-on-surface-variant truncate">
                  {pl.subtitle || `${pl.type} · ${pl.trackCount} songs`}
                </p>
              </div>
            </motion.button>
          ))}
        </div>
      )}

      {/* Expanded Shelf Tracks Drawer */}
      {selectedShelf && (
        <section className="rounded-2xl bg-surface/90 border border-outline-variant p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-on-surface">
              {selectedShelf === 'liked'
                ? 'Liked Songs'
                : selectedShelf === 'cached' || selectedShelf === 'device'
                ? 'Cached Songs with Preloaded Lyrics'
                : playlists.find((p) => p.id === selectedShelf)?.title || 'Playlist Tracks'}
            </h2>
            <button
              type="button"
              onClick={() => setSelectedShelf(null)}
              className="text-xs text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              Close
            </button>
          </div>

          {selectedShelf === 'cached' || selectedShelf === 'device' ? (
            cachedList.length === 0 ? (
              <p className="text-xs text-on-surface-variant py-4">
                No tracks cached offline yet. Tap Download on any track to preload it with live
                lyrics.
              </p>
            ) : (
              <div className="divide-y divide-outline-variant">
                {cachedList.map((bundle) => (
                  <div
                    key={bundle.track.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => playTrack(bundle.track, 0)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0">
                        <ArtworkImage
                          src={bundle.track.artworkUrl}
                          alt={bundle.track.artworkAlt}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-on-surface truncate">
                          {bundle.track.title}
                        </p>
                        <p className="text-xs text-on-surface-variant truncate">
                          {bundle.track.artist} · {bundle.lyrics.length} preloaded{' '}
                          {bundle.format.toUpperCase()} lines ({bundle.providerNickname})
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => uncacheTrackOffline(bundle.track.id)}
                      aria-label="Remove cached track"
                      className="p-1.5 text-on-surface-variant hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : (
            (() => {
              const shelfTracks =
                selectedShelf === 'liked'
                  ? tracks.filter((t) => likedTrackIds.includes(t.id))
                  : tracks.filter((t) =>
                      playlists.find((p) => p.id === selectedShelf)?.trackIds.includes(t.id)
                    );
              if (shelfTracks.length === 0) {
                return (
                  <p className="text-xs text-on-surface-variant py-4">
                    No tracks here yet. Heart tracks or add tracks from Search to populate this
                    list.
                  </p>
                );
              }
              return (
                <div className="divide-y divide-outline-variant">
                  {shelfTracks.map((track) => (
                    <div key={track.id} className="flex items-center justify-between gap-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => playTrack(track, 0)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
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
                            {track.bpm ? ` · ${track.bpm} BPM` : ''}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => cacheTrackOffline(track)}
                        title="Cache offline with preloaded lyrics"
                        className="p-1.5 text-on-surface-variant hover:text-primary cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              );
            })()
          )}
        </section>
      )}

      {/* Visited Live Artists Strip */}
      {filterTab === 'all' && knownArtists.length > 0 && (
        <section className="space-y-3 pt-2">
          <h2 className="font-display text-base font-bold text-on-surface">
            Artists You Explored
          </h2>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
            {knownArtists.map((artist) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => openArtistProfile(artist.id, artist.name)}
                className="w-36 shrink-0 text-center space-y-2 group cursor-pointer"
              >
                <div className="w-32 h-32 mx-auto rounded-full overflow-hidden border border-outline-variant">
                  <ArtworkImage
                    src={artist.avatarUrl}
                    alt={artist.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <p className="text-xs font-semibold text-on-surface truncate inline-flex items-center gap-1 justify-center">
                  {artist.name}
                  {artist.verified && <BadgeCheck className="w-3.5 h-3.5 text-primary shrink-0" />}
                </p>
                <p className="text-[11px] text-on-surface-variant truncate">
                  {artist.followers > 0
                    ? `${artist.followersFormatted} followers`
                    : artist.followersFormatted}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Create Playlist Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-surface-container-highest border border-outline-variant p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display font-bold text-lg text-on-surface">Create Playlist</h2>
            <input
              type="text"
              autoFocus
              value={newPlaylistTitle}
              onChange={(e) => setNewPlaylistTitle(e.target.value)}
              placeholder="Playlist name (e.g., Glacier Late Night)"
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
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
              >
                Create &amp; Sync
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
