import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Copy,
  Disc,
  Download,
  ExternalLink,
  FolderPlus,
  Heart,
  ListMusic,
  Loader2,
  Music2,
  Pause,
  Play,
  Quote,
  Search,
  Sparkles,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { formatTime, useApp } from '../context/AppContext';
import { Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { buildEntitySlug } from '../utils/musicCache';
import { trackHasWordTimings } from '../utils/lyricsEngine';
import { matchesHorrorSearchTrigger } from '../utils/noEscapeGlitch';

type SearchTabId = 'all' | 'songs' | 'lyrics' | 'artists' | 'albums' | 'playlists';

export const DynamicMusicPagesView: React.FC = () => {
  const {
    activeView,
    setActiveView,
    isOffline,
    showToast,
    currentTrack,
    isPlaying,
    togglePlay,
    playTrack,
    seekTo,
    setShowFullscreenPlayer,
    likedTrackIds,
    toggleLikeTrack,
    offlineCache,
    offlineAudioIds,
    cacheTrackOffline,
    attachOfflineAudioFile,
    saveTrackToLocalFolder,
    playlists,
    togglePlaylistDownloaded,
    tracks,
    trendingTracks,
    playHistory,
    trackDetailsMap,
    lyricsMap,
    openArtistProfile,
    selectedVideoId,
    musicPageTrack,
    musicPageLoading,
    musicPageError,
    openMusicTrackPage,
    albumDetail,
    albumLoading,
    albumError,
    openAlbumPage,
    playlistDetail,
    playlistLoading,
    playlistError,
    openPlaylistPage,
    lastSearchQuery,
    searchResults,
    searchLyricMatches,
    searchArtists,
    searchAlbums,
    searchPlaylists,
    isSearching,
    openSearchPage,
    activateNoEscape,
    deactivateNoEscape,
    noEscapeActive,
  } = useApp();

  const [searchInput, setSearchInput] = useState(lastSearchQuery || '');
  const [searchTab, setSearchTab] = useState<SearchTabId>('all');
  const [copiedFlag, setCopiedFlag] = useState(false);

  useEffect(() => {
    setSearchInput(lastSearchQuery || '');
  }, [lastSearchQuery]);

  const relatedTracks = useMemo(() => {
    const pool = [...trendingTracks, ...playHistory, ...tracks];
    const seen = new Set<string>();
    const out: Track[] = [];
    for (const t of pool) {
      if (!t || t.id === musicPageTrack?.id || seen.has(t.id)) continue;
      seen.add(t.id);
      out.push(t);
      if (out.length >= 10) break;
    }
    return out;
  }, [trendingTracks, playHistory, tracks, musicPageTrack?.id]);

  const combinedLyrics = useMemo(() => {
    const map = new Map<string, Track>();
    for (const hit of searchLyricMatches) map.set(hit.id, hit);
    for (const tr of searchResults) {
      if (tr.lyricSnippet && !map.has(tr.id)) map.set(tr.id, tr);
    }
    return Array.from(map.values());
  }, [searchLyricMatches, searchResults]);

  const copyShareUrl = async (label: string) => {
    try {
      await navigator.clipboard?.writeText(window.location.href);
      setCopiedFlag(true);
      window.setTimeout(() => setCopiedFlag(false), 1800);
      showToast(`Copied link for ${label}`);
    } catch {
      showToast('Link ready in address bar');
    }
  };

  // ==================== /music/:videoId ====================
  if (activeView === 'music') {
    const activeSong = musicPageTrack;
    const isThisPlayingTrack = Boolean(
      activeSong && currentTrack && currentTrack.id === activeSong.id
    );
    const songDetails = activeSong ? trackDetailsMap[activeSong.id] : undefined;
    const songLyrics = activeSong ? lyricsMap[activeSong.id] || [] : [];
    const wordSynced = trackHasWordTimings(songLyrics);
    const isLiked = Boolean(activeSong && likedTrackIds.includes(activeSong.id));
    const hasOffline = Boolean(
      activeSong &&
        (offlineAudioIds.has(activeSong.id) || offlineCache[activeSong.id]?.hasOfflineAudio)
    );

    return (
      <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-12 max-w-[1360px] mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView(isOffline ? 'library' : 'home')}
            className="dpad-focus inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant hover:text-primary cursor-pointer rounded px-2 py-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to {isOffline ? 'Library' : 'Home'}</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => void copyShareUrl(activeSong?.title || selectedVideoId)}
            className="dpad-focus inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg glass-card text-xs font-medium text-on-surface hover:border-outline cursor-pointer"
          >
            {copiedFlag ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedFlag ? 'Copied URL' : 'Copy Song Link'}</span>
          </button>
        </div>

        {musicPageLoading && !activeSong ? (
          <div className="rounded-2xl glass-panel p-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 text-primary animate-spin" />
            <p className="text-xs text-on-surface-variant">
              Fetching official YouTube Data API v3 metadata for {selectedVideoId}...
            </p>
          </div>
        ) : musicPageError || !activeSong ? (
          <div className="rounded-2xl glass-panel p-8 text-center space-y-3">
            <Music2 className="w-8 h-8 text-primary mx-auto opacity-80" />
            <p className="text-sm font-semibold text-on-surface">
              {musicPageError || 'Song metadata could not be loaded'}
            </p>
            <p className="text-xs text-on-surface-variant font-mono">
              Video ID: {selectedVideoId}
            </p>
          </div>
        ) : (
          <>
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl glass-panel p-5 sm:p-8 flex flex-col lg:flex-row gap-6 lg:gap-8 items-center lg:items-start"
            >
              <div className="w-48 h-48 sm:w-56 sm:h-56 rounded-2xl overflow-hidden border border-outline-variant shadow-2xl shrink-0 bg-surface-container-high">
                <ArtworkImage
                  src={activeSong.artworkUrl}
                  alt={activeSong.artworkAlt || activeSong.title}
                  priority
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-4 text-center lg:text-left">
                <div className="space-y-1.5">
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">
                    Music Track · ID {activeSong.youtubeVideoId || selectedVideoId}
                  </p>
                  <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-on-surface break-words">
                    {activeSong.title}
                  </h1>
                  <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-2 gap-y-1 text-xs sm:text-sm text-on-surface-variant">
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => openArtistProfile(activeSong.artistId, activeSong.artist)}
                      className="dpad-focus font-semibold text-on-surface hover:text-primary cursor-pointer rounded"
                    >
                      {activeSong.artist}
                    </button>
                    {activeSong.album && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          data-tv-focusable="true"
                          onClick={() =>
                            openAlbumPage({
                              id: activeSong.albumId || buildEntitySlug(activeSong.album || '', activeSong.id),
                              slug: buildEntitySlug(activeSong.album || '', activeSong.albumId),
                              title: activeSong.album || '',
                              artist: activeSong.artist,
                              artistId: activeSong.artistId,
                              artworkUrl: activeSong.artworkUrl,
                            })
                          }
                          className="dpad-focus hover:text-primary cursor-pointer rounded truncate max-w-[240px]"
                        >
                          {activeSong.album}
                        </button>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {activeSong.durationFormatted || formatTime(activeSong.duration)}
                    </span>
                    {activeSong.genre && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{activeSong.genre}</span>
                      </>
                    )}
                    {activeSong.bpm && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{activeSong.bpm} BPM</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      if (isThisPlayingTrack) {
                        togglePlay();
                      } else {
                        playTrack(activeSong, 0);
                      }
                    }}
                    className="dpad-focus inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-primary text-on-primary text-sm font-semibold shadow-lg hover:opacity-90 cursor-pointer"
                  >
                    {isThisPlayingTrack && isPlaying ? (
                      <>
                        <Pause className="w-4 h-4 fill-current" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                        <span>{isThisPlayingTrack ? 'Resume' : 'Play Full Song'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      if (!isThisPlayingTrack) playTrack(activeSong, 0);
                      setShowFullscreenPlayer(true);
                    }}
                    className="dpad-focus inline-flex items-center gap-2 h-11 px-4 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-outline cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-primary" />
                    <span>Lyrics Stage</span>
                  </button>

                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => toggleLikeTrack(activeSong)}
                    className={`dpad-focus inline-flex items-center gap-1.5 h-11 px-4 rounded-xl glass-card text-xs font-semibold cursor-pointer ${
                      isLiked ? 'text-primary border-primary/45' : 'text-on-surface'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                    <span>{isLiked ? 'Liked' : 'Like'}</span>
                  </button>

                  {!isOffline && (
                    <>
                      <button
                        type="button"
                        data-tv-focusable="true"
                        onClick={() => void cacheTrackOffline(activeSong)}
                        className={`dpad-focus inline-flex items-center gap-1.5 h-11 px-4 rounded-xl glass-card text-xs font-semibold cursor-pointer ${
                          hasOffline ? 'text-emerald-400 border-emerald-400/40' : 'text-on-surface'
                        }`}
                      >
                        {hasOffline ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                        <span>{hasOffline ? 'Saved Offline' : 'Download Offline'}</span>
                      </button>

                      <button
                        type="button"
                        data-tv-focusable="true"
                        onClick={() => void saveTrackToLocalFolder(activeSong)}
                        className="dpad-focus inline-flex items-center gap-1.5 h-11 px-4 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-primary/45 cursor-pointer whitespace-nowrap"
                      >
                        <FolderPlus className="w-4 h-4 text-primary" />
                        <span>Save to Folder</span>
                      </button>
                    </>
                  )}

                  <label
                    title="Attach a full-length local audio file (.mp3, .m4a, .wav, .flac) if direct YouTube stream is restricted"
                    className="inline-flex items-center gap-1.5 h-11 px-4 rounded-xl glass-card text-xs font-semibold text-on-surface hover:border-primary/45 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-primary" />
                    <span>{activeSong.isLocalFile ? 'Replace Local Audio' : 'Attach Local Audio'}</span>
                    <input
                      type="file"
                      accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.aac"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void attachOfflineAudioFile(activeSong, file);
                      }}
                    />
                  </label>
                </div>

                {/* YouTube Data API v3 Stats Row */}
                <div className="pt-2 border-t border-outline-variant flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-1.5 text-xs text-on-surface-variant">
                  {(songDetails?.youtubeViewsFormatted || activeSong.viewCountFormatted) && (
                    <span>
                      Views:{' '}
                      <strong className="text-on-surface font-mono">
                        {songDetails?.youtubeViewsFormatted || activeSong.viewCountFormatted}
                      </strong>
                    </span>
                  )}
                  {(songDetails?.youtubeLikesFormatted || activeSong.youtubeLikesFormatted) && (
                    <span>
                      Likes:{' '}
                      <strong className="text-on-surface font-mono">
                        {songDetails?.youtubeLikesFormatted || activeSong.youtubeLikesFormatted}
                      </strong>
                    </span>
                  )}
                  {(songDetails?.channelTitle || activeSong.channelTitle) && (
                    <span>
                      Channel:{' '}
                      <strong className="text-on-surface">
                        {songDetails?.channelTitle || activeSong.channelTitle}
                      </strong>
                    </span>
                  )}
                  {(songDetails?.publishedAt || activeSong.publishedAt) && (
                    <span>
                      Published:{' '}
                      <strong className="text-on-surface font-mono">
                        {(songDetails?.publishedAt || activeSong.publishedAt || '').slice(0, 10)}
                      </strong>
                    </span>
                  )}
                  {activeSong.localFileName && (
                    <span className="text-emerald-400 font-mono">
                      Local File: {activeSong.localFileName}
                    </span>
                  )}
                </div>
              </div>
            </motion.section>

            {/* Lyrics & Track Description Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-7 rounded-2xl glass-panel p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-lg text-on-surface">
                      Synchronized Lyrics
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                      {songLyrics.length === 0
                        ? 'Play track to fetch lyrics or edit inside Lyrics Sync Studio.'
                        : wordSynced
                        ? `Word-level timestamps active · ${songLyrics.length} lines`
                        : `Line-level LRC timestamps · ${songLyrics.length} lines (smooth line highlight)`}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => {
                      if (!isThisPlayingTrack) playTrack(activeSong, 0);
                      setActiveView('studio');
                    }}
                    className="dpad-focus px-3 py-1.5 rounded-lg glass-card text-xs font-medium text-primary hover:border-outline cursor-pointer"
                  >
                    Open in Studio
                  </button>
                </div>

                {songLyrics.length > 0 ? (
                  <div className="max-h-[340px] overflow-y-auto pr-2 space-y-1.5">
                    {songLyrics.map((line) => (
                      <button
                        key={line.id}
                        type="button"
                        onClick={() => {
                          if (!isThisPlayingTrack) {
                            playTrack(activeSong, line.time);
                          } else {
                            seekTo(line.time);
                          }
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/5 transition-colors flex items-baseline gap-3 cursor-pointer"
                      >
                        <span className="font-mono text-[11px] text-primary/80 tabular-nums shrink-0">
                          {formatTime(line.time, true)}
                        </span>
                        <span className="text-sm text-on-surface">
                          {line.isPause ? '♪ Instrumental Interlude ♪' : line.text}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center text-xs text-on-surface-variant">
                    Tap &ldquo;Play Full Song&rdquo; or &ldquo;Open in Studio&rdquo; to load lyrics.
                  </div>
                )}
              </section>

              <section className="lg:col-span-5 rounded-2xl glass-panel p-5 space-y-3">
                <h2 className="font-display font-bold text-lg text-on-surface">Track Description</h2>
                <p className="text-xs text-on-surface-variant whitespace-pre-wrap leading-relaxed max-h-[300px] overflow-y-auto pr-1">
                  {songDetails?.description ||
                    activeSong.description ||
                    `${activeSong.title} by ${activeSong.artist}. Official audio metadata retrieved via YouTube Data API v3.`}
                </p>
              </section>
            </div>

            {relatedTracks.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-display font-bold text-lg text-on-surface">Up Next &amp; Similar</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {relatedTracks.slice(0, 6).map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => openMusicTrackPage(tr, true)}
                      className="dpad-focus flex items-center gap-3 p-2.5 rounded-xl glass-card hover:border-outline text-left cursor-pointer"
                    >
                      <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
                        <ArtworkImage src={tr.artworkUrl} alt={tr.title} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-on-surface truncate">{tr.title}</p>
                        <p className="text-xs text-on-surface-variant truncate">
                          {tr.artist} · {tr.durationFormatted}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    );
  }

  // ==================== /album/:albumSlug ====================
  if (activeView === 'album') {
    return (
      <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-12 max-w-[1360px] mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView(isOffline ? 'library' : 'home')}
            className="dpad-focus inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant hover:text-primary cursor-pointer rounded px-2 py-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          {albumDetail && (
            <button
              type="button"
              onClick={() => void copyShareUrl(albumDetail.title)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg glass-card text-xs font-medium text-on-surface cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Album Link</span>
            </button>
          )}
        </div>

        {albumLoading ? (
          <div className="rounded-2xl glass-panel p-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 text-primary animate-spin" />
            <p className="text-xs text-on-surface-variant">Loading album tracklist...</p>
          </div>
        ) : albumError || !albumDetail ? (
          <div className="rounded-2xl glass-panel p-8 text-center space-y-2">
            <Disc className="w-8 h-8 text-primary mx-auto opacity-80" />
            <p className="text-sm font-semibold text-on-surface">
              {albumError || 'Album details unavailable'}
            </p>
          </div>
        ) : (
          <>
            <section className="rounded-3xl glass-panel p-5 sm:p-8 flex flex-col sm:flex-row gap-6 sm:gap-8 items-center sm:items-end">
              <div className="w-40 h-40 sm:w-48 sm:h-48 rounded-2xl overflow-hidden border border-outline-variant shadow-2xl shrink-0">
                <ArtworkImage
                  src={albumDetail.artworkUrl}
                  alt={albumDetail.title}
                  priority
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-2.5 text-center sm:text-left">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">
                  Album · {albumDetail.tracks.length} tracks
                </p>
                <h1 className="font-display text-2xl sm:text-4xl font-bold text-on-surface">
                  {albumDetail.title}
                </h1>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs sm:text-sm text-on-surface-variant">
                  <button
                    type="button"
                    onClick={() => openArtistProfile(albumDetail.artistId, albumDetail.artist)}
                    className="font-semibold text-on-surface hover:text-primary cursor-pointer"
                  >
                    {albumDetail.artist}
                  </button>
                  {albumDetail.releaseYear && (
                    <>
                      <span>·</span>
                      <span className="font-mono">{albumDetail.releaseYear}</span>
                    </>
                  )}
                  {albumDetail.genre && (
                    <>
                      <span>·</span>
                      <span>{albumDetail.genre}</span>
                    </>
                  )}
                </div>
                {albumDetail.description && (
                  <p className="text-xs text-on-surface-variant max-w-2xl leading-relaxed">
                    {albumDetail.description}
                  </p>
                )}
                {albumDetail.tracks[0] && (
                  <div className="pt-2">
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => playTrack(albumDetail.tracks[0], 0)}
                      className="dpad-focus inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                      <span>Play Album</span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-2xl glass-panel p-4 sm:p-5 divide-y divide-outline-variant">
              {albumDetail.tracks.map((tr, idx) => (
                <div
                  key={tr.id}
                  className="py-2.5 flex items-center justify-between gap-3 hover:bg-white/5 px-2 rounded-xl transition-colors"
                >
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => openMusicTrackPage(tr, true)}
                    className="dpad-focus flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span className="w-6 text-right font-mono text-xs text-on-surface-variant tabular-nums shrink-0">
                      {idx + 1}
                    </span>
                    <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
                      <ArtworkImage src={tr.artworkUrl} alt={tr.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-on-surface truncate">{tr.title}</p>
                      <p className="text-xs text-on-surface-variant truncate">{tr.artist}</p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs text-on-surface-variant tabular-nums">
                      {tr.durationFormatted}
                    </span>
                    <button
                      type="button"
                      onClick={() => void cacheTrackOffline(tr)}
                      aria-label={`Download ${tr.title}`}
                      className="p-2 rounded-lg text-on-surface-variant hover:text-primary cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    );
  }

  // ==================== /playlist/:playlistSlug ====================
  if (activeView === 'playlist') {
    const matchedLocal = playlistDetail
      ? playlists.find((p) => p.id === playlistDetail.id)
      : undefined;

    return (
      <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-12 max-w-[1360px] mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setActiveView('library')}
            className="dpad-focus inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant hover:text-primary cursor-pointer rounded px-2 py-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Library</span>
          </button>

          {playlistDetail && (
            <button
              type="button"
              onClick={() => void copyShareUrl(playlistDetail.title)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg glass-card text-xs font-medium text-on-surface cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Playlist Link</span>
            </button>
          )}
        </div>

        {playlistLoading ? (
          <div className="rounded-2xl glass-panel p-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 text-primary animate-spin" />
            <p className="text-xs text-on-surface-variant">Loading playlist tracks...</p>
          </div>
        ) : playlistError || !playlistDetail ? (
          <div className="rounded-2xl glass-panel p-8 text-center space-y-2">
            <ListMusic className="w-8 h-8 text-primary mx-auto opacity-80" />
            <p className="text-sm font-semibold text-on-surface">
              {playlistError || 'Playlist unavailable'}
            </p>
          </div>
        ) : (
          <>
            <section className="rounded-3xl glass-panel p-5 sm:p-8 flex flex-col sm:flex-row gap-6 sm:gap-8 items-center sm:items-end">
              <div className="w-40 h-40 sm:w-48 sm:h-48 rounded-2xl overflow-hidden border border-outline-variant shadow-2xl shrink-0 bg-surface-container-high">
                {playlistDetail.mosaicUrls && playlistDetail.mosaicUrls.length >= 4 ? (
                  <div className="grid grid-cols-2 grid-rows-2 w-full h-full">
                    {playlistDetail.mosaicUrls.slice(0, 4).map((url, idx) => (
                      <ArtworkImage key={idx} src={url} alt="" priority className="w-full h-full object-cover" />
                    ))}
                  </div>
                ) : (
                  <ArtworkImage
                    src={playlistDetail.artworkUrl}
                    alt={playlistDetail.title}
                    priority
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-2.5 text-center sm:text-left">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">
                  Playlist · {playlistDetail.tracks.length} songs
                </p>
                <h1 className="font-display text-2xl sm:text-4xl font-bold text-on-surface">
                  {playlistDetail.title}
                </h1>
                <p className="text-xs sm:text-sm text-on-surface-variant">
                  {playlistDetail.ownerName}
                  {playlistDetail.description ? ` · ${playlistDetail.description}` : ''}
                </p>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-2">
                  {playlistDetail.tracks[0] && (
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => playTrack(playlistDetail.tracks[0], 0)}
                      className="dpad-focus inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                      <span>Play All</span>
                    </button>
                  )}
                  {matchedLocal && !isOffline && (
                    <button
                      type="button"
                      onClick={() => togglePlaylistDownloaded(matchedLocal.id)}
                      className={`inline-flex items-center gap-1.5 h-11 px-4 rounded-xl glass-card text-xs font-semibold cursor-pointer ${
                        matchedLocal.isDownloaded ? 'text-primary border-primary/45' : 'text-on-surface'
                      }`}
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {matchedLocal.isDownloaded ? 'Downloaded Offline' : 'Download Playlist'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-2xl glass-panel p-4 sm:p-5 divide-y divide-outline-variant">
              {playlistDetail.tracks.length === 0 ? (
                <p className="text-xs text-on-surface-variant text-center py-6">
                  No tracks in this playlist yet.
                </p>
              ) : (
                playlistDetail.tracks.map((tr, idx) => (
                  <div
                    key={tr.id}
                    className="py-2.5 flex items-center justify-between gap-3 hover:bg-white/5 px-2 rounded-xl transition-colors"
                  >
                    <button
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => openMusicTrackPage(tr, true)}
                      className="dpad-focus flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="w-6 text-right font-mono text-xs text-on-surface-variant tabular-nums shrink-0">
                        {idx + 1}
                      </span>
                      <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
                        <ArtworkImage src={tr.artworkUrl} alt={tr.title} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-on-surface truncate">{tr.title}</p>
                        <p className="text-xs text-on-surface-variant truncate">{tr.artist}</p>
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs text-on-surface-variant tabular-nums">
                        {tr.durationFormatted}
                      </span>
                      {!isOffline && (
                        <button
                          type="button"
                          onClick={() => void cacheTrackOffline(tr)}
                          aria-label={`Download ${tr.title}`}
                          className="p-2 rounded-lg text-on-surface-variant hover:text-primary cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          </>
        )}
      </div>
    );
  }

  // ==================== /search?q= ====================
  const displayedSongs = searchTab === 'lyrics' ? combinedLyrics : searchResults;

  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-12 max-w-[1360px] mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          data-tv-focusable="true"
          onClick={() => setActiveView(isOffline ? 'library' : 'home')}
          className="dpad-focus inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant hover:text-primary cursor-pointer rounded px-2 py-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>
        <span className="font-mono text-xs text-on-surface-variant">/search</span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trig = matchesHorrorSearchTrigger(searchInput.trim());
          if (trig === 'enter') {
            setSearchInput('');
            activateNoEscape();
            return;
          }
          if (trig === 'exit' && noEscapeActive) {
            setSearchInput('');
            deactivateNoEscape();
            return;
          }
          openSearchPage(searchInput);
        }}
        className="flex items-center gap-3 px-4 py-3 rounded-2xl glass-panel"
      >
        <Search className="w-4 h-4 text-primary shrink-0" />
        <input
          type="text"
          value={searchInput}
          onChange={(e) => {
            const val = e.target.value;
            const trig = matchesHorrorSearchTrigger(val);
            if (trig === 'enter') {
              setSearchInput('');
              activateNoEscape();
              return;
            }
            if (trig === 'exit' && noEscapeActive) {
              setSearchInput('');
              deactivateNoEscape();
              return;
            }
            setSearchInput(val);
          }}
          placeholder="Search songs, YouTube links/IDs, artists, albums, lyrics..."
          className="w-full bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none"
        />
        {searchInput && (
          <button
            type="button"
            onClick={() => setSearchInput('')}
            aria-label="Clear search"
            className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <button
          type="submit"
          className="px-4 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer shrink-0"
        >
          {isSearching ? 'Searching...' : 'Search'}
        </button>
      </form>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {(
          [
            ['all', 'All'],
            ['songs', `Songs (${searchResults.length})`],
            ['lyrics', `Lyrics (${combinedLyrics.length})`],
            ['artists', `Artists (${searchArtists.length})`],
            ['albums', `Albums (${searchAlbums.length})`],
            ['playlists', `Playlists (${searchPlaylists.length})`],
          ] as Array<[SearchTabId, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSearchTab(id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
              searchTab === id
                ? 'bg-on-surface text-background'
                : 'glass-card text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {isSearching && searchResults.length === 0 ? (
        <div className="rounded-2xl glass-panel p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 text-primary animate-spin" />
          <p className="text-xs text-on-surface-variant">Searching live catalog...</p>
        </div>
      ) : (
        <div className="space-y-8">
          {(searchTab === 'all' || searchTab === 'artists') && searchArtists.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display font-bold text-base text-on-surface flex items-center gap-2">
                <UserIcon className="w-4 h-4 text-primary" />
                <span>Artists</span>
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                {searchArtists.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => openArtistProfile(art.id, art.name)}
                    className="p-3 rounded-2xl glass-card hover:border-outline text-center space-y-2 cursor-pointer"
                  >
                    <div className="aspect-square rounded-full overflow-hidden border border-outline-variant mx-auto">
                      <ArtworkImage src={art.artworkUrl} alt={art.name} className="w-full h-full object-cover" />
                    </div>
                    <p className="text-xs font-semibold text-on-surface truncate inline-flex items-center gap-1">
                      <span>{art.name}</span>
                      {art.verified && <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {(searchTab === 'all' || searchTab === 'songs' || searchTab === 'lyrics') &&
            displayedSongs.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-display font-bold text-base text-on-surface flex items-center gap-2">
                  {searchTab === 'lyrics' ? (
                    <Quote className="w-4 h-4 text-primary" />
                  ) : (
                    <Music2 className="w-4 h-4 text-primary" />
                  )}
                  <span>{searchTab === 'lyrics' ? 'Lyric Matches' : 'Songs'}</span>
                </h2>
                <div className="rounded-2xl glass-panel p-2 sm:p-3 divide-y divide-outline-variant">
                  {displayedSongs.map((tr) => (
                    <div
                      key={tr.id}
                      className="flex items-center justify-between gap-3 py-2.5 px-2 rounded-xl hover:bg-white/5"
                    >
                      <button
                        type="button"
                        onClick={() => openMusicTrackPage(tr, true)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-outline-variant">
                          <ArtworkImage src={tr.artworkUrl} alt={tr.title} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-on-surface truncate">{tr.title}</p>
                          <p className="text-xs text-on-surface-variant truncate">
                            {tr.artist} · {tr.durationFormatted}
                          </p>
                          {tr.lyricSnippet && (
                            <p className="text-[11px] text-primary/90 italic truncate">
                              &ldquo;{tr.lyricSnippet}&rdquo;
                            </p>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => openMusicTrackPage(tr, false)}
                        title="Open Song Page"
                        className="p-2 rounded-lg text-on-surface-variant hover:text-primary cursor-pointer shrink-0"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

          {(searchTab === 'all' || searchTab === 'albums') && searchAlbums.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display font-bold text-base text-on-surface flex items-center gap-2">
                <Disc className="w-4 h-4 text-primary" />
                <span>Albums</span>
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                {searchAlbums.map((alb) => (
                  <button
                    key={alb.id}
                    type="button"
                    onClick={() => openAlbumPage(alb)}
                    className="p-2.5 rounded-2xl glass-card hover:border-outline text-left space-y-2 cursor-pointer"
                  >
                    <div className="aspect-square rounded-xl overflow-hidden border border-outline-variant">
                      <ArtworkImage src={alb.artworkUrl} alt={alb.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-on-surface truncate">{alb.title}</p>
                      <p className="text-[11px] text-on-surface-variant truncate">{alb.artist}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {(searchTab === 'all' || searchTab === 'playlists') && searchPlaylists.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display font-bold text-base text-on-surface flex items-center gap-2">
                <ListMusic className="w-4 h-4 text-primary" />
                <span>Playlists</span>
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                {searchPlaylists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => openPlaylistPage(pl)}
                    className="p-2.5 rounded-2xl glass-card hover:border-outline text-left space-y-2 cursor-pointer"
                  >
                    <div className="aspect-square rounded-xl overflow-hidden border border-outline-variant">
                      <ArtworkImage src={pl.artworkUrl} alt={pl.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-on-surface truncate">{pl.title}</p>
                      <p className="text-[11px] text-on-surface-variant truncate">
                        {pl.ownerName} · {pl.trackCount} tracks
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
