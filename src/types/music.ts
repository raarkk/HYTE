export type ViewId =
  | 'onboarding'
  | 'home'
  | 'library'
  | 'music'
  | 'artist'
  | 'album'
  | 'playlist'
  | 'search'
  | 'studio'
  | 'share'
  | 'account'
  | 'settings'
  | 'changelogs'
  | 'usageofweb'
  | 'privacy'
  | 'terms'
  | 'void'
  | 'echo'
  | 'confession'
  | 'notfound';

export type AudioProfileId = 'flat' | 'speech' | 'instrumental' | 'rock' | 'stadium';

export type ThemeId =
  | 'raarkk-silver'
  | 'glacier'
  | 'obsidian'
  | 'daylight'
  | 'neon-aurora'
  | 'crimson-dusk'
  | 'amber-gold'
  | 'emerald-mist'
  | 'rose-quartz'
  | 'cobalt-pulse'
  | 'monochrome';

export type AppFontId =
  | 'outfit'
  | 'plus-jakarta'
  | 'bricolage'
  | 'manrope'
  | 'syne'
  | 'cormorant'
  | 'jetbrains';

export type SpinningShapeId =
  | 'starburst'
  | 'hexagon'
  | 'octagon'
  | 'prism-diamond'
  | 'orbital-flower'
  | 'squircle';

export type SongVisualEffectId =
  | 'beat-halo'
  | 'aurora-drift'
  | 'prism-refract'
  | 'stardust-bokeh'
  | 'mono-edge';

export type LyricsFormat = 'wbw' | 'lbl';

export type BatteryMode = 'auto' | 'always' | 'off';

export type RepeatMode = 'off' | 'all' | 'one';

export type ChartCountryCode = 'PH' | 'US' | 'JP' | 'KR' | 'GB' | 'AU' | 'DE' | 'BR' | 'GLOBAL';

export interface WordTiming {
  text: string;
  start: number;
  end: number;
  romanized?: string;
}

export interface LyricLine {
  id: string;
  time: number; // in seconds
  stopTime?: number; // explicit ELRC stop timestamp in seconds
  isPause?: boolean; // instrumental / vocal stop marker
  text: string;
  translation?: string;
  romanized?: string;
  words?: WordTiming[];
}

// Compact JSON schema for accurate word-level timestamps & ordered lines
export interface CompactWordLyricsLine {
  o: number; // zero-based line order
  t: number; // start time in seconds
  e?: number; // stop time in seconds
  p?: boolean; // vocal pause / instrumental marker
  s: string; // display line text
  tr?: string; // optional translation
  // [wordText, startSec, endSec, optionalRomanized]
  w?: Array<[string, number, number] | [string, number, number, string]>;
}

export interface CompactWordLyricsDoc {
  v: 1;
  trackId?: string;
  youtubeVideoId?: string;
  hasWordTimings: boolean;
  lines: CompactWordLyricsLine[];
}

export type LibraryShelfId = null | 'liked' | 'cached' | 'device' | 'local-folder' | string;

export interface LyricMatchCandidate {
  id: string;
  providerId?: string;
  providerNickname: string;
  format: LyricsFormat;
  status: 'synced' | 'plain';
  hasWordTimings?: boolean;
  lines: LyricLine[];
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
}

export interface Track {
  id: string;
  source: 'youtube' | 'deezer' | 'itunes' | 'apple_music';
  youtubeVideoId?: string;
  streamUrl?: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  albumId?: string;
  genre?: string;
  duration: number; // in seconds
  durationFormatted: string;
  artworkUrl: string;
  artworkAlt: string;
  quality?: string;
  bpm: number | null;
  chartRank?: number;
  dominantColor: string;
  secondaryColor: string;
  releaseYear?: string;
  isSingle?: boolean;
  description?: string;
  likesCount?: number;
  dislikesCount?: number;
  lyricSnippet?: string;
  viewCount?: number;
  viewCountFormatted?: string;
  youtubeViews?: number;
  youtubeViewsFormatted?: string;
  youtubeLikes?: number;
  youtubeLikesFormatted?: string;
  channelTitle?: string;
  publishedAt?: string;
  videoTitle?: string;
  thumbnailUrl?: string;
  youtubeDurationSec?: number;
  youtubeDurationFormatted?: string;
  slug?: string;
  isLocalFile?: boolean;
  localFileName?: string;
  audioKind?: 'full' | 'preview_30s';
}

