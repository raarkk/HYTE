export type ViewId =
  | 'onboarding'
  | 'home'
  | 'library'
  | 'artist'
  | 'studio'
  | 'share'
  | 'settings';

export type ThemeId =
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

export type PlayerDesignId =
  | 'screenshot-split'
  | 'spinning-diamond'
  | 'compact-focus'
  | 'vinyl-turntable'
  | 'prism-glass'
  | 'kinetic-waveform'
  | 'cinema-widescreen'
  | 'minimalist-mono'
  | 'aurora-halo'
  | 'studio-teleprompter';

export type LyricsFormat = 'wbw' | 'lbl';

export type BatteryMode = 'auto' | 'always' | 'off';

export type RepeatMode = 'off' | 'all' | 'one';

export interface WordTiming {
  text: string;
  start: number;
  end: number;
}

export interface LyricLine {
  id: string;
  time: number; // in seconds
  text: string;
  words?: WordTiming[];
}

export interface LyricMatchCandidate {
  id: string;
  providerNickname: string;
  format: LyricsFormat;
  status: 'synced' | 'plain';
  lines: LyricLine[];
}

export interface Track {
  id: string;
  source: 'youtube' | 'deezer' | 'itunes';
  youtubeVideoId?: string;
  streamUrl?: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  albumId?: string;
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
}

export interface AlbumSummary {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  artworkUrl: string;
  trackCount?: number;
  releaseDate?: string;
  firstTrack?: Track;
}

export interface Playlist {
  id: string;
  title: string;
  type: 'Playlist' | 'Album' | 'Compilation';
  source?: 'hyte' | 'youtube';
  subtitle?: string;
  trackCount: number;
  artworkUrl: string;
  mosaicUrls?: string[];
  artworkAlt: string;
  trackIds: string[];
  tracksMeta?: Track[];
  ownerName?: string;
}

export interface MixCard {
  id: string;
  mixNumber: number;
  title: string;
  artistsSubtitle: string;
  artworkUrl: string;
  tracks: Track[];
  accentColor: string;
}

export interface ArtistProfile {
  id: string;
  name: string;
  verified: boolean;
  followers: number;
  followersFormatted: string;
  albumCount?: number;
  avatarUrl: string;
  heroImage: string;
  source: 'deezer' | 'itunes';
  topTracks: Track[];
  albums: AlbumSummary[];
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
  format: LyricsFormat;
  providerNickname: string;
  cachedAt: string;
}