export interface AlbumSummary {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  artworkUrl: string;
  trackCount?: number;
  releaseDate?: string;
  releaseYear?: string;
  isSingle?: boolean;
  genre?: string;
  firstTrack?: Track;
  slug?: string;
}

export interface AlbumDetailPayload {
  id: string;
  slug: string;
  title: string;
  artist: string;
  artistId: string;
  artworkUrl: string;
  releaseDate?: string;
  releaseYear?: string;
  genre?: string;
  description: string;
  trackCount: number;
  tracks: Track[];
}

export interface Playlist {
  id: string;
  title: string;
  type: 'Playlist' | 'Album' | 'Compilation';
  source?: 'raarkk' | 'spotify' | 'youtube' | 'hyte';
  sourceUrl?: string;
  subtitle?: string;
  trackCount: number;
  artworkUrl: string;
  mosaicUrls?: string[];
  artworkAlt: string;
  trackIds: string[];
  tracksMeta?: Track[];
  ownerName?: string;
  isDownloaded?: boolean;
  slug?: string;
  description?: string;
}

export interface PlaylistDetailPayload {
  id: string;
  slug: string;
  title: string;
  ownerName: string;
  description: string;
  artworkUrl: string;
  mosaicUrls?: string[];
  source?: string;
  sourceUrl?: string;
  isLocalPlaylist?: boolean;
  trackCount: number;
  tracks: Track[];
}

export interface MixCard {
  id: string;
  mixNumber: number;
  title: string;
  artistsSubtitle: string;
  artworkUrl: string;
  tracks: Track[];
  accentColor: string;
  seedLabel?: string;
}

export interface ArtistSearchHit {
  id: string;
  name: string;
  artworkUrl: string;
  followers?: number;
  verified?: boolean;
}

export interface ArtistProfile {
  id: string;
  name: string;
  verified: boolean;
  followers: number;
  followersFormatted: string;
  monthlyAudience: string;
  bio: string;
  albumCount?: number;
  avatarUrl: string;
  heroImage: string;
  source: 'deezer' | 'itunes';
  topTracks: Track[];
  albums: AlbumSummary[];
  singles: AlbumSummary[];
}

export interface SearchResponsePayload {
  source: string;
  results: Track[];
  lyricMatches?: Track[];
  artists: ArtistSearchHit[];
  albums: AlbumSummary[];
  playlists: Array<{
    id: string;
    title: string;
    ownerName: string;
    artworkUrl: string;
    trackCount: number;
    firstTrack?: Track;
  }>;
}

export interface RecentSearchItem {
  id: string;
  type: 'track' | 'query' | 'artist';
  label: string;
  sublabel?: string;
  durationFormatted?: string;
  artworkUrl?: string;
  track?: Track;
  artistId?: string;
}

export interface ShareQueueItem {
  id: string;
  trackId: string;
  title: string;
  artist: string;
  durationFormatted: string;
  artworkUrl: string;
  requestedBy: string;
  votes: number;
  voterIds?: string[];
}

export interface ShareRoomState {
  id: string;
  hostId: string;
  hostName: string;
  roomName: string;
  isActive: boolean;
  currentTrackId: string;
  playbackPosition: number;
  isPlaying: boolean;
  queue: ShareQueueItem[];
  reactions: Record<'fire' | 'heart' | 'headphones' | 'sparkles', number>;
}

export interface ShareMessageItem {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;
  emoji?: string;
  createdAtLabel: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  action: string;
  trackTitle: string;
  detail: string;
}

export interface LyricProviderConfig {
  id: string;
  nickname: string;
  maintainer?: string;
  code: string;
  tag: string;
  description: string;
  enabled: boolean;
  supportsWordByWord: boolean;
  isCustom?: boolean;
}

export interface CachedTrackBundle {
  track: Track;
  lyrics: LyricLine[];
  compactLyrics?: CompactWordLyricsDoc;
  hasWordTimings?: boolean;
  format: LyricsFormat;
  providerNickname: string;
  cachedAt: string;
  hasOfflineAudio?: boolean;
  audioSizeBytes?: number;
  audioMimeType?: string;
  isLocalUserFile?: boolean;
  audioKind?: 'full' | 'preview_30s';
}

export interface DownloadProgressItem {
  trackId: string;
  title: string;
  artist: string;
  artworkUrl: string;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  status: 'downloading' | 'saving' | 'done' | 'error';
  audioKind?: 'full' | 'preview_30s';
  error?: string;
}

export type LocalFolderMode = 'fs_access' | 'fallback';

export type LocalFolderPermissionState =
  | 'unconfigured'
  | 'ready'
  | 'needs_permission'
  | 'fallback_ready';

export interface LocalFolderConfig {
  folderName: string;
  mode: LocalFolderMode;
  permissionState: LocalFolderPermissionState;
  includeMetadataJson: boolean;
  lastScannedAt?: string;
  fsSupported: boolean;
}

export interface LocalTrackMetadataJson {
  v: 1;
  id: string;
  title: string;
  artist: string;
  album: string;
  youtubeVideoId?: string;
  source?: Track['source'];
  duration?: number;
  durationFormatted?: string;
  artworkUrl?: string;
  audioKind: 'full' | 'preview_30s';
  audioFileName: string;
  lrcFileName?: string;
  subfolder?: string;
  playlistTags: string[];
  compactLyrics?: CompactWordLyricsDoc;
  savedAt: string;
}

export interface LocalFolderTrack {
  id: string;
  stem: string;
  subfolder: string; // '' for root folder
  audioFileName: string;
  audioMimeType: string;
  sizeBytes: number;
  hasLrcFile: boolean;
  lrcFileName?: string;
  hasJsonFile: boolean;
  jsonFileName?: string;
  audioKind: 'full' | 'preview_30s';
  playlistTags: string[];
  track: Track;
  lyrics: LyricLine[];
  compactLyrics?: CompactWordLyricsDoc;
  hasWordTimings?: boolean;
  updatedAtMs: number;
  storageSource: 'fs_access' | 'fallback';
}

export interface NearbyDeviceInfo {
  deviceId: string;
  name: string;
  deviceType: 'tv' | 'pc' | 'phone';
  isPlaying: boolean;
  currentTrackTitle?: string;
  lastSeenMs: number;
  sameWifi?: boolean;
}

export interface RaarkkUser {
  uid: string;
  username: string;
  displayName: string;
  email?: string;
  photoURL?: string;
  passkeyCount?: number;
  provider: 'username' | 'passkey' | 'ho';
}

export interface ConnectedDeviceInfo {
  deviceId: string;
  name: string;
  deviceType: 'tv' | 'pc' | 'phone';
  method: 'session' | 'ho' | 'passkey';
  connectedAt: string;
  lastSeenAt: string;
  isCurrent?: boolean;
}

export interface NearbyNoticeState {
  id: string;
  type: 'connect_request' | 'phone_connected' | 'played' | 'remote_action';
  headline: string;
  subline?: string;
  code?: string;
  artworkUrl?: string;
}

export type NearbyRemoteCommandType =
  | 'playTrack'
  | 'togglePlay'
  | 'setPlaying'
  | 'seek'
  | 'nextTrack'
  | 'prevTrack'
  | 'setShuffle'
  | 'setRepeat'
  | 'volume'
  | 'setMuted'
  | 'setAudioProfile'
  | 'setLyricsFormat'
  | 'setLyricOffset'
  | 'adjustLyricOffset'
  | 'setShowTranslatedLyrics'
  | 'setShowRomanizedLyrics'
  | 'cycleLyricProvider'
  | 'refetchLyrics'
  | 'toggleTrackProvider'
  | 'resetTrackProviderOverrides'
  | 'reorderQueuePlayNext'
  | 'toggleLike'
  | 'setAutoSongEffects'
  | 'setAdaptiveAlbumColor'
  | 'setPlaybackRate';

export interface NearbyRemoteCommandPayload {
  id?: string;
  type: NearbyRemoteCommandType;
  track?: Track;
  time?: number;
  volume?: number;
  muted?: boolean;
  playing?: boolean;
  shuffle?: boolean;
  repeat?: RepeatMode;
  audioProfile?: AudioProfileId;
  lyricsFormat?: LyricsFormat;
  lyricOffset?: number;
  playbackRate?: number;
  delta?: number;
  enabled?: boolean;
  dir?: 1 | -1;
  providerId?: string;
  trackId?: string;
  createdAtMs?: number;
}

export interface NearbyRemoteStateSnapshot {
  currentTrack?: Track | null;
  isPlaying: boolean;
  currentTime: number;
  playbackDuration: number;
  playbackRate?: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  audioProfile: AudioProfileId;
  lyricsFormat: LyricsFormat;
  lyricOffset: number;
  showTranslatedLyrics: boolean;
  showRomanizedLyrics: boolean;
  activeProviderId: string;
  lyricMatchIndex: number;
  lyricMatchTotal: number;
  autoSongEffects: boolean;
  adaptiveAlbumColor: boolean;
  likedTrackIds: string[];
  queueTracks: Track[];
  updatedAtMs: number;
}

