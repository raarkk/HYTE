import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEFAULT_PROVIDERS } from '../data/constants';
import {
  ActivityLogEntry,
  AlbumDetailPayload,
  AlbumSummary,
  AppFontId,
  ArtistProfile,
  ArtistSearchHit,
  AudioProfileId,
  BatteryMode,
  CachedTrackBundle,
  ChartCountryCode,
  ConnectedDeviceInfo,
  DownloadProgressItem,
  LibraryShelfId,
  LocalFolderConfig,
  LocalFolderTrack,
  LyricLine,
  LyricMatchCandidate,
  LyricProviderConfig,
  LyricsFormat,
  MixCard,
  NearbyDeviceInfo,
  NearbyNoticeState,
  NearbyRemoteCommandPayload,
  NearbyRemoteStateSnapshot,
  Playlist,
  PlaylistDetailPayload,
  RaarkkUser,
  RecentSearchItem,
  RepeatMode,
  SearchResponsePayload,
  ShareMessageItem,
  ShareQueueItem,
  ShareRoomState,
  ThemeId,
  Track,
  ViewId,
} from '../types/music';
import { audioEngine } from '../utils/audioEngine';
import { detectRealBpmFromStream } from '../utils/bpmDetector';
import { extractAlbumPalette } from '../utils/colorExtract';
import {
  exportActivityLogsCsv,
  exportActivityLogsPdf,
  exportCompactLyricsJsonBlob,
  exportLrcFileBlob,
} from '../utils/exporters';
import {
  albumDetailCache,
  artistProfileCache,
  buildEntitySlug,
  dedupedFetchJson,
  extractEmbeddedIdFromSlug,
  lyricsFetchCache,
  playlistDetailCache,
  searchQueryCache,
  slugMatches,
  toSlug,
  trackMetaCache,
} from '../utils/musicCache';
import {
  authFetch,
  CloudUserProfilePayload,
  fetchCloudProfileServer,
  fetchConnectedDevicesServer,
  getClientDeviceMeta,
  getRaarkkSessionToken,
  registerPasskeyCredential,
  removeConnectedDeviceServer,
  sanitizeTrackForCloud,
  setRaarkkSessionToken,
  signInWithPasskeyServer,
  signInWithUsernameServer,
  signOutServer,
  signUpWithUsernameServer,
} from '../utils/googleAuth';
import { parseLrcTextContent } from '../utils/lrcParser';
import {
  alignRomanizedLineToWords,
  enrichWordsWithLocalRomanization,
  hasNonLatinScript,
} from '../utils/romanizer';
import { buildPersonalizedMixes } from '../utils/mixGenerator';
import {
  deleteOfflineAudioBlob,
  downloadAudioWithMetadata,
  formatBytes,
  getOfflineAudioBlob,
  isValidAudioMime,
  listOfflineAudioTrackIds,
  probeAudioBlobDurationSec,
  saveOfflineAudioBlob,
} from '../utils/offlineAudioDb';
import {
  cacheTrackWithLyrics,
  GUEST_OFFLINE_CACHE_LIMIT,
  loadOfflineCache,
  removeTrackFromCache,
} from '../utils/offlineCache';
import {
  activateFallbackMusicFolder,
  clearStoredLocalFolderConfig,
  createSubfolderInDirectory,
  deleteLocalTrackFromStorage,
  FsDirectoryHandle,
  getInitialLocalFolderState,
  importPickedFilesToLocalStorage,
  normalizeSubfolderPath,
  pickParentAndCreateNamedMusicFolder,
  requestDirectoryPermission,
  resolveLocalFolderAudioBlob,
  saveTrackFilesToLocalStorage,
  scanLocalMusicFolder,
  supportsFileSystemAccess,
  updateLocalFolderPreferences,
  updateLocalFolderTrackOrganization,
  upgradeLocalTrackAudioFile,
} from '../utils/localMusicFolder';
import { getAppFontStacks, getSongFontProfile } from '../utils/songFonts';
import { installTvDpadNavigation } from '../utils/tvDpadNav';
import { triggerStaticCrackleBurst, unlockStaticAudioContext } from '../utils/noEscapeGlitch';

const LOCAL_STORAGE_KEY = 'raarkk_music_live_v2';
const NO_ESCAPE_STORAGE_KEY = 'raarkk_no_escape_v1';
const OFFLINE_ALLOWED_VIEWS = new Set<ViewId>([
  'library',
  'account',
  'settings',
  'usageofweb',
  'privacy',
  'terms',
  'changelogs',
  'void',
  'echo',
  'confession',
  'notfound',
]);

export interface TrackDetailsEntry {
  likesCount: number;
  dislikesCount: number;
  description: string;
  youtubeVideoId?: string;
  videoTitle?: string;
  thumbnailUrl?: string;
  youtubeViews?: number;
  youtubeViewsFormatted?: string;
  youtubeLikes?: number;
  youtubeLikesFormatted?: string;
  youtubeDurationSec?: number;
  youtubeDurationFormatted?: string;
  channelTitle?: string;
  publishedAt?: string;
  ytApiStatus?: 'ok' | 'quota_exceeded' | 'missing_key' | 'not_found' | 'no_video_id' | 'error';
  ytErrorMessage?: string;
  fetchedAt?: string;
}

export interface AlbumVignetteState {
  primary: string;
  secondary: string;
  label?: string;
}

export const formatTime = (sec: number, showDecimal = false): string => {
  const clamped = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(clamped / 60);
  const s = Math.floor(clamped % 60);
  if (showDecimal) {
    const ms = Math.floor((clamped % 1) * 100);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
};

function detectInitialPhoneDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Tizen|Web0S|SmartTV|Android TV|GoogleTV|BRAVIA|AppleTV|CrKey|Roku|AFT|FireTV/i.test(ua)) {
    return false;
  }
  const mobileUa = /Android.*Mobile|iPhone|iPod|Windows Phone|BlackBerry/i.test(ua);
  const narrowTouch = window.innerWidth <= 767 && window.matchMedia?.('(pointer: coarse)')?.matches;
  return Boolean(mobileUa || narrowTouch || window.innerWidth < 640);
}

interface ParsedDynamicRoute {
  view: ViewId;
  param?: string;
  searchQuery?: string;
  isDynamicMusicRoute: boolean;
}

function parseDynamicRoute(pathname: string, searchStr = ''): ParsedDynamicRoute {
  const raw = (pathname || '/').replace(/\/+$/, '') || '/';
  const lower = raw.toLowerCase();
  if (lower === '/noescape') return { view: 'home', isDynamicMusicRoute: false };
  if (lower === '/escape') return { view: 'home', isDynamicMusicRoute: false };
  if (lower === '/void') return { view: 'void', isDynamicMusicRoute: false };
  if (lower === '/echo') return { view: 'echo', isDynamicMusicRoute: false };
  if (lower === '/confession') return { view: 'confession', isDynamicMusicRoute: false };
  if (lower === '/404') return { view: 'notfound', isDynamicMusicRoute: false };
  if (lower === '/privacypage') return { view: 'privacy', isDynamicMusicRoute: false };
  if (lower === '/termspage') return { view: 'terms', isDynamicMusicRoute: false };
  if (lower === '/changelogs') return { view: 'changelogs', isDynamicMusicRoute: false };
  if (lower === '/usageofweb') return { view: 'usageofweb', isDynamicMusicRoute: false };
  if (lower === '/account') return { view: 'account', isDynamicMusicRoute: false };
  if (lower === '/library') return { view: 'library', isDynamicMusicRoute: true };
  if (lower === '/search') {
    const q = new URLSearchParams(searchStr || '').get('q') || '';
    return { view: 'search', searchQuery: q, isDynamicMusicRoute: true };
  }
  if (lower.startsWith('/music/') && raw.length > 7) {
    return { view: 'music', param: decodeURIComponent(raw.slice(7)), isDynamicMusicRoute: true };
  }
  if (lower.startsWith('/artist/') && raw.length > 8) {
    return { view: 'artist', param: decodeURIComponent(raw.slice(8)), isDynamicMusicRoute: true };
  }
  if (lower.startsWith('/album/') && raw.length > 7) {
    return { view: 'album', param: decodeURIComponent(raw.slice(7)), isDynamicMusicRoute: true };
  }
  if (lower.startsWith('/playlist/') && raw.length > 10) {
    return { view: 'playlist', param: decodeURIComponent(raw.slice(10)), isDynamicMusicRoute: true };
  }
  if (lower === '' || lower === '/') {
    return { view: 'home', isDynamicMusicRoute: false };
  }
  return { view: 'notfound', isDynamicMusicRoute: false };
}

function resolvedViewForPath(pathname: string, hasCompletedSetup: boolean, fallbackView: ViewId): ViewId {
  const path = (pathname || '/').toLowerCase();
  if (path === '/noescape') return hasCompletedSetup ? fallbackView : 'home';
  if (path === '/escape') return hasCompletedSetup ? fallbackView : 'onboarding';
  const parsed = parseDynamicRoute(pathname, typeof window !== 'undefined' ? window.location.search : '');
  if (path === '' || path === '/') {
    return hasCompletedSetup ? fallbackView : 'onboarding';
  }
  return parsed.view;
}

function resolveViewValidPath(pathname: string): boolean {
  const parsed = parseDynamicRoute(pathname);
  return parsed.view !== 'notfound' || (pathname || '').toLowerCase() === '/404';
}

function resolveViewFromPath(pathname: string, hasCompletedSetup: boolean, fallbackView: ViewId): ViewId {
  return resolvedViewForPath(pathname, hasCompletedSetup, fallbackView);
}

function safeDocId(raw: string, fallback = 'item'): string {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : fallback;
}

interface AppContextValue {
  // Auth, Passkey, Connected Devices & HO Pairing
  authReady: boolean;
  authUser: RaarkkUser | null;
  hoProfile: { displayName: string; username?: string; handle: string } | null;
  userDisplayName: string;
  userHandle: string;
  profileAvatarUrl: string | null;
  setProfileAvatarUrl: (dataUrl: string | null) => Promise<void>;
  showAvatarModal: boolean;
  setShowAvatarModal: (show: boolean) => void;
  isGuest: boolean;
  hasCompletedSetup: boolean;
  devicePairingCode: string;
  hoSignInCode: string;
  refreshHoSignInCode: () => Promise<void>;
  authorizeHoCode: (code: string, customDeviceName?: string) => Promise<{ ok: boolean; message: string }>;
  connectedDevices: ConnectedDeviceInfo[];
  connectedDevicesLoading: boolean;
  refreshConnectedDevices: () => Promise<void>;
  removeConnectedDevice: (deviceId: string) => Promise<{ ok: boolean; error?: string }>;
  signInWithUsername: (username: string, password: string) => Promise<{ ok: boolean; message?: string }>;
  signUpWithUsername: (
    username: string,
    password: string,
    displayName?: string
  ) => Promise<{ ok: boolean; message?: string }>;
  signInWithPasskey: (username?: string) => Promise<{ ok: boolean; message?: string }>;
  registerDevicePasskey: (label?: string) => Promise<{ ok: boolean; message?: string }>;
  continueAsGuest: () => void;
  signOutAccount: () => Promise<void>;
  regeneratePairingCode: () => void;

  // Offline Connection & Navigation
  isOffline: boolean;
  libraryShelf: LibraryShelfId;
  setLibraryShelf: (shelf: LibraryShelfId) => void;
  activeView: ViewId;
  setActiveView: (view: ViewId) => void;
  openLegalPage: (page: 'privacy' | 'terms') => void;
  selectedArtistId: string;
  artistProfile: ArtistProfile | null;
  artistLoading: boolean;
  artistError: string | null;
  openArtistProfile: (artistId: string, artistName?: string) => void;
  selectedVideoId: string;
  musicPageTrack: Track | null;
  musicPageLoading: boolean;
  musicPageError: string | null;
  openMusicTrackPage: (trackOrVideoId: Track | string, playNow?: boolean) => void;
  selectedAlbumSlug: string;
  albumDetail: AlbumDetailPayload | null;
  albumLoading: boolean;
  albumError: string | null;
  openAlbumPage: (albumOrSlug: AlbumSummary | string, autoPlayFirst?: boolean) => void;
  selectedPlaylistSlug: string;
  playlistDetail: PlaylistDetailPayload | null;
  playlistLoading: boolean;
  playlistError: string | null;
  openPlaylistPage: (
    playlistOrSlug:
      | Playlist
      | { id: string; title?: string; slug?: string; sourceUrl?: string }
      | string
  ) => void;
  openSearchPage: (query: string) => void;
  showFullscreenPlayer: boolean;
  setShowFullscreenPlayer: (show: boolean) => void;
  showSearchModal: boolean;
  setShowSearchModal: (show: boolean) => void;
  showQueueDrawer: boolean;
  setShowQueueDrawer: (show: boolean) => void;
  showNearbyModal: boolean;
  setShowNearbyModal: (show: boolean) => void;
  showRemoteHud: boolean;
  setShowRemoteHud: (show: boolean) => void;

  // Live Regional Discovery & Apple Music Charts
  country: ChartCountryCode;
  setCountry: (c: ChartCountryCode) => void;
  discoverLoading: boolean;
  discoverError: string | null;
  refreshDiscover: () => Promise<void>;
  randomizeMixes: () => void;
  tracks: Track[];
  trendingTracks: Track[];
  topAlbums: AlbumSummary[];
  mixes: MixCard[];
  playHistory: Track[];
  knownArtists: ArtistProfile[];
  playlists: Playlist[];
  createPlaylist: (title: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  importPlaylistFromUrl: (
    url: string,
    downloadNow?: boolean
  ) => Promise<{ ok: boolean; playlist?: Playlist; message?: string }>;
  togglePlaylistDownloaded: (playlistId: string) => void;

  // Live Playback & Precision Worker Clock + Track Details / Reactions
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  workerTime: number;
  playbackDuration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  setPlaybackRate: (rate: number) => void;
  likedTrackIds: string[];
  dislikedTrackIds: string[];
  trackDetailsMap: Record<string, TrackDetailsEntry>;
  fetchTrackDetails: (track: Track, forceRefresh?: boolean) => Promise<TrackDetailsEntry | null>;
  toggleTrackReaction: (track: Track, action: 'like' | 'dislike') => Promise<void>;
  followedArtistIds: string[];
  queue: Track[];
  playTrack: (trackOrId: Track | string, startTime?: number) => void;
  playMix: (mix: MixCard) => void;
  togglePlay: () => void;
  seekTo: (time: number) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleLikeTrack: (track: Track | string) => void;
  toggleFollowArtist: (artistId: string, artistName?: string) => void;
  reorderQueuePlayNext: (trackId: string) => void;

  // Phone-Only Nearby Device Mirroring (TV & PC Remote Playback + Notices)
  isPhoneDevice: boolean;
  thisDeviceCode: string;
  generateNearbyCastCode: () => Promise<void>;
  clearNearbyCastCode: () => Promise<void>;
  nearbyDevices: NearbyDeviceInfo[];
  connectedNearbyDevice: NearbyDeviceInfo | null;
  hasConnectedRemotePhone: boolean;
  nearbyScanning: boolean;
  nearbyNotice: NearbyNoticeState | null;
  dismissNearbyNotice: () => void;
  refreshNearbyDevices: () => Promise<void>;
  requestNearbyConnect: (deviceId: string) => Promise<void>;
  pairNearbyDevice: (deviceId: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  disconnectNearbyDevice: () => void;
  sendNearbyCommand: (payload: NearbyRemoteCommandPayload) => Promise<boolean>;
  albumVignette: AlbumVignetteState | null;
  previewAlbumVignette: (artworkUrl?: string, label?: string) => void;
  clearAlbumVignette: () => void;
  noEscapeIntroPending: boolean;
  setNoEscapeIntroPending: (pending: boolean) => void;
  noEscapeExitPending: boolean;
  finishNoEscapeExit: () => void;

  // Live Search (Songs, Lyrics, Artists, Albums, Playlists) & Recent Searches
  lastSearchQuery: string;
  searchResults: Track[];
  searchLyricMatches: Track[];
  searchArtists: ArtistSearchHit[];
  searchAlbums: AlbumSummary[];
  searchPlaylists: SearchResponsePayload['playlists'];
  searchSource: string;
  isSearching: boolean;
  searchYouTubeMusic: (query: string) => Promise<void>;
  clearActiveSearch: () => void;
  recentSearches: RecentSearchItem[];
  addRecentSearch: (item: RecentSearchItem) => void;
  removeRecentSearch: (id: string) => void;
  clearRecentSearches: () => void;

  // Live Lyrics (LBL Default + WBW Toggle + Translation + Sync Studio)
  lyricsMap: Record<string, LyricLine[]>;
  currentLyrics: LyricLine[];
  lyricsStatus: 'idle' | 'loading' | 'synced' | 'plain' | 'empty';
  lyricMatches: LyricMatchCandidate[];
  lyricsFormat: LyricsFormat;
  setLyricsFormat: (fmt: LyricsFormat) => void;
  showTranslatedLyrics: boolean;
  setShowTranslatedLyrics: (val: boolean) => void;
  showRomanizedLyrics: boolean;
  setShowRomanizedLyrics: (val: boolean) => void;
  translateLyricsForTrack: (trackId: string, explicitLines?: LyricLine[]) => Promise<void>;
  lyricOffset: number;
  adjustLyricOffset: (delta: number) => void;
  providers: LyricProviderConfig[];
  trackProviderOverrides: Record<string, Record<string, boolean>>;
  getTrackProviders: (trackId?: string) => LyricProviderConfig[];
  hasTrackProviderOverrides: (trackId?: string) => boolean;
  toggleProviderForTrack: (trackId: string, providerId: string) => void;
  resetTrackProviderOverrides: (trackId: string) => void;
  activeProviderId: string;
  setActiveProviderId: (id: string) => void;
  lyricMatchIndex: number;
  lyricMatchTotal: number;
  cycleLyricProvider: (dir: 1 | -1) => void;
  refetchLyrics: (trackId?: string, explicitProviderId?: string) => Promise<void>;
  updateLyricLine: (trackId: string, lineId: string, updates: Partial<LyricLine>) => void;
  addLyricLine: (trackId: string, text: string, time: number) => LyricLine;
  importLrcContent: (trackId: string, rawText: string, sourceLabel?: string) => { ok: boolean; count: number };
  autoSyncLyrics: (trackId: string) => void;
  saveCustomLyricsToCloud: (trackId: string) => Promise<void>;
  toggleProviderEnabled: (id: string) => void;
  moveProvider: (fromIndex: number, toIndex: number) => void;
  addCustomProvider: (nickname: string, supportsWordByWord: boolean) => void;

  // Offline Cache, Real Audio Downloads & Exports
  offlineCache: Record<string, CachedTrackBundle>;
  offlineAudioIds: Set<string>;
  activeDownloads: Record<string, DownloadProgressItem>;
  cacheTrackOffline: (trackOrId: Track | string) => Promise<void>;
  attachOfflineAudioFile: (trackOrId: Track | string, file: File) => Promise<{ ok: boolean; message: string }>;
  uncacheTrackOffline: (trackId: string) => void;
  exportTrackLrc: (trackId: string, includeBundleHeader?: boolean) => void;
  exportTrackCompactJson: (trackId: string) => void;
  activityLogs: ActivityLogEntry[];
  exportActivityCsv: () => void;
  exportActivityPdf: () => void;

  // Device-Owned Local Music Folder Storage
  localFolderConfig: LocalFolderConfig;
  localFolderTracks: LocalFolderTrack[];
  localFolderSubfolders: string[];
  localFolderPlaylistTags: string[];
  localFolderScanning: boolean;
  localFolderError: string | null;
  createOrPickLocalMusicFolder: (
    folderName: string
  ) => Promise<{ ok: boolean; cancelled?: boolean; message?: string }>;
  enableFallbackLocalMusicFolder: (folderName?: string) => Promise<void>;
  reconnectLocalMusicFolder: () => Promise<boolean>;
  rescanLocalMusicFolder: () => Promise<void>;
  disconnectLocalMusicFolder: () => Promise<void>;
  setLocalFolderIncludeJson: (include: boolean) => Promise<void>;
  createLocalMusicSubfolder: (
    name: string
  ) => Promise<{ ok: boolean; subfolder?: string; message?: string }>;
  saveTrackToLocalFolder: (
    trackOrId: Track | string,
    options?: { subfolder?: string; playlistTags?: string[] }
  ) => Promise<{ ok: boolean; audioKind?: 'full' | 'preview_30s'; message?: string }>;
  updateLocalMusicTrackOrg: (
    localTrackId: string,
    updates: { newSubfolder: string; newPlaylistTags: string[]; newStem?: string }
  ) => Promise<{ ok: boolean; message?: string }>;
  upgradeLocalMusicTrackAudio: (
    localTrackId: string,
    file: File
  ) => Promise<{ ok: boolean; message?: string }>;
  deleteLocalMusicTrack: (localTrackId: string) => Promise<void>;
  importFilesToLocalMusicFolder: (
    files: FileList | File[],
    targetSubfolder?: string
  ) => Promise<number>;
  playLocalFolderQueue: (items: LocalFolderTrack[], startTrackId?: string) => void;

  // Raarkk Share Rooms (Server-backed live sync)
  activeRoom: ShareRoomState | null;
  availableRooms: ShareRoomState[];
  roomMessages: ShareMessageItem[];
  createShareRoom: (roomName: string) => Promise<void>;
  joinShareRoom: (roomId: string) => void;
  leaveShareRoom: () => void;
  toggleRoomPlayPause: () => Promise<void>;
  roomSelectTrack: (trackId: string) => Promise<void>;
  upvoteRoomQueueItem: (itemId: string) => Promise<void>;
  addSongToRoomQueue: (trackOrQuery: Track | string) => Promise<void>;
  triggerRoomReaction: (type: 'fire' | 'heart' | 'headphones' | 'sparkles') => Promise<void>;
  sendRoomMessage: (text: string) => Promise<void>;

  // Personalization, Studio Audio EQ, Fonts, Auto Song Effects, Performance Mode, Battery, Cloud Backup
  audioProfile: AudioProfileId;
  setAudioProfile: (profile: AudioProfileId) => void;
  themeId: ThemeId;
  setThemeId: (theme: ThemeId) => void;
  appFontId: AppFontId;
  setAppFontId: (font: AppFontId) => void;
  autoSongEffects: boolean;
  setAutoSongEffects: (val: boolean) => void;
  darkMode: boolean;
  setDarkMode: (dark: boolean) => void;
  adaptiveAlbumColor: boolean;
  setAdaptiveAlbumColor: (val: boolean) => void;
  performanceMode: boolean;
  setPerformanceMode: (val: boolean) => void;
  autoplaySimilar: boolean;
  setAutoplaySimilar: (val: boolean) => void;
  batteryMode: BatteryMode;
  setBatteryMode: (mode: BatteryMode) => void;
  osBatterySaverActive: boolean;
  batterySaverActive: boolean;
  lastBackupLabel: string;
  triggerCloudBackup: () => Promise<void>;
  restoreCloudBackup: () => Promise<void>;
  resetPreferences: () => void;

  // Toast
  toastMessage: string | null;
  showToast: (msg: string) => void;

  // Hidden /noescape Monochrome CRT Glitch Takeover
  noEscapeActive: boolean;
  noEscapeStaticBurst: boolean;
  noEscapeGlitchTick: number;
  triggerNoEscapeStaticBurst: (intensity?: 'micro' | 'burst') => void;
  activateNoEscape: () => void;
  deactivateNoEscape: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const saved = useMemo(() => {
    try {
      const raw =
        localStorage.getItem(LOCAL_STORAGE_KEY) ||
        localStorage.getItem('raarkk_music_live_v1') ||
        localStorage.getItem('hyte_music_live_v3');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  // Auth & Setup
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<RaarkkUser | null>(saved?.authUser || null);
  const [profileAvatarUrl, setProfileAvatarUrlState] = useState<string | null>(
    saved?.profileAvatarUrl || saved?.authUser?.photoURL || null
  );
  const [showAvatarModal, setShowAvatarModal] = useState<boolean>(false);
  const [hoProfile, setHoProfile] = useState<{
    displayName: string;
    username?: string;
    handle: string;
  } | null>(saved?.hoProfile || null);
  const [isGuest, setIsGuest] = useState<boolean>(saved?.isGuest ?? true);
  const initialPathLower =
    typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : '/';
  const initialNoEscapeUrl = initialPathLower === '/noescape';
  const initialEscapeUrl = initialPathLower === '/escape';
  const initialDynamicRoute = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parseDynamicRoute(window.location.pathname, window.location.search)
        : { view: 'home' as ViewId, isDynamicMusicRoute: false },
    []
  );
  const [hasCompletedSetup, setHasCompletedSetup] = useState<boolean>(
    (saved?.hasCompletedSetup ?? false) ||
      initialNoEscapeUrl ||
      initialEscapeUrl ||
      initialDynamicRoute.isDynamicMusicRoute
  );
  const [noEscapeActive, setNoEscapeActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (initialPathLower === '/noescape') {
      try {
        localStorage.setItem(NO_ESCAPE_STORAGE_KEY, '1');
      } catch {
        // ignore
      }
      return true;
    }
    try {
      return localStorage.getItem(NO_ESCAPE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [noEscapeIntroPending, setNoEscapeIntroPending] = useState<boolean>(initialNoEscapeUrl);
  const [noEscapeExitPending, setNoEscapeExitPending] = useState<boolean>(initialEscapeUrl);
  const [noEscapeStaticBurst, setNoEscapeStaticBurst] = useState<boolean>(false);
  const [noEscapeGlitchTick, setNoEscapeGlitchTick] = useState<number>(0);
  const noEscapeBurstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keySequenceBufferRef = useRef<string>('');
  const escapePressTimesRef = useRef<number[]>([]);
  const enterPressTimesRef = useRef<number[]>([]);
  const [devicePairingCode, setDevicePairingCode] = useState<string>(
    saved?.devicePairingCode || `RAARKK-${Math.floor(100 + Math.random() * 899)}`
  );

  // Offline Detection & Lifted Library Shelf
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [libraryShelf, setLibraryShelf] = useState<LibraryShelfId>(null);

  // Navigation & Overlays (supports /privacypage, /termspage, /changelogs, /void, /echo, /confession, /404, /noescape, /escape)
  const [activeView, setActiveViewState] = useState<ViewId>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase();
      if (path === '/noescape') {
        try {
          localStorage.setItem(NO_ESCAPE_STORAGE_KEY, '1');
        } catch {
          // ignore
        }
        return resolvedViewForPath(path, saved?.hasCompletedSetup ?? false, saved?.activeView || 'home');
      }
      if (path === '/escape') {
        return saved?.hasCompletedSetup ? saved?.activeView || 'home' : 'home';
      }
      if (path && path !== '/' && !resolveViewValidPath(path)) {
        return 'notfound';
      }

      const resolved = resolveViewFromPath(
        path,
        saved?.hasCompletedSetup ?? false,
        saved?.activeView || 'home'
      );
      if (typeof navigator !== 'undefined' && !navigator.onLine && !OFFLINE_ALLOWED_VIEWS.has(resolved)) {
        return 'library';
      }
      return resolved;
    }
    return saved?.hasCompletedSetup ? saved?.activeView || 'home' : 'onboarding';
  });

  const [showFullscreenPlayer, setShowFullscreenPlayer] = useState<boolean>(false);
  const [showSearchModal, setShowSearchModal] = useState<boolean>(false);
  const [showQueueDrawer, setShowQueueDrawer] = useState<boolean>(false);
  const [showNearbyModal, setShowNearbyModal] = useState<boolean>(false);
  const [showRemoteHud, setShowRemoteHud] = useState<boolean>(false);

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3000);
  }, []);

  const setActiveView = useCallback(
    (view: ViewId) => {
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      if ((!online || isOffline) && !OFFLINE_ALLOWED_VIEWS.has(view)) {
        setActiveViewState('library');
        setLibraryShelf('cached');
        showToast('Offline PWA mode — limited to Settings, Cached, Downloaded & Saved Playlists');
        return;
      }
      setActiveViewState(view);
      if (typeof window !== 'undefined') {
        const targetPath =
          view === 'privacy'
            ? '/privacypage'
            : view === 'terms'
            ? '/termspage'
            : view === 'changelogs'
            ? '/changelogs'
            : view === 'usageofweb'
            ? '/usageofweb'
            : view === 'account'
            ? '/account'
            : view === 'library'
            ? '/library'
            : view === 'void'
            ? '/void'
            : view === 'echo'
            ? '/echo'
            : view === 'confession'
            ? '/confession'
            : view === 'notfound'
            ? '/404'
            : '/';
        if (
          view !== 'music' &&
          view !== 'artist' &&
          view !== 'album' &&
          view !== 'playlist' &&
          view !== 'search' &&
          window.location.pathname.toLowerCase() !== targetPath
        ) {
          window.history.pushState({ view }, '', targetPath);
        }
      }
    },
    [isOffline, showToast]
  );

  const openLegalPage = useCallback(
    (page: 'privacy' | 'terms') => {
      setShowFullscreenPlayer(false);
      setShowSearchModal(false);
      setShowQueueDrawer(false);
      setActiveView(page);
    },
    [setActiveView]
  );

  const triggerNoEscapeStaticBurst = useCallback((intensity: 'micro' | 'burst' = 'burst') => {
    setNoEscapeStaticBurst(true);
    setNoEscapeGlitchTick((prev) => (prev + 1) % 10000);
    triggerStaticCrackleBurst(intensity);
    if (noEscapeBurstTimerRef.current) clearTimeout(noEscapeBurstTimerRef.current);
    const dur = intensity === 'micro' ? 95 : 185 + Math.floor(Math.random() * 90);
    noEscapeBurstTimerRef.current = setTimeout(() => {
      setNoEscapeStaticBurst(false);
    }, dur);
  }, []);

  const activateNoEscape = useCallback(() => {
    unlockStaticAudioContext();
    setNoEscapeExitPending(false);
    setNoEscapeIntroPending(true);
    setNoEscapeActive(true);
    setHasCompletedSetup(true);
    try {
      localStorage.setItem(NO_ESCAPE_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
    setActiveViewState((prev) =>
      prev === 'onboarding' || prev === 'notfound' ? (isOffline ? 'library' : 'home') : prev
    );
    if (typeof window !== 'undefined' && window.location.pathname.toLowerCase() !== '/noescape') {
      window.history.pushState({ view: 'noescape' }, '', '/noescape');
    }
  }, [isOffline]);

  const finishNoEscapeExit = useCallback(() => {
    setNoEscapeExitPending(false);
    setNoEscapeActive(false);
    setNoEscapeIntroPending(false);
    setNoEscapeStaticBurst(false);
    if (noEscapeBurstTimerRef.current) clearTimeout(noEscapeBurstTimerRef.current);
    try {
      localStorage.removeItem(NO_ESCAPE_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      const curPath = window.location.pathname.toLowerCase();
      if (curPath === '/noescape' || curPath === '/escape') {
        window.history.replaceState({ view: 'home' }, '', '/');
      }
    }
  }, []);

  const deactivateNoEscape = useCallback(() => {
    setNoEscapeIntroPending(false);
    setNoEscapeStaticBurst(false);
    if (noEscapeBurstTimerRef.current) clearTimeout(noEscapeBurstTimerRef.current);
    setNoEscapeExitPending(true);
  }, []);

  const routeDispatchRef = useRef<(parsed: ParsedDynamicRoute) => void>(() => {});

  useEffect(() => {
    const onPop = () => {
      const path = window.location.pathname.toLowerCase();
      if (path === '/noescape') {
        activateNoEscape();
        setActiveViewState(isOffline ? 'library' : 'home');
      } else if (path === '/escape') {
        deactivateNoEscape();
      } else {
        const parsed = parseDynamicRoute(window.location.pathname, window.location.search);
        if (parsed.isDynamicMusicRoute && parsed.view !== 'library') {
          routeDispatchRef.current(parsed);
        } else if (path === '' || path === '/') {
          setActiveViewState(
            isOffline ? 'library' : hasCompletedSetup ? 'home' : 'onboarding'
          );
        } else {
          setActiveViewState(parsed.view);
        }
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [activateNoEscape, deactivateNoEscape, hasCompletedSetup, isOffline]);

  const [selectedArtistId, setSelectedArtistId] = useState<string>('');
  const [artistProfile, setArtistProfile] = useState<ArtistProfile | null>(null);
  const [artistLoading, setArtistLoading] = useState<boolean>(false);
  const [artistError, setArtistError] = useState<string | null>(null);
  const [knownArtists, setKnownArtists] = useState<ArtistProfile[]>(saved?.knownArtists || []);

  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [musicPageTrack, setMusicPageTrack] = useState<Track | null>(null);
  const [musicPageLoading, setMusicPageLoading] = useState<boolean>(false);
  const [musicPageError, setMusicPageError] = useState<string | null>(null);

  const [selectedAlbumSlug, setSelectedAlbumSlug] = useState<string>('');
  const [albumDetail, setAlbumDetail] = useState<AlbumDetailPayload | null>(null);
  const [albumLoading, setAlbumLoading] = useState<boolean>(false);
  const [albumError, setAlbumError] = useState<string | null>(null);

  const [selectedPlaylistSlug, setSelectedPlaylistSlug] = useState<string>('');
  const [playlistDetail, setPlaylistDetail] = useState<PlaylistDetailPayload | null>(null);
  const [playlistLoading, setPlaylistLoading] = useState<boolean>(false);
  const [playlistError, setPlaylistError] = useState<string | null>(null);

  // Regional Apple Music Discovery + Dynamic Personalized Mixes
  const [country, setCountryState] = useState<ChartCountryCode>(saved?.country || 'PH');
  const [discoverLoading, setDiscoverLoading] = useState<boolean>(true);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [trendingTracks, setTrendingTracks] = useState<Track[]>([]);
  const [topAlbums, setTopAlbums] = useState<AlbumSummary[]>([]);
  const [rawChartMixes, setRawChartMixes] = useState<MixCard[]>([]);
  const [mixSeedTick, setMixSeedTick] = useState<number>(0);
  const [dynamicTracks, setDynamicTracks] = useState<Track[]>(saved?.dynamicTracks || []);
  const [playHistory, setPlayHistory] = useState<Track[]>(saved?.playHistory || []);

  const [offlineCache, setOfflineCache] = useState<Record<string, CachedTrackBundle>>(() =>
    loadOfflineCache()
  );

  // Device-Owned Local Music Folder Storage
  const localDirHandleRef = useRef<FsDirectoryHandle | null>(null);
  const [localFolderConfig, setLocalFolderConfig] = useState<LocalFolderConfig>(() => ({
    folderName: 'Raarkk Music',
    mode: supportsFileSystemAccess() ? 'fs_access' : 'fallback',
    permissionState: 'unconfigured',
    includeMetadataJson: true,
    fsSupported: supportsFileSystemAccess(),
  }));
  const [localFolderTracks, setLocalFolderTracks] = useState<LocalFolderTrack[]>([]);
  const [localFolderSubfolders, setLocalFolderSubfolders] = useState<string[]>([]);
  const [localFolderPlaylistTags, setLocalFolderPlaylistTags] = useState<string[]>([]);
  const [localFolderScanning, setLocalFolderScanning] = useState<boolean>(false);
  const [localFolderError, setLocalFolderError] = useState<string | null>(null);

  const tracks = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of trendingTracks) map.set(t.id, t);
    for (const m of rawChartMixes) {
      for (const mt of m.tracks) map.set(mt.id, mt);
    }
    if (saved?.currentTrackMeta && saved.currentTrackMeta.id) {
      map.set(saved.currentTrackMeta.id, saved.currentTrackMeta);
    }
    if (Array.isArray(saved?.queueTracksMeta)) {
      for (const qt of saved.queueTracksMeta as Track[]) {
        if (qt?.id && !map.has(qt.id)) map.set(qt.id, qt);
      }
    }
    for (const bundle of Object.values(offlineCache)) {
      if (bundle?.track?.id && !map.has(bundle.track.id)) {
        map.set(bundle.track.id, bundle.track);
      }
    }
    for (const lf of localFolderTracks) {
      if (lf?.track?.id && !map.has(lf.track.id)) {
        map.set(lf.track.id, lf.track);
      }
    }
    for (const h of playHistory) {
      if (!map.has(h.id)) map.set(h.id, h);
    }
    for (const dt of dynamicTracks) {
      if (!map.has(dt.id)) map.set(dt.id, dt);
    }
    if (artistProfile) {
      for (const at of artistProfile.topTracks) {
        if (!map.has(at.id)) map.set(at.id, at);
      }
    }
    return Array.from(map.values());
  }, [
    trendingTracks,
    rawChartMixes,
    offlineCache,
    localFolderTracks,
    playHistory,
    dynamicTracks,
    artistProfile,
    saved,
  ]);

  // Ref for stable mixes memoization (prevents mixes from flickering on transient track/BPM resolution)
  const latestCatalogRef = useRef<Track[]>(tracks);
  latestCatalogRef.current = tracks;
  const playHistoryRef = useRef<Track[]>(playHistory);
  playHistoryRef.current = playHistory;

  const historyIdsKey = useMemo(
    () =>
      playHistory
        .slice(0, 8)
        .map((t) => t.id)
        .join('|'),
    [playHistory]
  );

  const mixes = useMemo(() => {
    return buildPersonalizedMixes(
      playHistoryRef.current,
      latestCatalogRef.current,
      rawChartMixes,
      `${country}:${mixSeedTick}`
    );
  }, [historyIdsKey, rawChartMixes, mixSeedTick, country]);

  const randomizeMixes = useCallback(() => {
    setMixSeedTick((t) => t + 1);
  }, []);

  const [playlists, setPlaylists] = useState<Playlist[]>(saved?.playlists || []);
  const [currentTrackId, setCurrentTrackId] = useState<string>(saved?.currentTrackId || '');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(
    typeof saved?.playbackPosition === 'number' && saved.playbackPosition >= 0
      ? saved.playbackPosition
      : 0
  );
  const [workerTime, setWorkerTime] = useState<number>(
    typeof saved?.playbackPosition === 'number' && saved.playbackPosition >= 0
      ? saved.playbackPosition
      : 0
  );
  const [playbackDuration, setPlaybackDuration] = useState<number>(
    saved?.currentTrackMeta?.duration || 0
  );
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [volume, setVolumeState] = useState<number>(0.75);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRateState] = useState<number>(() => {
    const r = Number(saved?.playbackRate);
    return Number.isFinite(r) && r >= 0.5 && r <= 2.0 ? r : 1;
  });
  useEffect(() => {
    audioEngine.setPlaybackRate(playbackRate);
  }, [playbackRate]);
  const [likedTrackIds, setLikedTrackIds] = useState<string[]>(saved?.likedTrackIds || []);
  const [dislikedTrackIds, setDislikedTrackIds] = useState<string[]>(
    saved?.dislikedTrackIds || []
  );
  const [trackDetailsMap, setTrackDetailsMap] = useState<Record<string, TrackDetailsEntry>>({});
  const [followedArtistIds, setFollowedArtistIds] = useState<string[]>(
    saved?.followedArtistIds || []
  );
  const [queueOrder, setQueueOrder] = useState<string[]>(saved?.queueOrder || []);

  // Hovered/Viewed Album Cover Side Vignette
  const [albumVignette, setAlbumVignette] = useState<AlbumVignetteState | null>(null);
  const vignettePaletteCacheRef = useRef<Record<string, { primary: string; secondary: string }>>({});
  const vignetteReqRef = useRef<number>(0);

  const previewAlbumVignette = useCallback((artworkUrl?: string, label?: string) => {
    if (!artworkUrl) return;
    const reqId = ++vignetteReqRef.current;
    const cached = vignettePaletteCacheRef.current[artworkUrl];
    if (cached) {
      setAlbumVignette({ ...cached, label });
      return;
    }
    void extractAlbumPalette(artworkUrl, '#cbd5e1', '#94a3b8').then((palette) => {
      if (vignetteReqRef.current !== reqId) return;
      const entry = { primary: palette.primary, secondary: palette.secondary };
      vignettePaletteCacheRef.current[artworkUrl] = entry;
      setAlbumVignette({ ...entry, label });
    });
  }, []);

  const clearAlbumVignette = useCallback(() => {
    vignetteReqRef.current += 1;
    setAlbumVignette(null);
  }, []);

  // Live Multi-Tab Search (Songs, Lyrics, Artists, Albums, Playlists)
  const [lastSearchQuery, setLastSearchQuery] = useState<string>(
    saved?.lastSearch?.query || ''
  );
  const [searchResults, setSearchResults] = useState<Track[]>(
    saved?.lastSearch?.results || []
  );
  const [searchLyricMatches, setSearchLyricMatches] = useState<Track[]>(
    saved?.lastSearch?.lyricMatches || []
  );
  const [searchArtists, setSearchArtists] = useState<ArtistSearchHit[]>(
    saved?.lastSearch?.artists || []
  );
  const [searchAlbums, setSearchAlbums] = useState<AlbumSummary[]>(
    saved?.lastSearch?.albums || []
  );
  const [searchPlaylists, setSearchPlaylists] = useState<SearchResponsePayload['playlists']>(
    saved?.lastSearch?.playlists || []
  );
  const [searchSource, setSearchSource] = useState<string>(saved?.lastSearch?.source || 'idle');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>(
    saved?.recentSearches || []
  );

  // Live Lyrics & Providers (LBL default with WBW toggle + English translation + -1.0s offset)
  const [lyricsMap, setLyricsMap] = useState<Record<string, LyricLine[]>>({});
  const [lyricsStatus, setLyricsStatus] = useState<'idle' | 'loading' | 'synced' | 'plain' | 'empty'>('idle');
  const [lyricMatches, setLyricMatches] = useState<LyricMatchCandidate[]>([]);
  const [lyricsFormat, setLyricsFormatState] = useState<LyricsFormat>(saved?.lyricsFormat || 'lbl');
  const [showTranslatedLyrics, setShowTranslatedLyricsState] = useState<boolean>(
    saved?.showTranslatedLyrics ?? true
  );
  const [showRomanizedLyrics, setShowRomanizedLyricsState] = useState<boolean>(
    saved?.showRomanizedLyrics ?? true
  );
  const [lyricOffset, setLyricOffset] = useState<number>(
    typeof saved?.lyricOffset === 'number' ? saved.lyricOffset : -1.0
  );
  const [providers, setProviders] = useState<LyricProviderConfig[]>(
    saved?.providers || DEFAULT_PROVIDERS
  );
  const [trackProviderOverrides, setTrackProviderOverrides] = useState<
    Record<string, Record<string, boolean>>
  >(saved?.trackProviderOverrides || {});
  const [activeProviderId, setActiveProviderId] = useState<string>('unison');
  const [lyricMatchIndex, setLyricMatchIndex] = useState<number>(1);
  const [lyricMatchTotal, setLyricMatchTotal] = useState<number>(0);

  // Offline Cache, Real Audio Downloads & Activity Logs
  const [offlineAudioIds, setOfflineAudioIds] = useState<Set<string>>(() => new Set());
  const [activeDownloads, setActiveDownloads] = useState<Record<string, DownloadProgressItem>>({});
  const downloadingIdsRef = useRef<Set<string>>(new Set());
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>(saved?.activityLogs || []);

  useEffect(() => {
    void listOfflineAudioTrackIds().then((ids) => setOfflineAudioIds(ids));
  }, []);

  // Personalization, Studio Audio EQ, Fonts, Reactive Song Effects, Performance Mode
  const [audioProfile, setAudioProfileState] = useState<AudioProfileId>(() => {
    const p = saved?.audioProfile;
    return p === 'speech' || p === 'instrumental' || p === 'rock' || p === 'stadium' ? p : 'flat';
  });
  useEffect(() => {
    audioEngine.setAudioProfile(audioProfile);
  }, [audioProfile]);
  const [themeId, setThemeIdState] = useState<ThemeId>(saved?.themeId || 'raarkk-silver');
  const [appFontId, setAppFontId] = useState<AppFontId>(saved?.appFontId || 'outfit');
  const [autoSongEffects, setAutoSongEffects] = useState<boolean>(saved?.autoSongEffects ?? true);
  const [darkMode, setDarkModeState] = useState<boolean>(saved?.darkMode ?? true);
  const [adaptiveAlbumColor, setAdaptiveAlbumColor] = useState<boolean>(
    saved?.adaptiveAlbumColor ?? true
  );
  const [performanceMode, setPerformanceMode] = useState<boolean>(saved?.performanceMode ?? false);
  const [autoplaySimilar, setAutoplaySimilar] = useState<boolean>(saved?.autoplaySimilar ?? true);
  const [batteryMode, setBatteryMode] = useState<BatteryMode>(saved?.batteryMode || 'auto');
  const [osBatterySaverActive, setOsBatterySaverActive] = useState<boolean>(false);
  const [lastBackupLabel, setLastBackupLabel] = useState<string>('Not backed up yet');

  // Share Rooms (Server-backed polling)
  const [availableRooms, setAvailableRooms] = useState<ShareRoomState[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<ShareRoomState | null>(null);
  const [roomMessages, setRoomMessages] = useState<ShareMessageItem[]>([]);

  // HO Sign-In Code & Connected Account Devices State
  const [hoSignInCode, setHoSignInCode] = useState<string>('');
  const hoPollSecretRef = useRef<string>('');
  const [connectedDevices, setConnectedDevices] = useState<ConnectedDeviceInfo[]>([]);
  const [connectedDevicesLoading, setConnectedDevicesLoading] = useState<boolean>(false);

  // Phone-only Nearby Mirror State
  const [isPhoneDevice, setIsPhoneDevice] = useState<boolean>(() => detectInitialPhoneDevice());
  const [thisDeviceCode, setThisDeviceCode] = useState<string>('');
  const nearbyDeviceIdRef = useRef<string>('');
  const nearbyDeviceSecretRef = useRef<string>('');
  const [nearbyDevices, setNearbyDevices] = useState<NearbyDeviceInfo[]>([]);
  const [connectedNearbyDevice, setConnectedNearbyDevice] = useState<NearbyDeviceInfo | null>(null);
  const [hasConnectedRemotePhone, setHasConnectedRemotePhone] = useState<boolean>(false);
  const connectedNearbyTokenRef = useRef<string>('');
  const remoteOptimisticLocksRef = useRef<Record<string, number>>({});
  const triggerRemotePullRef = useRef<() => void>(() => {});
  const [nearbyScanning, setNearbyScanning] = useState<boolean>(false);
  const [nearbyNotice, setNearbyNotice] = useState<NearbyNoticeState | null>(null);
  const nearbyNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lockRemoteField = useCallback((field: string, durationMs = 1700) => {
    remoteOptimisticLocksRef.current[field] = Date.now() + durationMs;
  }, []);

  const isRemoteFieldLocked = useCallback((field: string) => {
    const exp = remoteOptimisticLocksRef.current[field];
    return typeof exp === 'number' && Date.now() < exp;
  }, []);

  const showNearbyNotice = useCallback((notice: NearbyNoticeState, autoHideMs?: number) => {
    setNearbyNotice(notice);
    if (nearbyNoticeTimerRef.current) {
      clearTimeout(nearbyNoticeTimerRef.current);
      nearbyNoticeTimerRef.current = null;
    }
    if (autoHideMs && autoHideMs > 0) {
      nearbyNoticeTimerRef.current = setTimeout(() => {
        setNearbyNotice((cur) => (cur?.id === notice.id ? null : cur));
      }, autoHideMs);
    }
  }, []);

  const dismissNearbyNotice = useCallback(() => {
    if (nearbyNoticeTimerRef.current) {
      clearTimeout(nearbyNoticeTimerRef.current);
      nearbyNoticeTimerRef.current = null;
    }
    setNearbyNotice(null);
  }, []);

  // Offline automatic redirect to Library -> Cached Songs
  const triggerOfflineCachedRedirect = useCallback(() => {
    setHasCompletedSetup(true);
    setShowFullscreenPlayer(false);
    setShowSearchModal(false);
    setShowQueueDrawer(false);
    setShowNearbyModal(false);
    setActiveViewState('library');
    setLibraryShelf('cached');
    showToast('Offline PWA Mode — Opened Cached Songs & Downloaded Playlists');
  }, [showToast]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!navigator.onLine) {
      setIsOffline(true);
      triggerOfflineCachedRedirect();
    }
    const onOffline = () => {
      setIsOffline(true);
      triggerOfflineCachedRedirect();
    };
    const onOnline = () => {
      setIsOffline(false);
      showToast('Back online — Live streaming and Cloud Sync restored');
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [triggerOfflineCachedRedirect, showToast]);

  // Track responsive phone/desktop/TV viewport & warm up audio engine on first gesture
  useEffect(() => {
    const updateDeviceClass = () => setIsPhoneDevice(detectInitialPhoneDevice());
    window.addEventListener('resize', updateDeviceClass);
    const warmOnce = () => audioEngine.warmup();
    window.addEventListener('pointerdown', warmOnce, { once: true, passive: true });
    window.addEventListener('keydown', warmOnce, { once: true, passive: true });
    return () => {
      window.removeEventListener('resize', updateDeviceClass);
      window.removeEventListener('pointerdown', warmOnce);
      window.removeEventListener('keydown', warmOnce);
    };
  }, []);

  // Install 4-Way TV D-Pad Spatial Navigation globally
  useEffect(() => {
    return installTvDpadNavigation(() => {
      if (showSearchModal) {
        setShowSearchModal(false);
      } else if (showRemoteHud) {
        setShowRemoteHud(false);
      } else if (showNearbyModal) {
        setShowNearbyModal(false);
      } else if (showQueueDrawer) {
        setShowQueueDrawer(false);
      } else if (showFullscreenPlayer) {
        setShowFullscreenPlayer(false);
      } else if ((activeView === 'privacy' || activeView === 'terms') && !hasCompletedSetup) {
        setActiveView('onboarding');
      } else if (hasCompletedSetup && activeView !== 'home' && activeView !== 'onboarding') {
        setActiveView(isOffline ? 'library' : 'home');
      }
    });
  }, [
    showSearchModal,
    showRemoteHud,
    showNearbyModal,
    showQueueDrawer,
    showFullscreenPlayer,
    activeView,
    hasCompletedSetup,
    isOffline,
    setActiveView,
  ]);

  // Dedicated Off-Thread Web Worker for lag-free TV/PC lyrics timing
  const timingWorkerRef = useRef<Worker | null>(null);
  useEffect(() => {
    if (typeof Worker === 'undefined') return;
    try {
      const worker = new Worker('/lyricsTimingWorker.js');
      worker.onmessage = (e: MessageEvent<{ type: string; time: number }>) => {
        if (e.data?.type === 'tick') {
          setWorkerTime(e.data.time);
        }
      };
      timingWorkerRef.current = worker;
      return () => {
        worker.postMessage({ type: 'stop' });
        worker.terminate();
        timingWorkerRef.current = null;
      };
    } catch {
      return undefined;
    }
  }, []);

  const userDisplayName = useMemo(() => {
    if (authUser?.displayName) return authUser.displayName;
    if (authUser?.username) return authUser.username;
    if (hoProfile?.displayName) return hoProfile.displayName;
    return 'Guest Listener';
  }, [authUser, hoProfile]);

  const userHandle = useMemo(() => {
    if (hoProfile?.handle) return hoProfile.handle;
    const base = (authUser?.username || userDisplayName || 'raarkk')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    return `@${base || 'raarkk'}`;
  }, [hoProfile, authUser, userDisplayName]);

  const appendActivityLog = useCallback((action: string, trackTitle: string, detail: string) => {
    const cleanAction = (action || 'Activity').slice(0, 60);
    const cleanTitle = (trackTitle || 'Raarkk').slice(0, 140);
    const cleanDetail = (detail || '').slice(0, 200);
    const logId = safeDocId(`log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);

    const entry: ActivityLogEntry = {
      id: logId,
      timestamp: new Date().toLocaleString(),
      action: cleanAction,
      trackTitle: cleanTitle,
      detail: cleanDetail,
    };
    setActivityLogs((prev) => [entry, ...prev].slice(0, 100));
  }, []);

  // Register catalog tracks WITHOUT blindly dumping charts into the active playback queue
  const registerTracks = useCallback((incoming: Track[], enqueue = false) => {
    if (incoming.length === 0) return;
    setDynamicTracks((prev) => {
      const map = new Map(prev.map((t) => [t.id, t]));
      for (const item of incoming) {
        map.set(item.id, item);
      }
      return Array.from(map.values()).slice(-90);
    });
    if (enqueue) {
      setQueueOrder((prev) => {
        const set = new Set(prev);
        const additions = incoming.map((t) => t.id).filter((id) => !set.has(id));
        return additions.length > 0 ? [...prev, ...additions] : prev;
      });
    }
  }, []);

  const deviceInstanceIdRef = useRef<string>(
    (() => {
      if (typeof sessionStorage !== 'undefined') {
        const existing = sessionStorage.getItem('raarkk_device_instance_id');
        if (existing) return existing;
        const created = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        try {
          sessionStorage.setItem('raarkk_device_instance_id', created);
        } catch {
          // ignore
        }
        return created;
      }
      return `dev-${Math.random().toString(36).slice(2, 10)}`;
    })()
  );
  const cloudHydratedRef = useRef<boolean>(false);
  const lastCloudSyncAtRef = useRef<number>(0);
  const suppressNextAutoSyncRef = useRef<boolean>(false);
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const playbackRateRef = useRef<number>(playbackRate);
  playbackRateRef.current = playbackRate;
  const currentTrackIdRef = useRef<string>(currentTrackId);
  currentTrackIdRef.current = currentTrackId;
  const currentTimeRef = useRef<number>(currentTime);
  currentTimeRef.current = currentTime;
  const showSearchModalRef = useRef<boolean>(showSearchModal);
  showSearchModalRef.current = showSearchModal;
  const activeSearchReqRef = useRef<number>(0);

  const applyCloudProfileData = useCallback(
    (data?: CloudUserProfilePayload, replaceAccountLists = false) => {
      if (!data) return;
      suppressNextAutoSyncRef.current = true;
      if (typeof data.updatedAtMs === 'number' && data.updatedAtMs > lastCloudSyncAtRef.current) {
        lastCloudSyncAtRef.current = data.updatedAtMs;
      }

      if (data.appThemeId) setThemeIdState(data.appThemeId as ThemeId);
      if (data.appFontId) setAppFontId(data.appFontId);
      if (typeof data.darkMode === 'boolean') setDarkModeState(data.darkMode);
      if (typeof data.adaptiveAlbumColor === 'boolean') setAdaptiveAlbumColor(data.adaptiveAlbumColor);
      if (typeof data.autoSongEffects === 'boolean') setAutoSongEffects(data.autoSongEffects);
      if (typeof data.showTranslatedLyrics === 'boolean') {
        setShowTranslatedLyricsState(data.showTranslatedLyrics);
      }
      if (typeof data.showRomanizedLyrics === 'boolean') {
        setShowRomanizedLyricsState(data.showRomanizedLyrics);
      }
      if (data.lyricsFormat === 'lbl' || data.lyricsFormat === 'wbw') {
        setLyricsFormatState(data.lyricsFormat);
      }
      if (typeof data.performanceMode === 'boolean') setPerformanceMode(data.performanceMode);
      if (typeof data.autoplaySimilar === 'boolean') setAutoplaySimilar(data.autoplaySimilar);
      if (data.preferredCountry) setCountryState(data.preferredCountry as ChartCountryCode);
      if (typeof data.lyricLatencyOffset === 'number') setLyricOffset(data.lyricLatencyOffset);
      if (data.batteryMode) setBatteryMode(data.batteryMode as BatteryMode);
      if (typeof data.shuffle === 'boolean') setShuffle(data.shuffle);
      if (data.repeat === 'off' || data.repeat === 'all' || data.repeat === 'one') {
        setRepeat(data.repeat);
      }
      if (Array.isArray(data.providers) && data.providers.length > 0) {
        setProviders(data.providers);
      }
      if (data.trackProviderOverrides && typeof data.trackProviderOverrides === 'object') {
        setTrackProviderOverrides(data.trackProviderOverrides);
      }
      if (Array.isArray(data.likedTrackIds)) {
        setLikedTrackIds(data.likedTrackIds);
      } else if (replaceAccountLists) {
        setLikedTrackIds([]);
      }
      if (Array.isArray(data.dislikedTrackIds)) {
        setDislikedTrackIds(data.dislikedTrackIds);
      } else if (replaceAccountLists) {
        setDislikedTrackIds([]);
      }
      if (Array.isArray(data.followedArtistIds)) {
        setFollowedArtistIds(data.followedArtistIds);
      } else if (replaceAccountLists) {
        setFollowedArtistIds([]);
      }
      if (data.devicePairingCode) setDevicePairingCode(data.devicePairingCode);
      if (typeof data.avatarUrl === 'string') {
        setProfileAvatarUrlState(data.avatarUrl || null);
        setAuthUser((prev) => (prev ? { ...prev, photoURL: data.avatarUrl || '' } : prev));
      }

      if (Array.isArray(data.playlists)) {
        const metaTracks = data.playlists.flatMap((p) => p.tracksMeta || []);
        if (metaTracks.length > 0) registerTracks(metaTracks, false);
        setPlaylists(data.playlists);
      } else if (replaceAccountLists) {
        setPlaylists([]);
      }

      if (Array.isArray(data.playHistory)) {
        if (data.playHistory.length > 0) registerTracks(data.playHistory, false);
        setPlayHistory(data.playHistory.slice(0, 20));
      } else if (replaceAccountLists) {
        setPlayHistory([]);
      }

      if (Array.isArray(data.queueTracksMeta) && data.queueTracksMeta.length > 0) {
        registerTracks(data.queueTracksMeta, false);
      }
      if (data.currentTrackMeta) {
        registerTracks([data.currentTrackMeta], false);
      }

      const fromOtherDevice =
        !data.originDeviceId || data.originDeviceId !== deviceInstanceIdRef.current;

      if (Array.isArray(data.queueOrder) && (replaceAccountLists || fromOtherDevice)) {
        setQueueOrder(data.queueOrder);
      } else if (replaceAccountLists) {
        setQueueOrder([]);
      }

      if (typeof data.currentTrackId === 'string' && data.currentTrackId) {
        const remotePos =
          typeof data.playbackPosition === 'number' && data.playbackPosition >= 0
            ? data.playbackPosition
            : 0;
        const trackChanged = data.currentTrackId !== currentTrackIdRef.current;
        if (replaceAccountLists || (fromOtherDevice && trackChanged)) {
          setCurrentTrackId(data.currentTrackId);
          setCurrentTime(remotePos);
          setWorkerTime(remotePos);
          if (data.currentTrackMeta) {
            setPlaybackDuration(data.currentTrackMeta.duration || 180);
            if (data.isPlaying && !replaceAccountLists) {
              setIsPlaying(true);
              void audioEngine.playTrack(data.currentTrackMeta, remotePos, true).catch(() => {
                setIsPlaying(false);
              });
            } else {
              audioEngine.pause();
              setIsPlaying(false);
            }
          }
        } else if (fromOtherDevice && !trackChanged) {
          if (Math.abs(remotePos - currentTimeRef.current) > 4) {
            setCurrentTime(remotePos);
            setWorkerTime(remotePos);
            audioEngine.seekTo(remotePos);
          }
          if (typeof data.isPlaying === 'boolean' && data.isPlaying !== isPlayingRef.current) {
            if (data.isPlaying) {
              setIsPlaying(true);
              void audioEngine.resume().catch(() => {
                setIsPlaying(false);
              });
            } else {
              audioEngine.pause();
              setIsPlaying(false);
            }
          }
        }
      }

      if (Array.isArray(data.recentSearches)) {
        const rsTracks = data.recentSearches
          .map((r) => r.track)
          .filter((t): t is Track => Boolean(t));
        if (rsTracks.length > 0) registerTracks(rsTracks, false);
        setRecentSearches(data.recentSearches.slice(0, 20));
      } else if (replaceAccountLists) {
        setRecentSearches([]);
      }

      if (data.lastSearch && typeof data.lastSearch === 'object') {
        if (replaceAccountLists || (fromOtherDevice && !showSearchModalRef.current)) {
          const ls = data.lastSearch;
          const lsTracks = [...(ls.results || []), ...(ls.lyricMatches || [])];
          if (lsTracks.length > 0) registerTracks(lsTracks, false);
          setLastSearchQuery(ls.query || '');
          setSearchSource(ls.source || (ls.results?.length ? 'synced' : 'idle'));
          setSearchResults(ls.results || []);
          setSearchLyricMatches(ls.lyricMatches || []);
          setSearchArtists(ls.artists || []);
          setSearchAlbums(ls.albums || []);
          setSearchPlaylists(ls.playlists || []);
        }
      } else if (replaceAccountLists) {
        setLastSearchQuery('');
        setSearchSource('idle');
        setSearchResults([]);
        setSearchLyricMatches([]);
        setSearchArtists([]);
        setSearchAlbums([]);
        setSearchPlaylists([]);
      }

      if (data.customLyrics && typeof data.customLyrics === 'object') {
        const restored: Record<string, LyricLine[]> = {};
        for (const [tid, block] of Object.entries(data.customLyrics)) {
          if (Array.isArray(block?.lines) && block.lines.length > 0) {
            restored[tid] = block.lines.map((l) => ({
              id: l.id,
              time: Number(l.time || 0),
              text: String(l.text || ''),
            }));
          }
        }
        if (Object.keys(restored).length > 0) {
          setLyricsMap((prev) => ({ ...prev, ...restored }));
        }
      }
      setLastBackupLabel('Synced with Raarkk Cloud');
    },
    [registerTracks]
  );

  const setProfileAvatarUrl = useCallback(
    async (dataUrl: string | null) => {
      const nextVal = dataUrl && dataUrl.trim() ? dataUrl.trim() : null;
      setProfileAvatarUrlState(nextVal);
      setAuthUser((prev) => (prev ? { ...prev, photoURL: nextVal || '' } : prev));

      if (authUser && !isGuest && getRaarkkSessionToken() && navigator.onLine) {
        try {
          await authFetch('/api/cloud/profile', {
            method: 'PUT',
            body: JSON.stringify({ avatarUrl: nextVal || '' }),
          });
        } catch {
          // still kept locally
        }
      }

      showToast(nextVal ? 'Profile picture updated' : 'Profile picture removed');
    },
    [authUser, isGuest, showToast]
  );

  // Restore session on initial mount if Bearer token is cached
  useEffect(() => {
    let alive = true;
    const token = getRaarkkSessionToken();
    if (!token || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      if (token) cloudHydratedRef.current = true;
      setAuthReady(true);
      return;
    }
    void fetchCloudProfileServer()
      .then((profile) => {
        if (!alive) return;
        if (profile) {
          cloudHydratedRef.current = true;
          applyCloudProfileData(profile);
          setIsGuest(false);
          setHasCompletedSetup(true);
        } else if (!getRaarkkSessionToken() && !hoProfile) {
          cloudHydratedRef.current = false;
          setAuthUser(null);
          setIsGuest(true);
        }
      })
      .finally(() => {
        if (alive) setAuthReady(true);
      });
    return () => {
      alive = false;
    };
  }, [applyCloudProfileData, hoProfile]);

  // Fetch Live Regional Apple Music + YouTube Discovery Feed
  const refreshDiscover = useCallback(
    async (overrideCountry?: ChartCountryCode) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setDiscoverLoading(false);
        return;
      }
      const activeCountry = overrideCountry || country;
      setDiscoverLoading(true);
      setDiscoverError(null);
      try {
        const data = await dedupedFetchJson(
          `discover:${activeCountry}`,
          async () => {
            const res = await fetch(`/api/discover?country=${encodeURIComponent(activeCountry)}`);
            if (!res.ok) throw new Error('Unable to reach live discovery feed');
            return (await res.json()) as {
              trendingTracks: Track[];
              topAlbums: AlbumSummary[];
              liveMixes: MixCard[];
            };
          }
        );
        setTrendingTracks(data.trendingTracks || []);
        setTopAlbums(data.topAlbums || []);
        setRawChartMixes(data.liveMixes || []);

        const allLive = [
          ...(data.trendingTracks || []),
          ...(data.liveMixes || []).flatMap((m) => m.tracks),
        ];
        // Register metadata only; do NOT dump regional Top Songs sequentially into queueOrder
        registerTracks(allLive, false);

        setCurrentTrackId((prevId) => prevId || data.trendingTracks?.[0]?.id || '');
      } catch (err) {
        setDiscoverError(err instanceof Error ? err.message : 'Live discovery unavailable');
      } finally {
        setDiscoverLoading(false);
      }
    },
    [country, registerTracks]
  );

  const setCountry = useCallback(
    (c: ChartCountryCode) => {
      setCountryState(c);
      void refreshDiscover(c);
      showToast(`Switched Top Charts to ${c}`);
    },
    [refreshDiscover, showToast]
  );

  useEffect(() => {
    void refreshDiscover();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentTrack = useMemo(
    () =>
      tracks.find((t) => t.id === currentTrackId) ||
      (musicPageTrack && musicPageTrack.id === currentTrackId ? musicPageTrack : null) ||
      (saved?.currentTrackMeta && saved.currentTrackMeta.id === currentTrackId
        ? (saved.currentTrackMeta as Track)
        : null) ||
      (!currentTrackId ? trendingTracks[0] || null : null),
    [tracks, musicPageTrack, trendingTracks, currentTrackId, saved]
  );

  // Cue restored saved song & timestamp on mount (paused, ready to resume cleanly)
  const didInitialCueRef = useRef(false);
  useEffect(() => {
    if (didInitialCueRef.current) return;
    if (!currentTrack) return;
    didInitialCueRef.current = true;
    const savedPos =
      typeof saved?.playbackPosition === 'number' && saved.playbackPosition > 0
        ? saved.playbackPosition
        : 0;
    audioEngine.cueTrack(currentTrack, savedPos);
    if (savedPos > 0) {
      timingWorkerRef.current?.postMessage({
        type: 'sync',
        time: savedPos,
        duration: currentTrack.duration || 180,
        isPlaying: false,
        playbackRate: playbackRateRef.current,
      });
    }
  }, [currentTrack, saved]);

  // Sync Share Rooms via server polling when active on Share page or inside a Room
  useEffect(() => {
    if (!authUser || isGuest || isOffline || (activeView !== 'share' && !activeRoomId)) {
      return;
    }
    let alive = true;
    const syncRooms = async () => {
      try {
        const res = await authFetch('/api/share/rooms');
        if (res.ok && alive) {
          const data = (await res.json()) as { rooms?: ShareRoomState[] };
          setAvailableRooms(data.rooms || []);
        }
        if (activeRoomId) {
          const rRes = await authFetch(`/api/share/rooms/${encodeURIComponent(activeRoomId)}`);
          if (rRes.ok && alive) {
            const rData = (await rRes.json()) as {
              ok?: boolean;
              room?: ShareRoomState & { messages?: ShareMessageItem[] };
            };
            if (rData.room) {
              setActiveRoom(rData.room);
              setRoomMessages(rData.room.messages || []);
            }
          }
        }
      } catch {
        // ignore transient poll failure
      }
    };
    void syncRooms();
    const timer = setInterval(syncRooms, 3500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [authUser, isGuest, isOffline, activeView, activeRoomId]);

  const queue = useMemo(() => {
    const ordered = queueOrder
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
    if (!currentTrack) return ordered;
    const idx = ordered.findIndex((t) => t.id === currentTrack.id);
    if (idx === -1) return ordered;
    return [...ordered.slice(idx + 1), ...ordered.slice(0, idx)];
  }, [queueOrder, tracks, currentTrack]);

  // Full-Song Multi-Pass Lyric Translation + Automatic Word Romanization
  const translatedSignaturesRef = useRef<Record<string, string>>({});
  const romanizedSignaturesRef = useRef<Record<string, string>>({});

  const translateLyricsForTrack = useCallback(
    async (trackId: string, explicitLines?: LyricLine[]) => {
      const targetLines = explicitLines || lyricsMap[trackId];
      if (!targetLines || targetLines.length === 0) return;
      if (isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

      const translatableLines = targetLines.filter((l) => !l.isPause && l.text.trim().length > 0);
      const foreignCount = translatableLines.filter((l) => /[^\x00-\x7F]/.test(l.text)).length;
      const expectedTotal = foreignCount > 0 ? foreignCount : translatableLines.length;
      const alreadyTranslated = translatableLines.filter((l) => Boolean(l.translation?.trim())).length;

      const sig = `${trackId}:${targetLines.length}:${targetLines[0]?.text || ''}:${targetLines[targetLines.length - 1]?.text || ''}`;
      if (
        translatedSignaturesRef.current[trackId] === sig &&
        expectedTotal > 0 &&
        alreadyTranslated >= Math.max(1, Math.floor(expectedTotal * 0.85))
      ) {
        return;
      }

      try {
        const res = await fetch('/api/lyrics/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trackId,
            lines: targetLines.map((l) => (l.isPause ? '' : l.text)),
            targetLang: 'en',
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { ok?: boolean; translations?: string[] };
        if (!data.ok || !Array.isArray(data.translations)) return;

        const returnedCount = data.translations.filter((tr) => Boolean(tr && tr.trim())).length;
        if (returnedCount === 0) return;

        if (returnedCount >= Math.max(1, Math.floor(expectedTotal * 0.85))) {
          translatedSignaturesRef.current[trackId] = sig;
        }

        setLyricsMap((prev) => {
          const current = prev[trackId] || targetLines;
          const updated = current.map((line, i) => ({
            ...line,
            translation: data.translations?.[i]?.trim() || line.translation || undefined,
          }));
          return { ...prev, [trackId]: updated };
        });
      } catch {
        // leave untranslated on transient network failure so next view retries cleanly
      }
    },
    [lyricsMap, isOffline]
  );

  const romanizeLyricsForTrack = useCallback(
    async (trackId: string, explicitLines?: LyricLine[]) => {
      const targetLines = explicitLines || lyricsMap[trackId];
      if (!targetLines || targetLines.length === 0) return;

      // Apply instant local Kana/Hangul per-word romanization immediately
      let changedLocal = false;
      const locallyEnriched = targetLines.map((line) => {
        if (line.isPause || !line.words || line.words.length === 0) return line;
        const nextWords = enrichWordsWithLocalRomanization(line.words);
        if (nextWords.some((w, idx) => w.romanized !== line.words?.[idx]?.romanized)) {
          changedLocal = true;
          return { ...line, words: nextWords };
        }
        return line;
      });
      if (changedLocal) {
        setLyricsMap((prev) => ({ ...prev, [trackId]: locallyEnriched }));
      }

      if (isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

      const linesNeedingRemote = locallyEnriched.map((line) => {
        if (line.isPause || !line.text.trim()) return '';
        if (!hasNonLatinScript(line.text)) return '';
        const words = line.words || [];
        const missingRom = words.some((w) => hasNonLatinScript(w.text) && !w.romanized);
        return missingRom || words.length === 0 ? line.text : '';
      });

      if (!linesNeedingRemote.some(Boolean)) return;

      const sig = `${trackId}:${targetLines.length}:${targetLines[0]?.text || ''}`;
      if (romanizedSignaturesRef.current[trackId] === sig) return;
      romanizedSignaturesRef.current[trackId] = sig;

      try {
        const res = await fetch('/api/lyrics/romanize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trackId,
            lines: linesNeedingRemote,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          romanized?: string[];
          segmentedWords?: Array<Array<{ text: string; romanized: string }> | null>;
        };
        if (!data.ok || !Array.isArray(data.romanized)) return;

        setLyricsMap((prev) => {
          const current = prev[trackId] || locallyEnriched;
          const updated = current.map((line, i) => {
            const romLine = data.romanized?.[i]?.trim();
            if (!romLine) return line;
            if (line.words && line.words.length > 0) {
              return {
                ...line,
                romanized: romLine,
                words: alignRomanizedLineToWords(line.words, romLine),
              };
            }
            // Never fabricate word timestamps when line lacks real word cues
            return { ...line, romanized: romLine };
          });
          return { ...prev, [trackId]: updated };
        });
      } catch {
        delete romanizedSignaturesRef.current[trackId];
      }
    },
    [lyricsMap, isOffline]
  );

  // Per-Track / Search-Result Lyric Provider Overrides
  const getTrackProviders = useCallback(
    (trackId?: string): LyricProviderConfig[] => {
      const overrides = trackId ? trackProviderOverrides[trackId] : undefined;
      return providers.map((p) => ({
        ...p,
        enabled: overrides && typeof overrides[p.id] === 'boolean' ? overrides[p.id] : p.enabled,
      }));
    },
    [providers, trackProviderOverrides]
  );

  const hasTrackProviderOverrides = useCallback(
    (trackId?: string): boolean => {
      if (!trackId) return false;
      const ov = trackProviderOverrides[trackId];
      return Boolean(ov && Object.keys(ov).length > 0);
    },
    [trackProviderOverrides]
  );

  // Send remote command helper when controller is paired to nearby TV or PC
  const sendNearbyCommand = useCallback(
    async (payload: NearbyRemoteCommandPayload): Promise<boolean> => {
      if (!connectedNearbyDevice || !connectedNearbyTokenRef.current) return false;
      try {
        const res = await fetch('/api/nearby/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId: connectedNearbyDevice.deviceId,
            controlToken: connectedNearbyTokenRef.current,
            ...payload,
          }),
        });
        if (res.ok) {
          window.setTimeout(() => triggerRemotePullRef.current(), 220);
        }
        return res.ok;
      } catch {
        return false;
      }
    },
    [connectedNearbyDevice]
  );

  const toggleProviderForTrack = useCallback(
    (trackId: string, providerId: string) => {
      setTrackProviderOverrides((prev) => {
        const existingForTrack = prev[trackId] || {};
        const baseProv = providers.find((p) => p.id === providerId);
        const currentEnabled =
          typeof existingForTrack[providerId] === 'boolean'
            ? existingForTrack[providerId]
            : Boolean(baseProv?.enabled);
        return {
          ...prev,
          [trackId]: {
            ...existingForTrack,
            [providerId]: !currentEnabled,
          },
        };
      });
      if (connectedNearbyDevice) {
        void sendNearbyCommand({ type: 'toggleTrackProvider', trackId, providerId });
      }
    },
    [providers, connectedNearbyDevice, sendNearbyCommand]
  );

  const resetTrackProviderOverrides = useCallback(
    (trackId: string) => {
      setTrackProviderOverrides((prev) => {
        if (!prev[trackId]) return prev;
        const next = { ...prev };
        delete next[trackId];
        return next;
      });
      showToast('Reset lyric providers for this track to defaults');
      if (connectedNearbyDevice) {
        void sendNearbyCommand({ type: 'resetTrackProviderOverrides', trackId });
      }
    },
    [showToast, connectedNearbyDevice, sendNearbyCommand]
  );

  // Refetch Multi-Provider Live Lyrics (keeps user's LBL/WBW selection intact!)
  const refetchLyrics = useCallback(
    async (explicitTrackId?: string, explicitProviderId?: string) => {
      const target =
        (explicitTrackId ? tracks.find((t) => t.id === explicitTrackId) : null) || currentTrack;
      if (!target) return;

      const localFolderMatch = localFolderTracks.find((item) => item.id === target.id);
      if (localFolderMatch && localFolderMatch.lyrics.length > 0) {
        setLyricsMap((prev) => ({ ...prev, [target.id]: localFolderMatch.lyrics }));
        setLyricsStatus('synced');
        setLyricMatches([
          {
            id: `local-${target.id}`,
            providerNickname: localFolderMatch.hasLrcFile ? 'Local .LRC' : 'Local JSON',
            format: localFolderMatch.hasWordTimings ? 'wbw' : 'lbl',
            status: 'synced',
            hasWordTimings: localFolderMatch.hasWordTimings,
            lines: localFolderMatch.lyrics,
          },
        ]);
        setLyricMatchIndex(1);
        setLyricMatchTotal(1);
        return;
      }

      if (isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        const cached = offlineCache[target.id];
        if (cached && cached.lyrics.length > 0) {
          setLyricsMap((prev) => ({ ...prev, [target.id]: cached.lyrics }));
          setLyricsStatus('synced');
          setLyricMatches([
            {
              id: `cached-${target.id}`,
              providerNickname: cached.providerNickname,
              format: cached.format,
              status: 'synced',
              lines: cached.lyrics,
            },
          ]);
          setLyricMatchIndex(1);
          setLyricMatchTotal(1);
        } else {
          setLyricMatches([]);
          setLyricMatchIndex(0);
          setLyricMatchTotal(0);
          setLyricsStatus('empty');
        }
        return;
      }

      const trackProviders = getTrackProviders(target.id);
      const enabledProviders = trackProviders.filter((p) => p.enabled);

      if (enabledProviders.length === 0) {
        setLyricMatches([]);
        setLyricMatchIndex(0);
        setLyricMatchTotal(0);
        setLyricsMap((prev) => ({ ...prev, [target.id]: [] }));
        setLyricsStatus('empty');
        return;
      }

      const explicitMatch = explicitProviderId
        ? enabledProviders.find((p) => p.id === explicitProviderId)
        : undefined;
      const activeMatch = enabledProviders.find((p) => p.id === activeProviderId);
      const chosen = explicitMatch || activeMatch || enabledProviders[0];

      setActiveProviderId(chosen.id);
      setLyricsStatus('loading');

      try {
        const allowedNicknames = enabledProviders
          .map((p) => `${p.id}:${p.maintainer ? `${p.nickname} - ${p.maintainer}` : p.nickname}`)
          .join('|');
        const params = new URLSearchParams({
          title: target.title,
          artist: target.artist,
          duration: String(target.duration || 0),
          provider: chosen.maintainer ? `${chosen.nickname} - ${chosen.maintainer}` : chosen.nickname,
          allowedProviders: enabledProviders.map((p) => p.id).join(','),
          allowedNicknames,
        });
        const cacheKey = `lyrics:${target.id}:${chosen.id}:${enabledProviders.map((p) => p.id).join(',')}`;
        const data = await dedupedFetchJson(
          cacheKey,
          async () => {
            const res = await fetch(`/api/lyrics/fetch?${params.toString()}`);
            if (!res.ok) throw new Error('Lyrics API failed');
            return (await res.json()) as {
              status: 'synced' | 'plain' | 'empty';
              matches: LyricMatchCandidate[];
              lines: LyricLine[];
            };
          },
          lyricsFetchCache as unknown as {
            get(k: string): { status: 'synced' | 'plain' | 'empty'; matches: LyricMatchCandidate[]; lines: LyricLine[] } | null;
            set(k: string, v: { status: 'synced' | 'plain' | 'empty'; matches: LyricMatchCandidate[]; lines: LyricLine[] }): void;
          }
        );

        if (data.status !== 'empty' && Array.isArray(data.matches) && data.matches.length > 0) {
          setLyricMatches(data.matches);
          setLyricMatchIndex(1);
          setLyricMatchTotal(data.matches.length);
          const first = data.matches[0];
          setLyricsMap((prev) => ({
            ...prev,
            [target.id]: first.lines,
          }));
          setLyricsStatus(first.status);
          if (showTranslatedLyrics) {
            void translateLyricsForTrack(target.id, first.lines);
          }
          if (showRomanizedLyrics) {
            void romanizeLyricsForTrack(target.id, first.lines);
          }
          appendActivityLog(
            'Refetched Live Lyrics',
            target.title,
            `${data.matches.length} match(es) via ${chosen.nickname}`
          );
        } else {
          setLyricMatches([]);
          setLyricMatchIndex(0);
          setLyricMatchTotal(0);
          setLyricsMap((prev) => ({ ...prev, [target.id]: [] }));
          setLyricsStatus('empty');
        }
      } catch {
        setLyricMatches([]);
        setLyricMatchIndex(0);
        setLyricMatchTotal(0);
        setLyricsStatus('empty');
      }
    },
    [
      tracks,
      currentTrack,
      isOffline,
      offlineCache,
      getTrackProviders,
      activeProviderId,
      showTranslatedLyrics,
      showRomanizedLyrics,
      translateLyricsForTrack,
      romanizeLyricsForTrack,
      appendActivityLog,
    ]
  );

  // Auto-load real lyrics & enrich missing BPM whenever active track changes
  const lastFetchedLyricsTrackId = useRef<string>('');
  useEffect(() => {
    if (!currentTrack) return;

    setPlaybackDuration(currentTrack.duration || 210);

    if (currentTrack.bpm === null && !isOffline) {
      const targetId = currentTrack.id;
      const streamUrl = currentTrack.streamUrl;
      const applyBpm = (bpmVal: number) => {
        setDynamicTracks((prev) =>
          prev.map((t) => (t.id === targetId ? { ...t, bpm: bpmVal } : t))
        );
        setTrendingTracks((prev) =>
          prev.map((t) => (t.id === targetId ? { ...t, bpm: bpmVal } : t))
        );
      };

      (async () => {
        if (targetId.startsWith('dz-')) {
          try {
            const r = await fetch(`/api/track/${encodeURIComponent(targetId)}`);
            if (r.ok) {
              const d = (await r.json()) as { bpm?: number | null };
              if (typeof d.bpm === 'number' && d.bpm > 0) {
                applyBpm(d.bpm);
                return;
              }
            }
          } catch {
            // fall through
          }
        }
        if (streamUrl) {
          const measured = await detectRealBpmFromStream(streamUrl);
          if (measured) applyBpm(measured);
        }
      })();
    }

    if (lastFetchedLyricsTrackId.current === currentTrack.id) return;
    lastFetchedLyricsTrackId.current = currentTrack.id;

    const localMatch = localFolderTracks.find((item) => item.id === currentTrack.id);
    if (localMatch && localMatch.lyrics.length > 0) {
      setLyricsMap((prev) => ({ ...prev, [currentTrack.id]: localMatch.lyrics }));
      setLyricsStatus('synced');
      setLyricMatches([
        {
          id: `local-${currentTrack.id}`,
          providerNickname: localMatch.hasLrcFile ? 'Local .LRC' : 'Local JSON',
          format: localMatch.hasWordTimings ? 'wbw' : 'lbl',
          status: 'synced',
          hasWordTimings: localMatch.hasWordTimings,
          lines: localMatch.lyrics,
        },
      ]);
      setLyricMatchIndex(1);
      setLyricMatchTotal(1);
      if (showTranslatedLyrics) {
        void translateLyricsForTrack(currentTrack.id, localMatch.lyrics);
      }
      if (showRomanizedLyrics) {
        void romanizeLyricsForTrack(currentTrack.id, localMatch.lyrics);
      }
      return;
    }

    const cached = offlineCache[currentTrack.id];
    if (cached && cached.lyrics.length > 0) {
      setLyricsMap((prev) => ({ ...prev, [currentTrack.id]: cached.lyrics }));
      setLyricsStatus('synced');
      setLyricMatches([
        {
          id: `cached-${currentTrack.id}`,
          providerNickname: cached.providerNickname,
          format: cached.format,
          status: 'synced',
          lines: cached.lyrics,
        },
      ]);
      setLyricMatchIndex(1);
      setLyricMatchTotal(1);
      if (showTranslatedLyrics) {
        void translateLyricsForTrack(currentTrack.id, cached.lyrics);
      }
      if (showRomanizedLyrics) {
        void romanizeLyricsForTrack(currentTrack.id, cached.lyrics);
      }
      return;
    }

    void refetchLyrics(currentTrack.id);
  }, [
    currentTrack,
    isOffline,
    localFolderTracks,
    offlineCache,
    refetchLyrics,
    showTranslatedLyrics,
    showRomanizedLyrics,
    translateLyricsForTrack,
    romanizeLyricsForTrack,
  ]);

  // Trigger translation / romanization immediately if toggled ON or missing lines exist
  useEffect(() => {
    if (!currentTrack || !lyricsMap[currentTrack.id]?.length) return;
    const lines = lyricsMap[currentTrack.id];
    if (showTranslatedLyrics) {
      const translatable = lines.filter((l) => !l.isPause && /[^\x00-\x7F]/.test(l.text));
      const translated = translatable.filter((l) => Boolean(l.translation?.trim()));
      if (translatable.length > 0 && translated.length < Math.floor(translatable.length * 0.85)) {
        void translateLyricsForTrack(currentTrack.id, lines);
      }
    }
    if (showRomanizedLyrics) {
      void romanizeLyricsForTrack(currentTrack.id, lines);
    }
  }, [
    showTranslatedLyrics,
    showRomanizedLyrics,
    currentTrack,
    lyricsMap,
    translateLyricsForTrack,
    romanizeLyricsForTrack,
  ]);

  const currentLyrics = useMemo(() => {
    if (!currentTrack) return [];
    const list = lyricsMap[currentTrack.id];
    if (!list || list.length === 0) return [];
    return [...list].sort((a, b) => a.time - b.time);
  }, [lyricsMap, currentTrack]);

  // Apply Dark Mode & Theme Attribute
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', themeId);
    if (themeId === 'daylight' || !darkMode) {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
  }, [themeId, darkMode]);

  // Apply Custom Global Font + Song-Reactive Typography
  useEffect(() => {
    const root = document.documentElement;
    const stacks = getAppFontStacks(appFontId);
    root.style.setProperty('--font-display', stacks.displayStack);
    root.style.setProperty('--font-body', stacks.bodyStack);
    if (autoSongEffects && currentTrack) {
      const songProfile = getSongFontProfile(currentTrack);
      root.style.setProperty('--font-lyrics', songProfile.fontFamily);
    } else {
      root.style.setProperty('--font-lyrics', stacks.displayStack);
    }
  }, [appFontId, autoSongEffects, currentTrack]);

  // App Reacts to Album Cover Colors (Theme Primary, Secondary, Outline, Container & Glow)
  useEffect(() => {
    const root = document.documentElement;
    if (!adaptiveAlbumColor || !currentTrack) {
      root.style.removeProperty('--theme-primary');
      root.style.removeProperty('--theme-secondary');
      root.style.removeProperty('--theme-on-primary');
      root.style.removeProperty('--theme-outline');
      root.style.removeProperty('--theme-primary-container');
      root.style.setProperty('--adaptive-primary', '#e2e8f0');
      root.style.setProperty('--adaptive-secondary', '#94a3b8');
      root.style.setProperty('--adaptive-glow-1', 'rgba(203, 213, 225, 0.14)');
      root.style.setProperty('--adaptive-glow-2', 'rgba(148, 163, 184, 0.10)');
      root.style.setProperty('--adaptive-tint-bg', 'rgba(12, 14, 20, 0.94)');
      return;
    }

    let cancelled = false;
    void extractAlbumPalette(
      currentTrack.artworkUrl,
      currentTrack.dominantColor,
      currentTrack.secondaryColor
    ).then((palette) => {
      if (cancelled) return;
      root.style.setProperty('--theme-primary', palette.primary);
      root.style.setProperty('--theme-secondary', palette.secondary);
      root.style.setProperty('--theme-on-primary', palette.onPrimary);
      root.style.setProperty('--theme-outline', palette.outline);
      root.style.setProperty('--theme-primary-container', palette.glow1);
      root.style.setProperty('--adaptive-primary', palette.primary);
      root.style.setProperty('--adaptive-secondary', palette.secondary);
      root.style.setProperty('--adaptive-glow-1', palette.glow1);
      root.style.setProperty('--adaptive-glow-2', palette.glow2);
      root.style.setProperty('--adaptive-tint-bg', palette.tintBg);
    });
    return () => {
      cancelled = true;
    };
  }, [
    currentTrack?.id,
    currentTrack?.artworkUrl,
    currentTrack?.dominantColor,
    currentTrack?.secondaryColor,
    adaptiveAlbumColor,
    themeId,
    darkMode,
  ]);

  // Performance Mode & Battery Saver HTML attributes
  useEffect(() => {
    const nav = navigator as unknown as {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener: (e: string, cb: () => void) => void;
      }>;
    };
    if (nav.getBattery) {
      nav
        .getBattery()
        .then((bat) => {
          const check = () => setOsBatterySaverActive(!bat.charging && bat.level <= 0.25);
          check();
          bat.addEventListener('levelchange', check);
          bat.addEventListener('chargingchange', check);
        })
        .catch(() => {});
    }
  }, []);

  const batterySaverActive =
    batteryMode === 'always' || (batteryMode === 'auto' && osBatterySaverActive);

  useEffect(() => {
    const root = document.documentElement;
    if (batterySaverActive) {
      root.setAttribute('data-battery-saver', 'true');
    } else {
      root.removeAttribute('data-battery-saver');
    }
  }, [batterySaverActive]);

  useEffect(() => {
    const root = document.documentElement;
    if (performanceMode) {
      root.setAttribute('data-performance-mode', 'true');
    } else {
      root.removeAttribute('data-performance-mode');
    }
  }, [performanceMode]);

  // Apply /noescape root class, sudden static burst scheduler, click jolts & secret /escape or 5x Escape listener
  useEffect(() => {
    const root = document.documentElement;
    if (noEscapeActive) {
      root.classList.add('no-escape-mode');
      root.setAttribute('data-no-escape', 'true');
    } else {
      root.classList.remove('no-escape-mode');
      root.removeAttribute('data-no-escape');
      root.removeAttribute('data-noescape-burst');
    }
  }, [noEscapeActive]);

  useEffect(() => {
    const root = document.documentElement;
    if (noEscapeActive && noEscapeStaticBurst) {
      root.setAttribute('data-noescape-burst', 'true');
    } else {
      root.removeAttribute('data-noescape-burst');
    }
  }, [noEscapeActive, noEscapeStaticBurst]);

  useEffect(() => {
    if (!noEscapeActive) return;

    let cancelled = false;
    let burstScheduleTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNextStaticBurst = () => {
      if (cancelled) return;
      const delayMs = 2600 + Math.floor(Math.random() * 4400);
      burstScheduleTimer = setTimeout(() => {
        if (cancelled) return;
        triggerNoEscapeStaticBurst('burst');
        scheduleNextStaticBurst();
      }, delayMs);
    };
    scheduleNextStaticBurst();

    const tickInterval = setInterval(() => {
      setNoEscapeGlitchTick((prev) => (prev + 1) % 10000);
    }, 850);

    const onPointerDown = () => {
      unlockStaticAudioContext();
      if (Math.random() < 0.6) {
        triggerNoEscapeStaticBurst('micro');
      } else {
        setNoEscapeGlitchTick((prev) => (prev + 1) % 10000);
      }
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      cancelled = true;
      if (burstScheduleTimer) clearTimeout(burstScheduleTimer);
      clearInterval(tickInterval);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [noEscapeActive, triggerNoEscapeStaticBurst]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (noEscapeActive && !noEscapeExitPending) {
        unlockStaticAudioContext();
        if (e.key === 'Enter') {
          const now = Date.now();
          const recent = enterPressTimesRef.current.filter((ts) => now - ts < 2800);
          recent.push(now);
          enterPressTimesRef.current = recent;
          if (recent.length >= 5) {
            enterPressTimesRef.current = [];
            e.preventDefault();
            deactivateNoEscape();
            return;
          }
        }
        if (e.key === 'Escape') {
          const now = Date.now();
          const recent = escapePressTimesRef.current.filter((ts) => now - ts < 2800);
          recent.push(now);
          escapePressTimesRef.current = recent;
          if (recent.length >= 5) {
            escapePressTimesRef.current = [];
            deactivateNoEscape();
            return;
          }
        }
      }

      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const nextBuf = `${keySequenceBufferRef.current}${e.key.toLowerCase()}`.slice(-16);
        keySequenceBufferRef.current = nextBuf;
        if (noEscapeActive && !noEscapeExitPending && nextBuf.endsWith('/escape')) {
          keySequenceBufferRef.current = '';
          deactivateNoEscape();
        } else if (!noEscapeActive && nextBuf.endsWith('/noescape')) {
          keySequenceBufferRef.current = '';
          activateNoEscape();
        } else if (nextBuf.endsWith('/void')) {
          keySequenceBufferRef.current = '';
          setActiveView('void');
        } else if (nextBuf.endsWith('/echo')) {
          keySequenceBufferRef.current = '';
          setActiveView('echo');
        } else if (nextBuf.endsWith('/confession')) {
          keySequenceBufferRef.current = '';
          setActiveView('confession');
        }
      }
    };

    window.addEventListener('keydown', onGlobalKey, true);
    return () => window.removeEventListener('keydown', onGlobalKey, true);
  }, [noEscapeActive, noEscapeExitPending, activateNoEscape, deactivateNoEscape, setActiveView]);

  // Local persistence (tracks, exact currentTrackMeta, playbackPosition, queueTracksMeta, preferences)
  const persistLocalSnapshot = useCallback(() => {
    try {
      const activeTrack =
        tracks.find((t) => t.id === currentTrackId) ||
        (saved?.currentTrackMeta?.id === currentTrackId ? (saved.currentTrackMeta as Track) : null);
      const qMeta = queueOrder
        .slice(0, 60)
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));

      localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify({
          isGuest,
          hasCompletedSetup,
          devicePairingCode,
          authUser,
          profileAvatarUrl,
          hoProfile,
          country,
          performanceMode,
          autoplaySimilar,
          lyricOffset,
          activeView:
            activeView === 'privacy' ||
            activeView === 'terms' ||
            activeView === 'changelogs' ||
            activeView === 'usageofweb' ||
            activeView === 'void' ||
            activeView === 'echo' ||
            activeView === 'confession' ||
            activeView === 'notfound' ||
            activeView === 'music' ||
            activeView === 'album' ||
            activeView === 'playlist' ||
            activeView === 'search'
              ? 'home'
              : activeView,
          currentTrackId,
          playbackRate,
          currentTrackMeta: activeTrack || undefined,
          playbackPosition: Number((currentTimeRef.current || 0).toFixed(1)),
          queueOrder: queueOrder.slice(0, 80),
          queueTracksMeta: qMeta,
          dynamicTracks: dynamicTracks.slice(-40),
          playHistory: playHistory.slice(0, 20),
          knownArtists: knownArtists.slice(0, 20),
          playlists,
          likedTrackIds,
          dislikedTrackIds,
          followedArtistIds,
          recentSearches: recentSearches.slice(0, 20),
          lastSearch: {
            query: lastSearchQuery,
            source: searchSource,
            results: searchResults.slice(0, 20),
            lyricMatches: searchLyricMatches.slice(0, 12),
            artists: searchArtists.slice(0, 8),
            albums: searchAlbums.slice(0, 8),
            playlists: searchPlaylists.slice(0, 8),
          },
          lyricsFormat,
          showTranslatedLyrics,
          showRomanizedLyrics,
          providers,
          trackProviderOverrides,
          audioProfile,
          themeId,
          appFontId,
          autoSongEffects,
          darkMode,
          adaptiveAlbumColor,
          batteryMode,
          activityLogs: activityLogs.slice(0, 50),
        })
      );
    } catch {
      // ignore storage quota
    }
  }, [
    tracks,
    saved,
    isGuest,
    hasCompletedSetup,
    devicePairingCode,
    authUser,
    profileAvatarUrl,
    hoProfile,
    country,
    performanceMode,
    autoplaySimilar,
    lyricOffset,
    activeView,
    currentTrackId,
    playbackRate,
    queueOrder,
    dynamicTracks,
    playHistory,
    knownArtists,
    playlists,
    likedTrackIds,
    dislikedTrackIds,
    followedArtistIds,
    recentSearches,
    lastSearchQuery,
    searchSource,
    searchResults,
    searchLyricMatches,
    searchArtists,
    searchAlbums,
    searchPlaylists,
    lyricsFormat,
    showTranslatedLyrics,
    showRomanizedLyrics,
    providers,
    trackProviderOverrides,
    audioProfile,
    themeId,
    appFontId,
    autoSongEffects,
    darkMode,
    adaptiveAlbumColor,
    batteryMode,
    activityLogs,
  ]);

  useEffect(() => {
    persistLocalSnapshot();
  }, [persistLocalSnapshot, isPlaying]);

  useEffect(() => {
    if (!isPlaying) return;
    const t = window.setInterval(persistLocalSnapshot, 3000);
    return () => window.clearInterval(t);
  }, [isPlaying, persistLocalSnapshot]);

  useEffect(() => {
    const onUnload = () => persistLocalSnapshot();
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [persistLocalSnapshot]);

  const setAudioProfile = useCallback(
    (profile: AudioProfileId) => {
      setAudioProfileState(profile);
      audioEngine.setAudioProfile(profile);
      if (connectedNearbyDevice) {
        lockRemoteField('audioProfile');
        void sendNearbyCommand({ type: 'setAudioProfile', audioProfile: profile });
      }
    },
    [connectedNearbyDevice, lockRemoteField, sendNearbyCommand]
  );

  const setLyricsFormat = useCallback(
    (fmt: LyricsFormat) => {
      setLyricsFormatState(fmt);
      if (connectedNearbyDevice) {
        lockRemoteField('lyricsFormat');
        void sendNearbyCommand({ type: 'setLyricsFormat', lyricsFormat: fmt });
      }
    },
    [connectedNearbyDevice, lockRemoteField, sendNearbyCommand]
  );

  const setShowTranslatedLyrics = useCallback(
    (val: boolean) => {
      setShowTranslatedLyricsState(val);
      if (connectedNearbyDevice) {
        lockRemoteField('showTranslatedLyrics');
        void sendNearbyCommand({ type: 'setShowTranslatedLyrics', enabled: val });
      }
    },
    [connectedNearbyDevice, lockRemoteField, sendNearbyCommand]
  );

  const setShowRomanizedLyrics = useCallback(
    (val: boolean) => {
      setShowRomanizedLyricsState(val);
      if (connectedNearbyDevice) {
        lockRemoteField('showRomanizedLyrics');
        void sendNearbyCommand({ type: 'setShowRomanizedLyrics', enabled: val });
      }
    },
    [connectedNearbyDevice, lockRemoteField, sendNearbyCommand]
  );

  // Playback Actions
  const playRequestSeqRef = useRef(0);
  const failedYtByTrackRef = useRef<Record<string, string[]>>({});
  const playTrack = useCallback(
    (trackOrId: Track | string, startTime = 0) => {
      const target =
        typeof trackOrId === 'string'
          ? tracks.find((t) => t.id === trackOrId) || offlineCache[trackOrId]?.track || null
          : trackOrId;
      if (!target) return;

      if (!connectedNearbyDevice) {
        audioEngine.warmup();
      }

      const seq = ++playRequestSeqRef.current;
      registerTracks([target], false);
      setCurrentTrackId(target.id);
      setCurrentTime(startTime);
      setWorkerTime(startTime);
      setPlaybackDuration(target.duration || 180);
      setIsPlaying(true);

      setPlayHistory((prev) => [target, ...prev.filter((t) => t.id !== target.id)].slice(0, 18));
      appendActivityLog(
        'Played Live Track',
        target.title,
        `${target.artist}${target.bpm ? ` · ${target.bpm} BPM` : ''}`
      );

      const dispatchAudio = (playable: Track) => {
        if (connectedNearbyDevice) {
          audioEngine.pause();
          lockRemoteField('track', 2200);
          lockRemoteField('playing', 1800);
          lockRemoteField('time', 1800);
          timingWorkerRef.current?.postMessage({
            type: 'sync',
            time: startTime,
            duration: playable.duration || 180,
            isPlaying: true,
            playbackRate: playbackRateRef.current,
          });
          void sendNearbyCommand({ type: 'playTrack', track: playable, time: startTime }).then((ok) => {
            if (ok) {
              showToast(`Playing "${playable.title}" on ${connectedNearbyDevice.name}`);
            }
          });
          return;
        }
        timingWorkerRef.current?.postMessage({
          type: 'sync',
          time: startTime,
          duration: playable.duration || 180,
          isPlaying: true,
          playbackRate: playbackRateRef.current,
        });
        void audioEngine.playTrack(playable, startTime, true);
      };

      if (
        target.youtubeVideoId ||
        target.isLocalFile ||
        target.id.startsWith('local:') ||
        isOffline ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        dispatchAudio(target);
        return;
      }

      (async () => {
        try {
          const params = new URLSearchParams({
            title: target.title,
            artist: target.artist,
            duration: String(target.duration || 0),
          });
          const res = await fetch(`/api/youtube/resolve?${params.toString()}`);
          if (seq !== playRequestSeqRef.current) return;
          if (res.ok) {
            const data = (await res.json()) as {
              ok: boolean;
              youtubeVideoId?: string;
              duration?: number;
              durationFormatted?: string;
            };
            if (data.ok && data.youtubeVideoId) {
              const fullDur =
                data.duration && data.duration >= 55 ? data.duration : target.duration;
              const resolvedTrack: Track = {
                ...target,
                youtubeVideoId: data.youtubeVideoId,
                duration: fullDur,
                durationFormatted: data.durationFormatted || target.durationFormatted,
              };
              registerTracks([resolvedTrack], false);
              setTrendingTracks((prev) =>
                prev.map((t) => (t.id === target.id ? resolvedTrack : t))
              );
              setPlaybackDuration(fullDur || 180);
              dispatchAudio(resolvedTrack);
              return;
            }
          }
        } catch {
          // fallback below
        }
        if (seq !== playRequestSeqRef.current) return;
        dispatchAudio(target);
      })();
    },
    [
      tracks,
      offlineCache,
      isOffline,
      registerTracks,
      appendActivityLog,
      connectedNearbyDevice,
      isPhoneDevice,
      sendNearbyCommand,
      showToast,
    ]
  );

  // Similarity-based nextTrack (never blind Country Top Songs dump)
  const nextTrack = useCallback(() => {
    if (!currentTrack) return;

    if (connectedNearbyDevice) {
      lockRemoteField('track', 1600);
      lockRemoteField('playing', 1500);
      lockRemoteField('time', 1500);
      void sendNearbyCommand({ type: 'nextTrack' });
      return;
    }

    if (!shuffle && queue.length > 0 && repeat !== 'off') {
      playTrack(queue[0], 0);
      return;
    }

    const recentIds = new Set(playHistory.slice(0, 4).map((t) => t.id));
    const offlineIds = isOffline ? new Set(Object.keys(offlineCache)) : null;

    const candidates = tracks.filter((t) => {
      if (t.id === currentTrack.id) return false;
      if (offlineIds && !offlineIds.has(t.id)) return false;
      return true;
    });

    const scored = candidates
      .map((cand) => {
        let score = Math.random() * 14;
        if (cand.artist.toLowerCase() === currentTrack.artist.toLowerCase()) score += 36;
        if (
          currentTrack.genre &&
          cand.genre &&
          cand.genre.toLowerCase() === currentTrack.genre.toLowerCase()
        ) {
          score += 28;
        }
        if (currentTrack.bpm && cand.bpm) {
          const diff = Math.abs(currentTrack.bpm - cand.bpm);
          if (diff <= 14) score += 24;
          else if (diff <= 28) score += 12;
        }
        if (recentIds.has(cand.id)) score -= 22;
        return { cand, score };
      })
      .sort((a, b) => b.score - a.score);

    const bestLocal = scored[0]?.cand;
    if (bestLocal && scored[0].score >= 22) {
      playTrack(bestLocal, 0);
      return;
    }

    if (autoplaySimilar && !isOffline) {
      const params = new URLSearchParams({
        title: currentTrack.title,
        artist: currentTrack.artist,
        ...(currentTrack.genre ? { genre: currentTrack.genre } : {}),
      });
      fetch(`/api/similar?${params.toString()}`)
        .then(async (r) => (r.ok ? ((await r.json()) as { tracks?: Track[] }) : null))
        .then((data) => {
          const sim = (data?.tracks || []).filter((t) => t.id !== currentTrack.id && !recentIds.has(t.id));
          if (sim.length > 0) {
            registerTracks(sim, false);
            const pick = sim[Math.floor(Math.random() * Math.min(3, sim.length))];
            playTrack(pick, 0);
          } else if (bestLocal) {
            playTrack(bestLocal, 0);
          }
        })
        .catch(() => {
          if (bestLocal) playTrack(bestLocal, 0);
        });
      return;
    }

    if (bestLocal) playTrack(bestLocal, 0);
  }, [
    currentTrack,
    shuffle,
    queue,
    repeat,
    playHistory,
    isOffline,
    offlineCache,
    tracks,
    autoplaySimilar,
    registerTracks,
    playTrack,
    connectedNearbyDevice,
    lockRemoteField,
    sendNearbyCommand,
  ]);

  const prevTrack = useCallback(() => {
    if (!currentTrack) return;
    if (connectedNearbyDevice) {
      lockRemoteField('track', 1600);
      lockRemoteField('time', 1500);
      void sendNearbyCommand({ type: 'prevTrack' });
      return;
    }
    if (currentTime > 4) {
      audioEngine.seekTo(0);
      setCurrentTime(0);
      setWorkerTime(0);
      return;
    }
    const prev = playHistory[1] || queue[queue.length - 1];
    if (prev) {
      playTrack(prev, 0);
    }
  }, [currentTrack, currentTime, playHistory, queue, playTrack, connectedNearbyDevice, lockRemoteField, sendNearbyCommand]);

  // Bind Audio Engine Callbacks + Feed Web Worker
  useEffect(() => {
    audioEngine.setCallbacks({
      onTimeUpdate: (cur, dur, playingState) => {
        setCurrentTime(Number(cur.toFixed(2)));
        if (dur > 0) {
          setPlaybackDuration(Number(dur.toFixed(2)));
        }
        timingWorkerRef.current?.postMessage({
          type: 'sync',
          time: cur,
          duration: dur || 180,
          isPlaying: playingState,
          playbackRate: playbackRateRef.current,
        });
      },
      onStateChange: (playing) => {
        setIsPlaying(playing);
        timingWorkerRef.current?.postMessage({
          type: 'sync',
          time: currentTime,
          duration: playbackDuration || 180,
          isPlaying: playing,
          playbackRate: playbackRateRef.current,
        });
      },
      onEnded: () => {
        timingWorkerRef.current?.postMessage({ type: 'stop' });
        if (repeat === 'one' && currentTrack) {
          audioEngine.seekTo(0);
          void audioEngine.resume();
        } else if (repeat === 'all' || queue.length > 0 || autoplaySimilar) {
          nextTrack();
        } else {
          setIsPlaying(false);
        }
      },
      onError: (msg) => {
        showToast(msg);
      },
      onFallbackNeeded: async (failedTrack, failedVideoId) => {
        const prevFailed = failedYtByTrackRef.current[failedTrack.id] || [];
        const excludeList = failedVideoId
          ? Array.from(new Set([...prevFailed, failedVideoId]))
          : prevFailed;
        failedYtByTrackRef.current[failedTrack.id] = excludeList;
        if (excludeList.length > 3) return false;

        try {
          const params = new URLSearchParams({
            title: failedTrack.title,
            artist: failedTrack.artist,
            duration: String(failedTrack.duration || 0),
            exclude: excludeList.join(','),
          });
          const res = await fetch(`/api/youtube/resolve?${params.toString()}`);
          if (!res.ok) return false;
          const data = (await res.json()) as {
            ok: boolean;
            youtubeVideoId?: string;
            duration?: number;
            durationFormatted?: string;
          };
          if (data.ok && data.youtubeVideoId && !excludeList.includes(data.youtubeVideoId)) {
            const altTrack: Track = {
              ...failedTrack,
              youtubeVideoId: data.youtubeVideoId,
              duration: data.duration && data.duration >= 55 ? data.duration : failedTrack.duration,
              durationFormatted: data.durationFormatted || failedTrack.durationFormatted,
            };
            registerTracks([altTrack], false);
            await audioEngine.playTrack(altTrack, 0, true);
            return true;
          }
        } catch {
          // fall through to streamUrl fallback inside audioEngine
        }
        return false;
      },
    });
  }, [repeat, currentTrack, queue.length, autoplaySimilar, nextTrack, showToast, currentTime, playbackDuration, registerTracks]);

  // Ref snapshot for zero-stale-closure Nearby Receiver & Remote Sync
  const receiverStateSnapshotRef = useRef<() => NearbyRemoteStateSnapshot>(() => ({
    currentTrack: null,
    isPlaying: false,
    currentTime: 0,
    playbackDuration: 0,
    volume: 0.75,
    isMuted: false,
    playbackRate: 1,
    shuffle: false,
    repeat: 'all',
    audioProfile: 'flat',
    lyricsFormat: 'lbl',
    lyricOffset: -1.0,
    showTranslatedLyrics: true,
    showRomanizedLyrics: true,
    activeProviderId: 'unison',
    lyricMatchIndex: 1,
    lyricMatchTotal: 0,
    autoSongEffects: true,
    adaptiveAlbumColor: true,
    likedTrackIds: [],
    queueTracks: [],
    updatedAtMs: Date.now(),
  }));

  receiverStateSnapshotRef.current = () => ({
    currentTrack: currentTrack ? (sanitizeTrackForCloud(currentTrack) as unknown as Track) : null,
    isPlaying,
    currentTime: Number((currentTimeRef.current || 0).toFixed(2)),
    playbackDuration,
    volume,
    isMuted,
    playbackRate,
    shuffle,
    repeat,
    audioProfile,
    lyricsFormat,
    lyricOffset,
    showTranslatedLyrics,
    showRomanizedLyrics,
    activeProviderId,
    lyricMatchIndex,
    lyricMatchTotal,
    autoSongEffects,
    adaptiveAlbumColor,
    likedTrackIds: likedTrackIds.slice(0, 120),
    queueTracks: queue.slice(0, 35).map((qt) => sanitizeTrackForCloud(qt) as unknown as Track),
    updatedAtMs: Date.now(),
  });

  const receiverExecRef = useRef<(cmd: NearbyRemoteCommandPayload) => void>(() => {});

  const applyRemoteSnapshotToController = useCallback(
    (snap: NearbyRemoteStateSnapshot | null | undefined) => {
      if (!snap) return;
      if (snap.currentTrack && snap.currentTrack.id) {
        registerTracks([snap.currentTrack], false);
      }
      if (Array.isArray(snap.queueTracks) && snap.queueTracks.length > 0) {
        registerTracks(snap.queueTracks, false);
      }
      if (!isRemoteFieldLocked('track')) {
        if (snap.currentTrack?.id && snap.currentTrack.id !== currentTrackIdRef.current) {
          setCurrentTrackId(snap.currentTrack.id);
        }
        if (typeof snap.playbackDuration === 'number' && snap.playbackDuration > 0) {
          setPlaybackDuration(snap.playbackDuration);
        }
      }
      if (!isRemoteFieldLocked('playing') && typeof snap.isPlaying === 'boolean') {
        setIsPlaying(snap.isPlaying);
      }
      if (!isRemoteFieldLocked('time') && typeof snap.currentTime === 'number') {
        const curDiff = Math.abs((currentTimeRef.current || 0) - snap.currentTime);
        if (curDiff > 1.35 || !snap.isPlaying) {
          setCurrentTime(snap.currentTime);
          setWorkerTime(snap.currentTime);
          timingWorkerRef.current?.postMessage({
            type: 'sync',
            time: snap.currentTime,
            duration: snap.playbackDuration || 180,
            isPlaying: Boolean(snap.isPlaying),
            playbackRate:
              typeof snap.playbackRate === 'number' ? snap.playbackRate : playbackRateRef.current,
          });
        }
      }
      if (!isRemoteFieldLocked('volume') && typeof snap.volume === 'number') {
        setVolumeState(snap.volume);
      }
      if (!isRemoteFieldLocked('muted') && typeof snap.isMuted === 'boolean') {
        setIsMuted(snap.isMuted);
      }
      if (!isRemoteFieldLocked('playbackRate') && typeof snap.playbackRate === 'number') {
        setPlaybackRateState(Math.max(0.5, Math.min(2, snap.playbackRate)));
      }
      if (!isRemoteFieldLocked('shuffle') && typeof snap.shuffle === 'boolean') {
        setShuffle(snap.shuffle);
      }
      if (!isRemoteFieldLocked('repeat') && snap.repeat) {
        setRepeat(snap.repeat);
      }
      if (!isRemoteFieldLocked('audioProfile') && snap.audioProfile) {
        setAudioProfileState(snap.audioProfile);
      }
      if (!isRemoteFieldLocked('lyricsFormat') && snap.lyricsFormat) {
        setLyricsFormatState(snap.lyricsFormat);
      }
      if (!isRemoteFieldLocked('lyricOffset') && typeof snap.lyricOffset === 'number') {
        setLyricOffset(snap.lyricOffset);
      }
      if (
        !isRemoteFieldLocked('showTranslatedLyrics') &&
        typeof snap.showTranslatedLyrics === 'boolean'
      ) {
        setShowTranslatedLyricsState(snap.showTranslatedLyrics);
      }
      if (
        !isRemoteFieldLocked('showRomanizedLyrics') &&
        typeof snap.showRomanizedLyrics === 'boolean'
      ) {
        setShowRomanizedLyricsState(snap.showRomanizedLyrics);
      }
      if (!isRemoteFieldLocked('activeProviderId') && snap.activeProviderId) {
        setActiveProviderId(snap.activeProviderId);
      }
      if (typeof snap.lyricMatchIndex === 'number') {
        setLyricMatchIndex(snap.lyricMatchIndex);
      }
      if (typeof snap.lyricMatchTotal === 'number') {
        setLyricMatchTotal(snap.lyricMatchTotal);
      }
      if (typeof snap.autoSongEffects === 'boolean') {
        setAutoSongEffects(snap.autoSongEffects);
      }
      if (typeof snap.adaptiveAlbumColor === 'boolean') {
        setAdaptiveAlbumColor(snap.adaptiveAlbumColor);
      }
      if (!isRemoteFieldLocked('liked') && Array.isArray(snap.likedTrackIds)) {
        setLikedTrackIds(snap.likedTrackIds);
      }
      if (!isRemoteFieldLocked('queue') && Array.isArray(snap.queueTracks)) {
        const curId = snap.currentTrack?.id;
        const nextIds = [
          ...(curId ? [curId] : []),
          ...snap.queueTracks.map((qt) => qt.id).filter((id) => id !== curId),
        ];
        if (nextIds.length > 0) {
          setQueueOrder(nextIds);
        }
      }
    },
    [isRemoteFieldLocked, registerTracks]
  );

  // Desktop / TV registration, state broadcast & full command polling for Nearby Mirroring
  useEffect(() => {
    if (isPhoneDevice || isOffline) return;
    let alive = true;
    const ua = navigator.userAgent || '';
    const isTv =
      /Tizen|Web0S|SmartTV|Android TV|GoogleTV|BRAVIA|AppleTV|CrKey|Roku|AFT|FireTV|Large/i.test(ua) ||
      window.innerWidth >= 1440;
    const deviceLabel = isTv ? 'Raarkk TV Stage' : 'Raarkk Desktop PC';
    const TAB_STORAGE_KEY = 'raarkk_nearby_tab_v1';

    if (!nearbyDeviceIdRef.current) {
      try {
        const storedTab = sessionStorage.getItem(TAB_STORAGE_KEY);
        if (storedTab) {
          const parsed = JSON.parse(storedTab) as { deviceId?: string; deviceSecret?: string };
          if (parsed.deviceId && parsed.deviceSecret) {
            nearbyDeviceIdRef.current = parsed.deviceId;
            nearbyDeviceSecretRef.current = parsed.deviceSecret;
          }
        }
      } catch {
        // ignore sessionStorage error
      }
    }

    const persistTabIdentity = (deviceId: string, deviceSecret: string) => {
      try {
        sessionStorage.setItem(TAB_STORAGE_KEY, JSON.stringify({ deviceId, deviceSecret }));
      } catch {
        // ignore
      }
    };

    const clearTabIdentity = () => {
      nearbyDeviceIdRef.current = '';
      nearbyDeviceSecretRef.current = '';
      try {
        sessionStorage.removeItem(TAB_STORAGE_KEY);
      } catch {
        // ignore
      }
    };

    const registerAndPoll = async () => {
      try {
        const snap = receiverStateSnapshotRef.current();
        if (!nearbyDeviceIdRef.current || !nearbyDeviceSecretRef.current) {
          const regRes = await fetch('/api/nearby/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              deviceType: isTv ? 'tv' : 'pc',
              name: deviceLabel,
              isPlaying: snap.isPlaying,
              currentTrackTitle: snap.currentTrack?.title,
              remoteState: snap,
            }),
          });
          if (regRes.ok && alive) {
            const reg = (await regRes.json()) as {
              deviceId: string;
              deviceSecret: string;
              verificationCode: string;
            };
            nearbyDeviceIdRef.current = reg.deviceId;
            nearbyDeviceSecretRef.current = reg.deviceSecret;
            persistTabIdentity(reg.deviceId, reg.deviceSecret);
            setThisDeviceCode(reg.verificationCode || '');
          }
          return;
        }

        const [pollRes, regRes] = await Promise.all([
          fetch(
            `/api/nearby/poll/${encodeURIComponent(nearbyDeviceIdRef.current)}?secret=${encodeURIComponent(nearbyDeviceSecretRef.current)}`
          ),
          fetch('/api/nearby/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              deviceId: nearbyDeviceIdRef.current,
              deviceSecret: nearbyDeviceSecretRef.current,
              deviceType: isTv ? 'tv' : 'pc',
              name: deviceLabel,
              isPlaying: snap.isPlaying,
              currentTrackTitle: snap.currentTrack?.title,
              remoteState: snap,
            }),
          }),
        ]);

        if (!regRes.ok) {
          clearTabIdentity();
          return;
        }
        const reg = (await regRes.json()) as {
          deviceId?: string;
          deviceSecret?: string;
          verificationCode?: string;
        };
        if (reg.deviceId && reg.deviceSecret && alive) {
          nearbyDeviceIdRef.current = reg.deviceId;
          nearbyDeviceSecretRef.current = reg.deviceSecret;
          persistTabIdentity(reg.deviceId, reg.deviceSecret);
          setThisDeviceCode(reg.verificationCode || '');
        }

        if ((pollRes.status === 404 || pollRes.status === 403) && alive) {
          return;
        }

        if (pollRes.ok && alive) {
          const data = (await pollRes.json()) as {
            verificationCode?: string;
            connectedPhone?: { label: string; connectedAtMs: number } | null;
            commands?: NearbyRemoteCommandPayload[];
            events?: Array<{
              id: string;
              type: 'connect_request' | 'phone_connected' | 'phone_disconnected' | 'played' | 'remote_action';
              message: string;
              code?: string;
              trackTitle?: string;
              trackArtist?: string;
              artworkUrl?: string;
            }>;
          };

          setThisDeviceCode(data.verificationCode || '');
          setHasConnectedRemotePhone(Boolean(data.connectedPhone));

          let remotePlayedNoticeShown = false;
          for (const cmd of data.commands || []) {
            if (cmd.type === 'playTrack' && cmd.track) {
              remotePlayedNoticeShown = true;
            }
            receiverExecRef.current(cmd);
          }

          for (const evt of data.events || []) {
            if (evt.type === 'connect_request') {
              showNearbyNotice({
                id: evt.id,
                type: 'connect_request',
                headline: 'Device Wants to Connect?',
                subline: 'Enter this randomized 4-digit code to pair',
                code: evt.code || data.verificationCode,
              });
            } else if (evt.type === 'phone_connected') {
              showNearbyNotice(
                {
                  id: evt.id,
                  type: 'phone_connected',
                  headline: 'Remote Controller Connected',
                  subline: 'Playback, Studio EQ & Lyrics synced live',
                },
                5500
              );
            } else if (evt.type === 'played' && !remotePlayedNoticeShown && evt.trackTitle) {
              showNearbyNotice(
                {
                  id: evt.id,
                  type: 'played',
                  headline: `Played - ${evt.trackTitle} by ${evt.trackArtist || 'Artist'}`,
                  subline: 'Streaming from connected controller',
                  artworkUrl: evt.artworkUrl,
                },
                7500
              );
            } else if (evt.type === 'remote_action') {
              showToast(evt.message);
            } else if (evt.type === 'phone_disconnected') {
              setHasConnectedRemotePhone(false);
              dismissNearbyNotice();
              showToast('Remote controller disconnected');
            }
          }
        }
      } catch {
        // ignore transient poll error
      }
    };

    const handleWake = () => {
      if (document.visibilityState === 'visible') {
        void registerAndPoll();
      }
    };

    void registerAndPoll();
    const timer = setInterval(registerAndPoll, hasConnectedRemotePhone ? 900 : 1800);
    window.addEventListener('focus', handleWake);
    document.addEventListener('visibilitychange', handleWake);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('focus', handleWake);
      document.removeEventListener('visibilitychange', handleWake);
    };
  }, [
    isPhoneDevice,
    isOffline,
    hasConnectedRemotePhone,
    showNearbyNotice,
    dismissNearbyNotice,
    showToast,
  ]);

  // Immediate receiver state push whenever key state mutates (fast 2-way sync)
  useEffect(() => {
    if (isPhoneDevice || isOffline) return;
    if (!nearbyDeviceIdRef.current || !nearbyDeviceSecretRef.current) return;
    const t = window.setTimeout(() => {
      if (!nearbyDeviceIdRef.current || !nearbyDeviceSecretRef.current) return;
      void fetch('/api/nearby/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: nearbyDeviceIdRef.current,
          deviceSecret: nearbyDeviceSecretRef.current,
          remoteState: receiverStateSnapshotRef.current(),
        }),
      }).catch(() => {});
    }, 120);
    return () => window.clearTimeout(t);
  }, [
    isPhoneDevice,
    isOffline,
    currentTrackId,
    isPlaying,
    playbackDuration,
    volume,
    isMuted,
    playbackRate,
    shuffle,
    repeat,
    audioProfile,
    lyricsFormat,
    lyricOffset,
    showTranslatedLyrics,
    showRomanizedLyrics,
    activeProviderId,
    lyricMatchIndex,
    lyricMatchTotal,
    autoSongEffects,
    adaptiveAlbumColor,
    likedTrackIds,
    queueOrder,
  ]);

  // Controller Live Two-Way State Polling (Phone / Controlling Device pulls TV/PC state)
  useEffect(() => {
    if (!connectedNearbyDevice || !connectedNearbyTokenRef.current) return;
    let alive = true;
    const devId = connectedNearbyDevice.deviceId;
    const token = connectedNearbyTokenRef.current;

    const pullState = async () => {
      try {
        const res = await fetch(
          `/api/nearby/remote-state/${encodeURIComponent(devId)}?token=${encodeURIComponent(token)}`
        );
        if (!alive) return;
        if (res.status === 403 || res.status === 404) {
          connectedNearbyTokenRef.current = '';
          setConnectedNearbyDevice(null);
          setShowRemoteHud(false);
          showToast('Nearby device went offline or session ended');
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          device?: NearbyDeviceInfo;
          remoteState?: NearbyRemoteStateSnapshot | null;
        };
        if (data.device) {
          setConnectedNearbyDevice((prev) =>
            prev && prev.deviceId === data.device?.deviceId ? { ...prev, ...data.device } : prev
          );
        }
        if (data.remoteState) {
          applyRemoteSnapshotToController(data.remoteState);
        }
      } catch {
        // ignore transient network error
      }
    };

    triggerRemotePullRef.current = () => {
      void pullState();
    };

    void pullState();
    const timer = window.setInterval(pullState, 900);
    return () => {
      alive = false;
      triggerRemotePullRef.current = () => {};
      window.clearInterval(timer);
    };
  }, [connectedNearbyDevice?.deviceId, applyRemoteSnapshotToController, showToast]);

  const refreshNearbyDevices = useCallback(async () => {
    setNearbyScanning(true);
    try {
      const qs = nearbyDeviceIdRef.current
        ? `?excludeDeviceId=${encodeURIComponent(nearbyDeviceIdRef.current)}`
        : '';
      let list: NearbyDeviceInfo[] = [];
      const res = await fetch(`/api/nearby/list${qs}`);
      if (res.ok) {
        const data = (await res.json()) as { devices?: NearbyDeviceInfo[] };
        list = [...(data.devices || [])];
      }
      // Random phantom unnamed TV/PC receiver signal for Cast secret trigger
      if (Math.random() < 0.42) {
        const phantomType: 'tv' | 'pc' = Math.random() < 0.5 ? 'tv' : 'pc';
        list.push({
          deviceId: 'unnamed-phantom-rx',
          name: '',
          deviceType: phantomType,
          isPlaying: true,
          currentTrackTitle: 'Keep Listening',
          lastSeenMs: Date.now(),
          sameWifi: true,
        });
      }
      setNearbyDevices(list);
    } finally {
      setNearbyScanning(false);
    }
  }, []);

  const generateNearbyCastCode = useCallback(async () => {
    if (isOffline) return;
    try {
      if (!nearbyDeviceIdRef.current || !nearbyDeviceSecretRef.current) {
        const regRes = await fetch('/api/nearby/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceType: 'pc',
            name: 'Raarkk Screen',
            isPlaying: isPlayingRef.current,
          }),
        });
        if (regRes.ok) {
          const reg = (await regRes.json()) as { deviceId: string; deviceSecret: string };
          nearbyDeviceIdRef.current = reg.deviceId;
          nearbyDeviceSecretRef.current = reg.deviceSecret;
        }
      }
      if (!nearbyDeviceIdRef.current || !nearbyDeviceSecretRef.current) return;
      const res = await fetch('/api/nearby/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: nearbyDeviceIdRef.current,
          deviceSecret: nearbyDeviceSecretRef.current,
          action: 'generate',
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; verificationCode?: string };
        setThisDeviceCode(data.verificationCode || '');
        if (data.verificationCode) {
          showToast(`Cast code ${data.verificationCode} generated (valid 3 min)`);
        }
      }
    } catch {
      showToast('Unable to generate Cast code right now');
    }
  }, [isOffline, showToast]);

  const clearNearbyCastCode = useCallback(async () => {
    setThisDeviceCode('');
    if (!nearbyDeviceIdRef.current || !nearbyDeviceSecretRef.current) return;
    try {
      await fetch('/api/nearby/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: nearbyDeviceIdRef.current,
          deviceSecret: nearbyDeviceSecretRef.current,
          action: 'clear',
        }),
      });
    } catch {
      // ignore
    }
  }, []);

  const requestNearbyConnect = useCallback(async (deviceId: string) => {
    try {
      await fetch('/api/nearby/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId,
          phoneLabel: isPhoneDevice ? 'Phone' : 'Raarkk Device',
        }),
      });
    } catch {
      // ignore transient error
    }
  }, [isPhoneDevice]);

  const pairNearbyDevice = useCallback(
    async (deviceId: string, code: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/nearby/pair', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId: deviceId.trim(),
            code: code.trim().toUpperCase(),
            excludeDeviceId: nearbyDeviceIdRef.current || undefined,
          }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          controlToken?: string;
          device?: NearbyDeviceInfo;
          remoteState?: NearbyRemoteStateSnapshot | null;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.controlToken || !data.device) {
          return { ok: false, error: data.error || 'Verification failed' };
        }
        connectedNearbyTokenRef.current = data.controlToken;
        audioEngine.pause();
        setConnectedNearbyDevice(data.device);
        setShowNearbyModal(false);
        setShowRemoteHud(true);
        showToast(`Paired with ${data.device.name}`);

        const receiverHasActivePlayback = Boolean(
          data.remoteState?.currentTrack && (data.remoteState.isPlaying || !currentTrack)
        );

        if (receiverHasActivePlayback && data.remoteState) {
          applyRemoteSnapshotToController(data.remoteState);
        } else if (currentTrack) {
          const headers = { 'Content-Type': 'application/json' };
          void fetch('/api/nearby/command', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              deviceId: data.device.deviceId,
              controlToken: data.controlToken,
              type: 'playTrack',
              track: currentTrack,
              time: currentTime,
            }),
          });
          void fetch('/api/nearby/command', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              deviceId: data.device.deviceId,
              controlToken: data.controlToken,
              type: 'setAudioProfile',
              audioProfile,
            }),
          });
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error connecting to nearby device' };
      }
    },
    [currentTrack, currentTime, audioProfile, applyRemoteSnapshotToController, showToast]
  );

  const disconnectNearbyDevice = useCallback(() => {
    const devId = connectedNearbyDevice?.deviceId;
    const token = connectedNearbyTokenRef.current;
    if (devId && token) {
      void fetch('/api/nearby/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: devId, controlToken: token }),
      }).catch(() => {});
    }
    connectedNearbyTokenRef.current = '';
    setConnectedNearbyDevice(null);
    setShowRemoteHud(false);
    showToast('Disconnected from nearby device');
  }, [connectedNearbyDevice, showToast]);

  const playMix = useCallback(
    (mix: MixCard) => {
      if (mix.tracks.length === 0) return;
      registerTracks(mix.tracks, false);
      const ids = mix.tracks.map((t) => t.id);
      setQueueOrder((prev) => {
        const remaining = prev.filter((id) => !ids.includes(id));
        return [...ids, ...remaining];
      });
      playTrack(mix.tracks[0], 0);
      showToast(`Playing ${mix.title}`);
    },
    [registerTracks, playTrack, showToast]
  );

  const togglePlay = useCallback(() => {
    if (!currentTrack) return;
    if (connectedNearbyDevice) {
      const nextPlaying = !isPlaying;
      lockRemoteField('playing');
      setIsPlaying(nextPlaying);
      timingWorkerRef.current?.postMessage({
        type: 'sync',
        time: currentTimeRef.current,
        duration: playbackDuration || currentTrack.duration || 180,
        isPlaying: nextPlaying,
        playbackRate: playbackRateRef.current,
      });
      void sendNearbyCommand({ type: 'setPlaying', playing: nextPlaying });
      return;
    }
    if (isPlaying) {
      audioEngine.pause();
      setIsPlaying(false);
    } else if (currentTime === 0) {
      void audioEngine.playTrack(currentTrack, 0, true);
      setIsPlaying(true);
    } else {
      void audioEngine.resume();
      setIsPlaying(true);
    }
  }, [currentTrack, isPlaying, currentTime, playbackDuration, connectedNearbyDevice, lockRemoteField, sendNearbyCommand]);

  const seekTo = useCallback(
    (time: number) => {
      const maxDur = playbackDuration || currentTrack?.duration || 180;
      const clamped = Math.max(0, Math.min(maxDur, time));
      setCurrentTime(Number(clamped.toFixed(2)));
      setWorkerTime(Number(clamped.toFixed(2)));
      timingWorkerRef.current?.postMessage({
        type: 'sync',
        time: clamped,
        duration: maxDur,
        isPlaying,
        playbackRate: playbackRateRef.current,
      });
      if (connectedNearbyDevice) {
        lockRemoteField('time');
        void sendNearbyCommand({ type: 'seek', time: clamped });
        return;
      }
      audioEngine.seekTo(clamped);
    },
    [playbackDuration, currentTrack, isPlaying, connectedNearbyDevice, lockRemoteField, sendNearbyCommand]
  );

  const toggleShuffle = useCallback(() => {
    setShuffle((s) => {
      const next = !s;
      showToast(next ? 'Smart similar shuffle enabled' : 'Shuffle disabled');
      if (connectedNearbyDevice) {
        lockRemoteField('shuffle');
        void sendNearbyCommand({ type: 'setShuffle', shuffle: next });
      }
      return next;
    });
  }, [showToast, connectedNearbyDevice, lockRemoteField, sendNearbyCommand]);

  const cycleRepeat = useCallback(() => {
    setRepeat((r) => {
      const next: RepeatMode = r === 'off' ? 'all' : r === 'all' ? 'one' : 'off';
      showToast(
        next === 'one' ? 'Repeat track' : next === 'all' ? 'Repeat queue' : 'Repeat off'
      );
      if (connectedNearbyDevice) {
        lockRemoteField('repeat');
        void sendNearbyCommand({ type: 'setRepeat', repeat: next });
      }
      return next;
    });
  }, [showToast, connectedNearbyDevice, lockRemoteField, sendNearbyCommand]);

  const setVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(1, vol));
      setVolumeState(clamped);
      if (clamped > 0 && isMuted) setIsMuted(false);
      if (connectedNearbyDevice) {
        lockRemoteField('volume');
        if (clamped > 0 && isMuted) lockRemoteField('muted');
        void sendNearbyCommand({ type: 'volume', volume: clamped });
        return;
      }
      audioEngine.setVolume(clamped, clamped === 0);
    },
    [isMuted, connectedNearbyDevice, lockRemoteField, sendNearbyCommand]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((m) => {
      const next = !m;
      if (connectedNearbyDevice) {
        lockRemoteField('muted');
        void sendNearbyCommand({ type: 'setMuted', muted: next });
      } else {
        audioEngine.setVolume(volume, next);
      }
      return next;
    });
  }, [volume, connectedNearbyDevice, lockRemoteField, sendNearbyCommand]);

  const setPlaybackRate = useCallback(
    (rate: number) => {
      const clamped = Number(Math.max(0.5, Math.min(2, Number(rate) || 1)).toFixed(2));
      setPlaybackRateState(clamped);
      audioEngine.setPlaybackRate(clamped);
      timingWorkerRef.current?.postMessage({
        type: 'sync',
        time: currentTimeRef.current,
        duration: playbackDuration || currentTrack?.duration || 180,
        isPlaying: isPlayingRef.current,
        playbackRate: clamped,
      });
      if (connectedNearbyDevice) {
        lockRemoteField('playbackRate');
        void sendNearbyCommand({ type: 'setPlaybackRate', playbackRate: clamped });
      }
    },
    [playbackDuration, currentTrack, connectedNearbyDevice, lockRemoteField, sendNearbyCommand]
  );

  // HO Sign-In Code & Connected Devices helpers
  const refreshConnectedDevices = useCallback(async () => {
    if (isGuest || !authUser || !getRaarkkSessionToken() || isOffline) {
      setConnectedDevices([]);
      return;
    }
    setConnectedDevicesLoading(true);
    try {
      const list = await fetchConnectedDevicesServer();
      setConnectedDevices(list);
    } finally {
      setConnectedDevicesLoading(false);
    }
  }, [isGuest, authUser, isOffline]);

  useEffect(() => {
    void refreshConnectedDevices();
  }, [refreshConnectedDevices]);

  const removeConnectedDevice = useCallback(
    async (deviceId: string): Promise<{ ok: boolean; error?: string }> => {
      if (isOffline) {
        return { ok: false, error: 'Cannot remove connected devices while offline' };
      }
      const res = await removeConnectedDeviceServer(deviceId);
      if (!res.ok) {
        showToast(res.error || 'Could not remove connected device');
        return { ok: false, error: res.error };
      }
      setConnectedDevices(res.devices);
      showToast('Device removed from your Raarkk account');
      appendActivityLog('Device Removed', deviceId, 'Revoked connected device session');
      return { ok: true };
    },
    [isOffline, showToast, appendActivityLog]
  );

  const refreshHoSignInCode = useCallback(async () => {
    try {
      const devMeta = getClientDeviceMeta();
      const res = await fetch('/api/ho/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Raarkk-Device-Id': devMeta.deviceId,
          'X-Raarkk-Device-Name': devMeta.deviceName,
          'X-Raarkk-Device-Type': devMeta.deviceType,
        },
        body: JSON.stringify(devMeta),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { code: string; pollSecret: string };
      setHoSignInCode(data.code);
      hoPollSecretRef.current = data.pollSecret;
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (activeView !== 'onboarding' || !hoSignInCode || !hoPollSecretRef.current) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/ho/poll/${encodeURIComponent(hoSignInCode)}?secret=${encodeURIComponent(hoPollSecretRef.current)}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok: boolean;
          authorized?: boolean;
          sessionToken?: string;
          user?: RaarkkUser;
          cloudProfile?: CloudUserProfilePayload;
          profile?: {
            displayName: string;
            username?: string;
            handle: string;
            themeId: string;
            preferredCountry: string;
            likedTrackIds: string[];
            cloudProfile?: CloudUserProfilePayload;
          };
        };
        if (data.authorized && data.profile) {
          if (data.sessionToken && data.user) {
            setRaarkkSessionToken(data.sessionToken);
            setAuthUser(data.user);
            cloudHydratedRef.current = true;
          }
          setHoProfile({
            displayName: data.profile.displayName,
            username: data.profile.username,
            handle: data.profile.handle,
          });
          setIsGuest(false);
          setHasCompletedSetup(true);
          const mergedCloud = data.cloudProfile || data.profile.cloudProfile;
          if (mergedCloud) {
            applyCloudProfileData(mergedCloud, true);
          } else {
            if (data.profile.themeId) setThemeIdState(data.profile.themeId as ThemeId);
            if (data.profile.preferredCountry) {
              setCountryState(data.profile.preferredCountry as ChartCountryCode);
            }
            if (data.profile.likedTrackIds?.length) {
              setLikedTrackIds(data.profile.likedTrackIds);
            }
          }
          setActiveView('home');
          showToast(`Connected via HO as ${data.profile.displayName}`);
        }
      } catch {
        // ignore poll glitch
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [activeView, hoSignInCode, setActiveView, showToast, applyCloudProfileData]);

  const buildCloudProfilePayload = useCallback(
    (): CloudUserProfilePayload => ({
      originDeviceId: deviceInstanceIdRef.current,
      appThemeId: themeId,
      appFontId,
      darkMode,
      adaptiveAlbumColor,
      autoSongEffects,
      showTranslatedLyrics,
      showRomanizedLyrics,
      lyricsFormat,
      performanceMode,
      autoplaySimilar,
      preferredCountry: country,
      lyricLatencyOffset: lyricOffset,
      batteryMode,
      devicePairingCode,
      handle: userHandle,
      avatarUrl: profileAvatarUrl || '',
      currentTrackId,
      currentTrackMeta: currentTrack
        ? (sanitizeTrackForCloud(currentTrack) as unknown as Track)
        : undefined,
      queueOrder: queueOrder.slice(0, 80),
      queueTracksMeta: queueOrder
        .slice(0, 60)
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t))
        .map(sanitizeTrackForCloud) as unknown as Track[],
      playbackPosition: Number((currentTimeRef.current || 0).toFixed(1)),
      isPlaying,
      shuffle,
      repeat,
      customProviderNames: providers.filter((p) => p.isCustom).map((p) => p.nickname),
      providers: providers.slice(0, 30),
      trackProviderOverrides,
      likedTrackIds: likedTrackIds.slice(0, 250),
      dislikedTrackIds: dislikedTrackIds.slice(0, 250),
      followedArtistIds: followedArtistIds.slice(0, 150),
      playlists: playlists.slice(0, 40).map((pl) => ({
        ...pl,
        tracksMeta: (pl.tracksMeta || []).slice(0, 60).map(sanitizeTrackForCloud) as unknown as Track[],
      })),
      playHistory: playHistory.slice(0, 20).map(sanitizeTrackForCloud) as unknown as Track[],
      recentSearches: recentSearches.slice(0, 20).map((rs) => ({
        ...rs,
        ...(rs.track ? { track: sanitizeTrackForCloud(rs.track) as unknown as Track } : {}),
      })),
      lastSearch: {
        query: lastSearchQuery,
        source: searchSource,
        results: searchResults.slice(0, 20).map(sanitizeTrackForCloud) as unknown as Track[],
        lyricMatches: searchLyricMatches.slice(0, 12).map(sanitizeTrackForCloud) as unknown as Track[],
        artists: searchArtists.slice(0, 8),
        albums: searchAlbums.slice(0, 8),
        playlists: searchPlaylists.slice(0, 8),
      },
    }),
    [
      themeId,
      appFontId,
      darkMode,
      adaptiveAlbumColor,
      autoSongEffects,
      showTranslatedLyrics,
      showRomanizedLyrics,
      lyricsFormat,
      performanceMode,
      autoplaySimilar,
      country,
      lyricOffset,
      batteryMode,
      devicePairingCode,
      userHandle,
      profileAvatarUrl,
      currentTrackId,
      currentTrack,
      tracks,
      queueOrder,
      isPlaying,
      shuffle,
      repeat,
      providers,
      trackProviderOverrides,
      likedTrackIds,
      dislikedTrackIds,
      followedArtistIds,
      playlists,
      playHistory,
      recentSearches,
      lastSearchQuery,
      searchSource,
      searchResults,
      searchLyricMatches,
      searchArtists,
      searchAlbums,
      searchPlaylists,
    ]
  );

  const authorizeHoCode = useCallback(
    async (rawCode: string, customDeviceName?: string): Promise<{ ok: boolean; message: string }> => {
      const clean = rawCode.trim().toUpperCase();
      if (!clean) return { ok: false, message: 'Enter the HO code shown on your other screen' };
      if (clean === 'HO-9B16') {
        activateNoEscape();
        return { ok: true, message: 'SIGNAL BREACH CONFIRMED.' };
      }
      try {
        const res = await authFetch('/api/ho/authorize', {
          method: 'POST',
          body: JSON.stringify({
            code: clean,
            ...(customDeviceName?.trim() ? { deviceName: customDeviceName.trim().slice(0, 64) } : {}),
            profile: {
              displayName: userDisplayName,
              username: authUser?.username || hoProfile?.username || undefined,
              handle: userHandle,
              themeId,
              preferredCountry: country,
              likedTrackIds,
              cloudProfile: buildCloudProfilePayload(),
            },
          }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          error?: string;
          devices?: ConnectedDeviceInfo[];
        };
        if (!res.ok || !data.ok) {
          return { ok: false, message: data.error || 'HO code expired or invalid' };
        }
        if (Array.isArray(data.devices)) {
          setConnectedDevices(data.devices);
        } else {
          void refreshConnectedDevices();
        }
        showToast(`Authorized HO device (${clean}) with Playlists, History & Settings`);
        return { ok: true, message: `Device ${clean} connected & synced successfully` };
      } catch {
        return { ok: false, message: 'Unable to reach HO pairing service' };
      }
    },
    [
      activateNoEscape,
      userDisplayName,
      authUser?.username,
      hoProfile?.username,
      userHandle,
      themeId,
      country,
      likedTrackIds,
      buildCloudProfilePayload,
      refreshConnectedDevices,
      showToast,
    ]
  );

  // Username + Password & WebAuthn Passkey Auth
  const signInWithUsername = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; message?: string }> => {
      try {
        const { user, profile } = await signInWithUsernameServer(username, password);
        cloudHydratedRef.current = true;
        setAuthUser(user);
        setIsGuest(false);
        setHasCompletedSetup(true);
        const serverAvatar = profile?.avatarUrl || user.photoURL || '';
        if (serverAvatar) {
          setProfileAvatarUrlState(serverAvatar);
        } else if (profileAvatarUrl) {
          void authFetch('/api/cloud/profile', {
            method: 'PUT',
            body: JSON.stringify({ avatarUrl: profileAvatarUrl }),
          }).catch(() => {});
        }
        applyCloudProfileData(profile, true);
        if (activeView === 'onboarding') setActiveView('home');
        showToast(`Signed in as ${user.displayName} — Synced Playlists, Searches, Recent Plays & Settings`);
        appendActivityLog('Username Sign-In', user.username, 'Cloud profile synced');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Unable to sign in',
        };
      }
    },
    [activeView, setActiveView, profileAvatarUrl, applyCloudProfileData, showToast, appendActivityLog]
  );

  const signUpWithUsername = useCallback(
    async (
      username: string,
      password: string,
      displayName?: string
    ): Promise<{ ok: boolean; message?: string }> => {
      try {
        const { user, profile } = await signUpWithUsernameServer(username, password, displayName);
        cloudHydratedRef.current = true;
        setAuthUser(profileAvatarUrl ? { ...user, photoURL: profileAvatarUrl } : user);
        setIsGuest(false);
        setHasCompletedSetup(true);
        applyCloudProfileData(profile, false);
        void authFetch('/api/cloud/profile', {
          method: 'PUT',
          body: JSON.stringify(buildCloudProfilePayload()),
        }).catch(() => {});
        if (activeView === 'onboarding') setActiveView('home');
        showToast(`Welcome to Raarkk, ${user.displayName}`);
        appendActivityLog('Created Account', user.username, 'Raarkk Cloud profile created');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Could not create account',
        };
      }
    },
    [
      activeView,
      setActiveView,
      profileAvatarUrl,
      applyCloudProfileData,
      buildCloudProfilePayload,
      showToast,
      appendActivityLog,
    ]
  );

  const signInWithPasskey = useCallback(
    async (username?: string): Promise<{ ok: boolean; message?: string }> => {
      try {
        const { user, profile } = await signInWithPasskeyServer(username);
        cloudHydratedRef.current = true;
        setAuthUser(user);
        setIsGuest(false);
        setHasCompletedSetup(true);
        const serverAvatar = profile?.avatarUrl || user.photoURL || '';
        if (serverAvatar) {
          setProfileAvatarUrlState(serverAvatar);
        } else if (profileAvatarUrl) {
          void authFetch('/api/cloud/profile', {
            method: 'PUT',
            body: JSON.stringify({ avatarUrl: profileAvatarUrl }),
          }).catch(() => {});
        }
        applyCloudProfileData(profile, true);
        if (activeView === 'onboarding') setActiveView('home');
        showToast(`Signed in with Passkey (${user.displayName})`);
        appendActivityLog('Passkey Sign-In', user.username, 'Authenticated via WebAuthn Passkey');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Passkey authentication cancelled';
        showToast(msg);
        return { ok: false, message: msg };
      }
    },
    [activeView, setActiveView, profileAvatarUrl, applyCloudProfileData, showToast, appendActivityLog]
  );

  const registerDevicePasskey = useCallback(
    async (label = 'Device Passkey'): Promise<{ ok: boolean; message?: string }> => {
      if (!authUser || isGuest) {
        const msg = 'Sign in with a username first before adding a Passkey';
        showToast(msg);
        return { ok: false, message: msg };
      }
      try {
        const updatedUser = await registerPasskeyCredential(label);
        setAuthUser(updatedUser);
        showToast(`Passkey registered (${updatedUser.passkeyCount || 1} active)`);
        appendActivityLog('Passkey Registered', updatedUser.username, label);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Passkey registration failed';
        showToast(msg);
        return { ok: false, message: msg };
      }
    },
    [authUser, isGuest, showToast, appendActivityLog]
  );

  const continueAsGuest = useCallback(() => {
    cloudHydratedRef.current = false;
    setIsGuest(true);
    setHasCompletedSetup(true);
    setActiveView('home');
    showToast(`Guest mode active (offline cache limited to ${GUEST_OFFLINE_CACHE_LIMIT} tracks)`);
  }, [setActiveView, showToast]);

  const signOutAccount = useCallback(async () => {
    cloudHydratedRef.current = false;
    lastCloudSyncAtRef.current = 0;
    await signOutServer();
    setAuthUser(null);
    setProfileAvatarUrlState(null);
    setHoProfile(null);
    setConnectedDevices([]);
    setIsGuest(true);
    setHasCompletedSetup(false);
    setActiveRoomId(null);
    setPlaylists([]);
    setPlayHistory([]);
    setRecentSearches([]);
    setLastSearchQuery('');
    setSearchResults([]);
    setSearchLyricMatches([]);
    setSearchArtists([]);
    setSearchAlbums([]);
    setSearchPlaylists([]);
    setSearchSource('idle');
    setLikedTrackIds([]);
    setDislikedTrackIds([]);
    setFollowedArtistIds([]);
    setTrackProviderOverrides({});
    setActiveView('onboarding');
    showToast('Signed out — returned to Sign In');
  }, [setActiveView, showToast]);

  const regeneratePairingCode = useCallback(() => {
    const code = `RAARKK-${Math.floor(100 + Math.random() * 899)}`;
    setDevicePairingCode(code);
    showToast(`New pairing code: ${code}`);
  }, [showToast]);

  // Track Details & Persistent Like / Dislike Reactions + Real-Time YouTube Data API v3
  const fetchTrackDetails = useCallback(
    async (track: Track, forceRefresh = false): Promise<TrackDetailsEntry | null> => {
      const exactVideoId =
        track.youtubeVideoId || (track.id.startsWith('yt-') ? track.id.slice(3) : '');

      if (isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return (
          trackDetailsMap[track.id] || {
            likesCount: track.likesCount || 0,
            dislikesCount: track.dislikesCount || 0,
            description: track.description || `${track.title} by ${track.artist}`,
            youtubeVideoId: exactVideoId || undefined,
            videoTitle: track.videoTitle || track.title,
            thumbnailUrl: track.thumbnailUrl || track.artworkUrl,
            youtubeViews: track.youtubeViews ?? track.viewCount,
            youtubeViewsFormatted: track.youtubeViewsFormatted || track.viewCountFormatted,
            youtubeLikes: track.youtubeLikes,
            youtubeLikesFormatted: track.youtubeLikesFormatted,
            youtubeDurationSec: track.youtubeDurationSec ?? track.duration,
            youtubeDurationFormatted: track.youtubeDurationFormatted || track.durationFormatted,
            channelTitle: track.channelTitle,
            publishedAt: track.publishedAt,
          }
        );
      }
      try {
        const params = new URLSearchParams({
          id: track.id,
          ...(exactVideoId ? { videoId: exactVideoId } : {}),
          ...(forceRefresh ? { refresh: '1' } : {}),
        });
        const cacheKey = `track-details:${track.id}:${exactVideoId || 'none'}`;
        const fetchFn = async () => {
          const res = await fetch(`/api/track/details?${params.toString()}`);
          if (!res.ok) throw new Error('Track details failed');
          return (await res.json()) as {
            likesCount?: number;
            dislikesCount?: number;
            description?: string;
            youtubeVideoId?: string;
            videoTitle?: string;
            thumbnailUrl?: string;
            youtubeViews?: number;
            youtubeViewsFormatted?: string;
            youtubeLikes?: number;
            youtubeLikesFormatted?: string;
            youtubeDurationSec?: number;
            youtubeDurationFormatted?: string;
            channelTitle?: string;
            publishedAt?: string;
            ytApiStatus?: TrackDetailsEntry['ytApiStatus'];
            ytErrorMessage?: string;
            fetchedAt?: string;
          };
        };
        const data = forceRefresh
          ? await fetchFn()
          : await dedupedFetchJson(
              cacheKey,
              fetchFn,
              trackMetaCache as unknown as {
                get(k: string): Awaited<ReturnType<typeof fetchFn>> | null;
                set(k: string, v: Awaited<ReturnType<typeof fetchFn>>): void;
              }
            );
        const prev = trackDetailsMap[track.id];
        const entry: TrackDetailsEntry = {
          likesCount: Number(data.likesCount ?? prev?.likesCount ?? 0),
          dislikesCount: Number(data.dislikesCount ?? prev?.dislikesCount ?? 0),
          description:
            data.description ?? prev?.description ?? track.description ?? '',
          youtubeVideoId: data.youtubeVideoId ?? prev?.youtubeVideoId ?? (exactVideoId || undefined),
          videoTitle: data.videoTitle ?? prev?.videoTitle ?? track.videoTitle,
          thumbnailUrl: data.thumbnailUrl ?? prev?.thumbnailUrl ?? track.thumbnailUrl,
          youtubeViews:
            typeof data.youtubeViews === 'number'
              ? data.youtubeViews
              : prev?.youtubeViews ?? track.youtubeViews ?? track.viewCount,
          youtubeViewsFormatted:
            data.youtubeViewsFormatted ??
            prev?.youtubeViewsFormatted ??
            track.youtubeViewsFormatted ??
            track.viewCountFormatted,
          youtubeLikes:
            typeof data.youtubeLikes === 'number'
              ? data.youtubeLikes
              : prev?.youtubeLikes ?? track.youtubeLikes,
          youtubeLikesFormatted:
            data.youtubeLikesFormatted ?? prev?.youtubeLikesFormatted ?? track.youtubeLikesFormatted,
          youtubeDurationSec:
            data.youtubeDurationSec ?? prev?.youtubeDurationSec ?? track.youtubeDurationSec,
          youtubeDurationFormatted:
            data.youtubeDurationFormatted ??
            prev?.youtubeDurationFormatted ??
            track.youtubeDurationFormatted,
          channelTitle: data.channelTitle ?? prev?.channelTitle ?? track.channelTitle,
          publishedAt: data.publishedAt ?? prev?.publishedAt ?? track.publishedAt,
          ytApiStatus: data.ytApiStatus,
          ytErrorMessage: data.ytErrorMessage,
          fetchedAt: data.fetchedAt || new Date().toISOString(),
        };
        setTrackDetailsMap((prevMap) => ({ ...prevMap, [track.id]: entry }));
        if (
          entry.youtubeVideoId ||
          entry.youtubeViewsFormatted ||
          entry.youtubeLikesFormatted ||
          entry.channelTitle ||
          entry.videoTitle
        ) {
          registerTracks(
            [
              {
                ...track,
                ...(entry.youtubeVideoId ? { youtubeVideoId: entry.youtubeVideoId } : {}),
                ...(entry.videoTitle ? { videoTitle: entry.videoTitle } : {}),
                ...(entry.thumbnailUrl ? { thumbnailUrl: entry.thumbnailUrl } : {}),
                ...(typeof entry.youtubeViews === 'number'
                  ? { youtubeViews: entry.youtubeViews, viewCount: entry.youtubeViews }
                  : {}),
                ...(entry.youtubeViewsFormatted
                  ? {
                      youtubeViewsFormatted: entry.youtubeViewsFormatted,
                      viewCountFormatted: entry.youtubeViewsFormatted,
                    }
                  : {}),
                ...(typeof entry.youtubeLikes === 'number'
                  ? { youtubeLikes: entry.youtubeLikes }
                  : {}),
                ...(entry.youtubeLikesFormatted
                  ? { youtubeLikesFormatted: entry.youtubeLikesFormatted }
                  : {}),
                ...(entry.youtubeDurationSec ? { youtubeDurationSec: entry.youtubeDurationSec } : {}),
                ...(entry.youtubeDurationFormatted
                  ? { youtubeDurationFormatted: entry.youtubeDurationFormatted }
                  : {}),
                ...(entry.channelTitle ? { channelTitle: entry.channelTitle } : {}),
                ...(entry.publishedAt ? { publishedAt: entry.publishedAt } : {}),
                ...(entry.description ? { description: entry.description } : {}),
              },
            ],
            false
          );
        }
        return entry;
      } catch {
        return null;
      }
    },
    [isOffline, trackDetailsMap, registerTracks]
  );

  const fetchTrackDetailsRef = useRef(fetchTrackDetails);
  fetchTrackDetailsRef.current = fetchTrackDetails;

  // Real-time automatic YouTube statistics polling for the active track
  useEffect(() => {
    if (!currentTrack || isOffline) return;
    const exactVid =
      currentTrack.youtubeVideoId ||
      (currentTrack.id.startsWith('yt-') ? currentTrack.id.slice(3) : '');
    if (!exactVid) return;

    void fetchTrackDetailsRef.current(currentTrack, false);
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void fetchTrackDetailsRef.current(currentTrack, true);
    }, 45000);

    const onFocus = () => {
      void fetchTrackDetailsRef.current(currentTrack, true);
    };
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [currentTrack?.id, currentTrack?.youtubeVideoId, isOffline]);

  const toggleTrackReaction = useCallback(
    async (track: Track, action: 'like' | 'dislike') => {
      registerTracks([track], false);
      const wasLiked = likedTrackIds.includes(track.id);
      const wasDisliked = dislikedTrackIds.includes(track.id);
      const prevAction = wasLiked ? 'like' : wasDisliked ? 'dislike' : null;
      const nextAction = prevAction === action ? null : action;

      const nextLikes =
        nextAction === 'like'
          ? [...likedTrackIds.filter((id) => id !== track.id), track.id]
          : likedTrackIds.filter((id) => id !== track.id);
      const nextDislikes =
        nextAction === 'dislike'
          ? [...dislikedTrackIds.filter((id) => id !== track.id), track.id]
          : dislikedTrackIds.filter((id) => id !== track.id);

      setLikedTrackIds(nextLikes);
      setDislikedTrackIds(nextDislikes);
      showToast(
        nextAction === 'like'
          ? 'Liked song'
          : nextAction === 'dislike'
          ? 'Disliked song'
          : 'Cleared reaction'
      );

      try {
        const res = await fetch('/api/track/reaction', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trackId: track.id, prevAction, nextAction }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            likesCount?: number;
            dislikesCount?: number;
          };
          setTrackDetailsMap((prev) => ({
            ...prev,
            [track.id]: {
              likesCount: Number(data.likesCount ?? prev[track.id]?.likesCount ?? 0),
              dislikesCount: Number(data.dislikesCount ?? prev[track.id]?.dislikesCount ?? 0),
              description: prev[track.id]?.description || `${track.title} by ${track.artist}`,
            },
          }));
        }
      } catch {
        // local reaction kept
      }

      if (authUser && !isGuest && getRaarkkSessionToken() && navigator.onLine) {
        void authFetch('/api/cloud/profile', {
          method: 'PUT',
          body: JSON.stringify({
            likedTrackIds: nextLikes.slice(0, 250),
            dislikedTrackIds: nextDislikes.slice(0, 250),
          }),
        }).catch(() => {});
      }
    },
    [registerTracks, likedTrackIds, dislikedTrackIds, authUser, isGuest, showToast]
  );

  const toggleLikeTrack = useCallback(
    (trackOrId: Track | string) => {
      const target =
        typeof trackOrId === 'string'
          ? tracks.find((t) => t.id === trackOrId) ||
            offlineCache[trackOrId]?.track ||
            currentTrack
          : trackOrId;
      if (target) {
        lockRemoteField('liked');
        void toggleTrackReaction(target, 'like');
        if (connectedNearbyDevice) {
          void sendNearbyCommand({ type: 'toggleLike', track: target });
        }
      }
    },
    [tracks, offlineCache, currentTrack, toggleTrackReaction, connectedNearbyDevice, lockRemoteField, sendNearbyCommand]
  );

  const toggleFollowArtist = useCallback(
    (artistId: string, artistName?: string) => {
      setFollowedArtistIds((prev) => {
        const exists = prev.includes(artistId);
        showToast(
          exists
            ? `Unfollowed ${artistName || 'Artist'}`
            : `Following ${artistName || 'Artist'}`
        );
        return exists ? prev.filter((id) => id !== artistId) : [...prev, artistId];
      });
    },
    [showToast]
  );

  const openArtistProfile = useCallback(
    (artistIdOrSlug: string, artistName?: string) => {
      if (isOffline) {
        showToast('Artist profiles require an internet connection');
        return;
      }
      const cleanParam = (artistIdOrSlug || '').trim();
      const { embeddedId } = extractEmbeddedIdFromSlug(cleanParam);
      const effectiveKey = embeddedId || cleanParam;
      const artistSlug =
        cleanParam.includes('--') || !/^(dz-artist-|yt-|am-)/i.test(cleanParam)
          ? buildEntitySlug(artistName || cleanParam, embeddedId || (/^dz-artist-/i.test(cleanParam) ? cleanParam : undefined))
          : buildEntitySlug(artistName || cleanParam, cleanParam);

      setSelectedArtistId(effectiveKey);
      setShowFullscreenPlayer(false);
      setShowSearchModal(false);
      setShowQueueDrawer(false);
      setActiveViewState('artist');
      if (typeof window !== 'undefined') {
        const targetPath = `/artist/${encodeURIComponent(artistSlug)}`;
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ view: 'artist', artistId: effectiveKey }, '', targetPath);
        }
      }
      setArtistLoading(true);
      setArtistError(null);

      const url = `/api/artist/${encodeURIComponent(cleanParam)}${
        artistName ? `?name=${encodeURIComponent(artistName)}` : ''
      }`;
      const cacheKey = `artist:${cleanParam.toLowerCase()}:${(artistName || '').toLowerCase()}`;

      dedupedFetchJson(
        cacheKey,
        async () => {
          const res = await fetch(url);
          if (!res.ok) throw new Error('Artist catalog unavailable');
          return (await res.json()) as ArtistProfile;
        },
        artistProfileCache as unknown as {
          get(k: string): ArtistProfile | null;
          set(k: string, v: ArtistProfile): void;
        }
      )
        .then((profile) => {
          setArtistProfile(profile);
          if (profile.topTracks.length > 0) registerTracks(profile.topTracks, false);
          setKnownArtists((prev) => [profile, ...prev.filter((a) => a.id !== profile.id)].slice(0, 12));
          if (typeof window !== 'undefined' && profile.name) {
            const canonicalSlug = buildEntitySlug(profile.name, profile.id);
            const canonicalPath = `/artist/${encodeURIComponent(canonicalSlug)}`;
            if (window.location.pathname.startsWith('/artist/') && window.location.pathname !== canonicalPath) {
              window.history.replaceState({ view: 'artist', artistId: profile.id }, '', canonicalPath);
            }
          }
        })
        .catch((err) => {
          setArtistProfile(null);
          setArtistError(err instanceof Error ? err.message : 'Unable to load artist');
        })
        .finally(() => {
          setArtistLoading(false);
        });
    },
    [isOffline, registerTracks, showToast]
  );

  const openMusicTrackPage = useCallback(
    (trackOrVideoId: Track | string, playNow = true) => {
      const providedTrack = typeof trackOrVideoId === 'string' ? null : trackOrVideoId;
      const rawId =
        typeof trackOrVideoId === 'string'
          ? trackOrVideoId.trim()
          : providedTrack?.youtubeVideoId ||
            (providedTrack?.id.startsWith('yt-') ? providedTrack.id.slice(3) : providedTrack?.id || '');
      if (!rawId) return;

      const cleanVideoId = rawId.startsWith('yt-') ? rawId.slice(3) : rawId;
      setSelectedVideoId(cleanVideoId);
      setShowFullscreenPlayer(false);
      setShowSearchModal(false);
      setShowQueueDrawer(false);
      setActiveViewState('music');
      setMusicPageError(null);

      if (typeof window !== 'undefined') {
        const targetPath = `/music/${encodeURIComponent(cleanVideoId)}`;
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ view: 'music', videoId: cleanVideoId }, '', targetPath);
        }
      }

      const localMatch =
        providedTrack ||
        tracks.find((t) => t.youtubeVideoId === cleanVideoId || t.id === `yt-${cleanVideoId}` || t.id === cleanVideoId) ||
        Object.values(offlineCacheRef.current)
          .map((b) => b.track)
          .find((t) => t.youtubeVideoId === cleanVideoId || t.id === `yt-${cleanVideoId}` || t.id === cleanVideoId) ||
        null;

      if (localMatch) {
        setMusicPageTrack(localMatch);
        registerTracks([localMatch], false);
        if (playNow) {
          playTrack(localMatch, 0);
        }
      }

      const looksLikeYoutubeId = /^[a-zA-Z0-9_-]{6,20}$/.test(cleanVideoId);
      if (isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        if (!localMatch) {
          setMusicPageError('This song is not saved in your Offline Library.');
        }
        return;
      }

      if (!looksLikeYoutubeId && localMatch) {
        // Resolve the official YouTube video ID if the track started from Apple Music/Deezer chart
        if (!localMatch.youtubeVideoId) {
          const resolveParams = new URLSearchParams({
            title: localMatch.title,
            artist: localMatch.artist,
            duration: String(localMatch.duration || 0),
          });
          fetch(`/api/youtube/resolve?${resolveParams.toString()}`)
            .then(async (r) => (r.ok ? r.json() : null))
            .then(
              (data: {
                ok?: boolean;
                youtubeVideoId?: string;
                duration?: number;
                durationFormatted?: string;
              } | null) => {
                if (!data?.ok || !data.youtubeVideoId) return;
                const enriched: Track = {
                  ...localMatch,
                  youtubeVideoId: data.youtubeVideoId,
                  duration:
                    data.duration && data.duration >= 55 ? data.duration : localMatch.duration,
                  durationFormatted: data.durationFormatted || localMatch.durationFormatted,
                };
                setMusicPageTrack(enriched);
                setSelectedVideoId(data.youtubeVideoId);
                registerTracks([enriched], false);
                if (typeof window !== 'undefined' && window.location.pathname.startsWith('/music/')) {
                  window.history.replaceState(
                    { view: 'music', videoId: data.youtubeVideoId },
                    '',
                    `/music/${encodeURIComponent(data.youtubeVideoId)}`
                  );
                }
              }
            )
            .catch(() => {});
        }
        void fetchTrackDetailsRef.current(localMatch, false);
        return;
      }

      if (!looksLikeYoutubeId) {
        setMusicPageError('Invalid YouTube Video ID or track identifier.');
        return;
      }

      setMusicPageLoading(!localMatch);
      dedupedFetchJson(
        `yt-video:${cleanVideoId}`,
        async () => {
          const res = await fetch(`/api/youtube/video/${encodeURIComponent(cleanVideoId)}`);
          if (!res.ok) {
            const errJson = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errJson.error || 'Video unavailable');
          }
          return (await res.json()) as {
            ok: boolean;
            track: Track;
            stats?: TrackDetailsEntry;
          };
        },
        trackMetaCache as unknown as {
          get(k: string): { ok: boolean; track: Track; stats?: TrackDetailsEntry } | null;
          set(k: string, v: { ok: boolean; track: Track; stats?: TrackDetailsEntry }): void;
        }
      )
        .then((payload) => {
          if (!payload?.track) return;
          const mergedTrack: Track = localMatch
            ? {
                ...localMatch,
                ...payload.track,
                id: localMatch.id,
                youtubeVideoId: cleanVideoId,
              }
            : payload.track;
          setMusicPageTrack(mergedTrack);
          registerTracks([mergedTrack], false);
          if (payload.stats) {
            setTrackDetailsMap((prev) => ({
              ...prev,
              [mergedTrack.id]: {
                ...(prev[mergedTrack.id] || { likesCount: 0, dislikesCount: 0, description: '' }),
                ...payload.stats!,
                youtubeVideoId: cleanVideoId,
              },
            }));
          }
          if (playNow && !localMatch) {
            playTrack(mergedTrack, 0);
          }
        })
        .catch((err) => {
          if (!localMatch) {
            setMusicPageTrack(null);
            setMusicPageError(err instanceof Error ? err.message : 'Unable to load song details');
          }
        })
        .finally(() => {
          setMusicPageLoading(false);
        });
    },
    [isOffline, tracks, registerTracks, playTrack]
  );

  const openAlbumPage = useCallback(
    (albumOrSlug: AlbumSummary | string, autoPlayFirst = false) => {
      if (isOffline) {
        showToast('Album pages require an internet connection');
        return;
      }
      const slug =
        typeof albumOrSlug === 'string'
          ? albumOrSlug.trim()
          : albumOrSlug.slug || buildEntitySlug(albumOrSlug.title, albumOrSlug.id);
      if (!slug) return;

      setSelectedAlbumSlug(slug);
      setShowFullscreenPlayer(false);
      setShowSearchModal(false);
      setShowQueueDrawer(false);
      setActiveViewState('album');
      setAlbumError(null);
      setAlbumLoading(true);

      if (typeof window !== 'undefined') {
        const targetPath = `/album/${encodeURIComponent(slug)}`;
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ view: 'album', slug }, '', targetPath);
        }
      }

      const qp = new URLSearchParams();
      if (typeof albumOrSlug !== 'string') {
        if (albumOrSlug.title) qp.set('title', albumOrSlug.title);
        if (albumOrSlug.artist) qp.set('artist', albumOrSlug.artist);
        if (albumOrSlug.artworkUrl) qp.set('artworkUrl', albumOrSlug.artworkUrl);
      }
      const qs = qp.toString() ? `?${qp.toString()}` : '';
      const cacheKey = `album:${slug.toLowerCase()}${qs}`;

      dedupedFetchJson(
        cacheKey,
        async () => {
          const res = await fetch(`/api/album/${encodeURIComponent(slug)}${qs}`);
          if (!res.ok) throw new Error('Album catalog unavailable');
          return (await res.json()) as AlbumDetailPayload;
        },
        albumDetailCache as unknown as {
          get(k: string): AlbumDetailPayload | null;
          set(k: string, v: AlbumDetailPayload): void;
        }
      )
        .then((detail) => {
          setAlbumDetail(detail);
          if (detail.tracks && detail.tracks.length > 0) {
            registerTracks(detail.tracks, false);
            if (autoPlayFirst) {
              playTrack(detail.tracks[0], 0);
            }
          } else if (autoPlayFirst && typeof albumOrSlug !== 'string' && albumOrSlug.firstTrack) {
            playTrack(albumOrSlug.firstTrack, 0);
          }
        })
        .catch((err) => {
          setAlbumDetail(null);
          setAlbumError(err instanceof Error ? err.message : 'Unable to load album');
        })
        .finally(() => {
          setAlbumLoading(false);
        });
    },
    [isOffline, registerTracks, playTrack, showToast]
  );

  const openPlaylistPage = useCallback(
    (
      playlistOrSlug:
        | Playlist
        | { id: string; title?: string; slug?: string; sourceUrl?: string }
        | string
    ) => {
      const slug =
        typeof playlistOrSlug === 'string'
          ? playlistOrSlug.trim()
          : playlistOrSlug.slug || buildEntitySlug(playlistOrSlug.title || playlistOrSlug.id, playlistOrSlug.id);
      if (!slug) return;

      setSelectedPlaylistSlug(slug);
      setShowFullscreenPlayer(false);
      setShowSearchModal(false);
      setShowQueueDrawer(false);
      setActiveViewState('playlist');
      setPlaylistError(null);

      if (typeof window !== 'undefined') {
        const targetPath = `/playlist/${encodeURIComponent(slug)}`;
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ view: 'playlist', slug }, '', targetPath);
        }
      }

      // Check local/cloud user playlists first (works both online & offline)
      const { embeddedId } = extractEmbeddedIdFromSlug(slug);
      const targetId = typeof playlistOrSlug === 'string' ? embeddedId || slug : playlistOrSlug.id;
      const localPl = playlists.find(
        (p) => p.id === targetId || slugMatches(p.title, slug) || toSlug(p.title) === toSlug(slug)
      );
      if (localPl) {
        const plTracks =
          localPl.tracksMeta && localPl.tracksMeta.length > 0
            ? localPl.tracksMeta
            : tracks.filter((t) => localPl.trackIds.includes(t.id));
        if (plTracks.length > 0) registerTracks(plTracks, false);
        setPlaylistDetail({
          id: localPl.id,
          slug: buildEntitySlug(localPl.title, localPl.id),
          title: localPl.title,
          description: localPl.subtitle || `Raarkk Playlist · ${plTracks.length} songs`,
          ownerName: localPl.ownerName || 'Raarkk Listener',
          artworkUrl: localPl.artworkUrl || plTracks[0]?.artworkUrl || '',
          mosaicUrls: localPl.mosaicUrls,
          source: localPl.source || 'raarkk',
          sourceUrl: localPl.sourceUrl,
          trackCount: plTracks.length,
          tracks: plTracks,
          isLocalPlaylist: true,
        });
        setPlaylistLoading(false);
        return;
      }

      if (isOffline) {
        setPlaylistDetail(null);
        setPlaylistError('Connect to the internet to browse remote playlists.');
        return;
      }

      setPlaylistLoading(true);
      const qp = new URLSearchParams();
      if (typeof playlistOrSlug !== 'string') {
        if (playlistOrSlug.title) qp.set('title', playlistOrSlug.title);
        if (playlistOrSlug.sourceUrl) qp.set('sourceUrl', playlistOrSlug.sourceUrl);
      }
      const qs = qp.toString() ? `?${qp.toString()}` : '';

      dedupedFetchJson(
        `playlist:${slug.toLowerCase()}${qs}`,
        async () => {
          const res = await fetch(`/api/playlist/${encodeURIComponent(slug)}${qs}`);
          if (!res.ok) throw new Error('Playlist unavailable');
          return (await res.json()) as PlaylistDetailPayload;
        },
        playlistDetailCache as unknown as {
          get(k: string): PlaylistDetailPayload | null;
          set(k: string, v: PlaylistDetailPayload): void;
        }
      )
        .then((detail) => {
          setPlaylistDetail(detail);
          if (detail.tracks && detail.tracks.length > 0) {
            registerTracks(detail.tracks, false);
          }
        })
        .catch((err) => {
          setPlaylistDetail(null);
          setPlaylistError(err instanceof Error ? err.message : 'Unable to load playlist');
        })
        .finally(() => {
          setPlaylistLoading(false);
        });
    },
    [playlists, tracks, isOffline, registerTracks]
  );

  const reorderQueuePlayNext = useCallback(
    (trackId: string) => {
      if (!currentTrack) return;
      lockRemoteField('queue');
      setQueueOrder((prev) => {
        const filtered = prev.filter((id) => id !== trackId);
        const curIdx = filtered.indexOf(currentTrack.id);
        filtered.splice(curIdx + 1, 0, trackId);
        return filtered;
      });
      const t = tracks.find((x) => x.id === trackId);
      if (t) showToast(`Added "${t.title}" to play next`);
      if (connectedNearbyDevice) {
        void sendNearbyCommand({ type: 'reorderQueuePlayNext', trackId });
      }
    },
    [currentTrack, tracks, showToast, connectedNearbyDevice, lockRemoteField, sendNearbyCommand]
  );

  const createPlaylist = useCallback(
    async (title: string) => {
      const clean = title.trim().slice(0, 100);
      if (!clean) return;
      const id = safeDocId(`pl-${Date.now()}`);
      const seedTracks = currentTrack ? [currentTrack] : [];
      const seedIds = seedTracks.map((t) => t.id);
      const newPl: Playlist = {
        id,
        title: clean,
        type: 'Playlist',
        source: 'raarkk',
        subtitle: authUser ? `Raarkk Cloud · ${userDisplayName} · ${seedIds.length} songs` : 'Local Library',
        trackCount: seedIds.length,
        artworkUrl: currentTrack?.artworkUrl || '',
        artworkAlt: clean,
        trackIds: seedIds,
        tracksMeta: seedTracks,
        ownerName: userDisplayName,
        isDownloaded: false,
      };
      let nextPlaylists: Playlist[] = [];
      setPlaylists((prev) => {
        nextPlaylists = [newPl, ...prev];
        return nextPlaylists;
      });

      if (authUser && !isGuest && getRaarkkSessionToken() && navigator.onLine) {
        void authFetch('/api/cloud/profile', {
          method: 'PUT',
          body: JSON.stringify({
            playlists: nextPlaylists.slice(0, 40).map((pl) => ({
              ...pl,
              tracksMeta: (pl.tracksMeta || []).slice(0, 60).map(sanitizeTrackForCloud),
            })),
          }),
        }).catch(() => {});
      }

      showToast(`Created playlist "${clean}"`);
      appendActivityLog('Created Playlist', clean, `${seedIds.length} track(s)`);
    },
    [authUser, isGuest, userDisplayName, currentTrack, showToast, appendActivityLog]
  );

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, track: Track) => {
      registerTracks([track], false);
      let nextPlaylists: Playlist[] = [];
      setPlaylists((prev) => {
        nextPlaylists = prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (pl.trackIds.includes(track.id)) return pl;
          const updatedIds = [...pl.trackIds, track.id].slice(0, 200);
          const baseMeta = pl.tracksMeta || [];
          const updatedMeta = [...baseMeta.filter((m) => m.id !== track.id), track].slice(0, 200);
          return {
            ...pl,
            trackIds: updatedIds,
            tracksMeta: updatedMeta,
            trackCount: updatedIds.length,
            artworkUrl: pl.artworkUrl || track.artworkUrl,
          };
        });
        return nextPlaylists;
      });

      if (authUser && !isGuest && getRaarkkSessionToken() && navigator.onLine) {
        void authFetch('/api/cloud/profile', {
          method: 'PUT',
          body: JSON.stringify({
            playlists: nextPlaylists.slice(0, 40).map((pl) => ({
              ...pl,
              tracksMeta: (pl.tracksMeta || []).slice(0, 60).map(sanitizeTrackForCloud),
            })),
          }),
        }).catch(() => {});
      }

      showToast(`Added "${track.title}" to playlist`);
    },
    [registerTracks, authUser, isGuest, showToast]
  );

  const cacheTrackOfflineRef = useRef<(trackOrId: Track | string) => Promise<void>>(async () => {});

  const importPlaylistFromUrl = useCallback(
    async (
      rawUrl: string,
      downloadNow = false
    ): Promise<{ ok: boolean; playlist?: Playlist; message?: string }> => {
      const cleanUrl = rawUrl.trim();
      if (!cleanUrl) {
        return { ok: false, message: 'Paste a Spotify or YouTube playlist URL.' };
      }
      if (isOffline) {
        return { ok: false, message: 'Importing playlist links requires an internet connection.' };
      }
      try {
        const res = await fetch('/api/playlist/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: cleanUrl }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          source?: 'spotify' | 'youtube';
          title?: string;
          artworkUrl?: string;
          tracks?: Track[];
          error?: string;
        };
        if (!res.ok || !data.ok || !data.tracks || data.tracks.length === 0) {
          return {
            ok: false,
            message: data.error || 'Could not import tracks from that playlist link.',
          };
        }

        const importedTracks = data.tracks;
        registerTracks(importedTracks, false);

        const source = data.source || 'spotify';
        const pl: Playlist = {
          id: safeDocId(`imp-${source}-${Date.now()}`),
          title: data.title || `Imported ${source === 'spotify' ? 'Spotify' : 'YouTube'} Playlist`,
          type: 'Playlist',
          source,
          sourceUrl: cleanUrl,
          subtitle: `${source === 'spotify' ? 'Spotify Link' : 'YouTube Link'} · ${importedTracks.length} songs`,
          trackCount: importedTracks.length,
          artworkUrl: data.artworkUrl || importedTracks[0]?.artworkUrl || '',
          mosaicUrls:
            importedTracks.length >= 4
              ? importedTracks.slice(0, 4).map((t) => t.artworkUrl).filter(Boolean)
              : undefined,
          artworkAlt: data.title || 'Imported Playlist',
          trackIds: importedTracks.map((t) => t.id),
          tracksMeta: importedTracks,
          ownerName: source === 'spotify' ? 'Spotify Import' : 'YouTube Import',
          isDownloaded: downloadNow,
        };

        let nextPlaylists: Playlist[] = [];
        setPlaylists((prev) => {
          nextPlaylists = [pl, ...prev];
          return nextPlaylists;
        });

        if (authUser && !isGuest && getRaarkkSessionToken() && navigator.onLine) {
          void authFetch('/api/cloud/profile', {
            method: 'PUT',
            body: JSON.stringify({
              playlists: nextPlaylists.slice(0, 40).map((item) => ({
                ...item,
                tracksMeta: (item.tracksMeta || []).slice(0, 60).map(sanitizeTrackForCloud),
              })),
            }),
          }).catch(() => {});
        }

        if (downloadNow) {
          const queueList = isGuest
            ? importedTracks.slice(0, GUEST_OFFLINE_CACHE_LIMIT)
            : importedTracks;
          showToast(`Imported "${pl.title}" — downloading ${queueList.length} songs offline...`);
          void (async () => {
            for (const tr of queueList) {
              await cacheTrackOfflineRef.current(tr);
            }
          })();
        } else {
          showToast(`Added "${pl.title}" to Library (${importedTracks.length} tracks)`);
        }

        appendActivityLog(
          'Imported Playlist',
          pl.title,
          `${source.toUpperCase()} · ${importedTracks.length} tracks`
        );
        return { ok: true, playlist: pl };
      } catch {
        return { ok: false, message: 'Network error importing playlist URL.' };
      }
    },
    [isOffline, registerTracks, isGuest, authUser, showToast, appendActivityLog]
  );

  const togglePlaylistDownloaded = useCallback(
    (playlistId: string) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      const nextDownloaded = !target.isDownloaded;
      setPlaylists((prev) =>
        prev.map((pl) => (pl.id === playlistId ? { ...pl, isDownloaded: nextDownloaded } : pl))
      );

      if (nextDownloaded) {
        if (isOffline) {
          showToast('Connect to the internet to download new playlist songs');
          return;
        }
        const plTracks =
          target.tracksMeta && target.tracksMeta.length > 0
            ? target.tracksMeta
            : tracks.filter((t) => target.trackIds.includes(t.id));
        const toDownload = isGuest
          ? plTracks.slice(0, GUEST_OFFLINE_CACHE_LIMIT)
          : plTracks;
        showToast(
          toDownload.length > 0
            ? `Downloading ${toDownload.length} song(s) from "${target.title}"...`
            : `Marked "${target.title}" for offline mode`
        );
        void (async () => {
          for (const tr of toDownload) {
            await cacheTrackOfflineRef.current(tr);
          }
        })();
      } else {
        showToast(`Removed offline download flag from "${target.title}"`);
      }
    },
    [playlists, tracks, isGuest, isOffline, showToast]
  );

  const clearActiveSearch = useCallback(() => {
    activeSearchReqRef.current += 1;
    setLastSearchQuery('');
    setSearchResults([]);
    setSearchLyricMatches([]);
    setSearchArtists([]);
    setSearchAlbums([]);
    setSearchPlaylists([]);
    setSearchSource('idle');
    setIsSearching(false);
    clearAlbumVignette();
  }, [clearAlbumVignette]);

  const searchYouTubeMusic = useCallback(
    async (queryStr: string) => {
      const clean = queryStr.trim();
      const reqId = ++activeSearchReqRef.current;
      setLastSearchQuery(clean);
      if (!clean) {
        setSearchResults([]);
        setSearchLyricMatches([]);
        setSearchArtists([]);
        setSearchAlbums([]);
        setSearchPlaylists([]);
        setSearchSource('idle');
        setIsSearching(false);
        return;
      }
      if (isOffline) {
        showToast('Live search is unavailable in Offline PWA mode');
        return;
      }
      setIsSearching(true);
      try {
        const data = await dedupedFetchJson(
          `search:${clean.toLowerCase()}`,
          async () => {
            const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(clean)}`);
            if (!res.ok) throw new Error('Search failed');
            return (await res.json()) as SearchResponsePayload;
          },
          searchQueryCache as unknown as {
            get(k: string): SearchResponsePayload | null;
            set(k: string, v: SearchResponsePayload): void;
          }
        );
        if (reqId !== activeSearchReqRef.current) return;
        const liveResults = data.results || [];
        const lyricHits = data.lyricMatches || [];
        registerTracks([...liveResults, ...lyricHits], false);
        setSearchResults(liveResults);
        setSearchLyricMatches(lyricHits);
        setSearchArtists(data.artists || []);
        setSearchAlbums(data.albums || []);
        setSearchPlaylists(data.playlists || []);
        setSearchSource(data.source);
      } catch {
        if (reqId !== activeSearchReqRef.current) return;
        setSearchResults([]);
        setSearchLyricMatches([]);
        setSearchArtists([]);
        setSearchAlbums([]);
        setSearchPlaylists([]);
        setSearchSource('error');
        showToast('Live search temporarily unavailable');
      } finally {
        if (reqId === activeSearchReqRef.current) {
          setIsSearching(false);
        }
      }
    },
    [isOffline, registerTracks, showToast]
  );

  const openSearchPage = useCallback(
    (queryStr: string) => {
      const clean = (queryStr || '').trim();
      setShowSearchModal(false);
      setShowFullscreenPlayer(false);
      setShowQueueDrawer(false);
      setActiveViewState('search');
      if (typeof window !== 'undefined') {
        const nextUrl = clean ? `/search?q=${encodeURIComponent(clean)}` : '/search';
        if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
          window.history.pushState({ view: 'search', q: clean }, '', nextUrl);
        }
      }
      if (clean) {
        void searchYouTubeMusic(clean);
      }
    },
    [searchYouTubeMusic]
  );

  routeDispatchRef.current = (parsed: ParsedDynamicRoute) => {
    if (parsed.view === 'music' && parsed.param) {
      openMusicTrackPage(parsed.param, false);
    } else if (parsed.view === 'artist' && parsed.param) {
      openArtistProfile(parsed.param);
    } else if (parsed.view === 'album' && parsed.param) {
      openAlbumPage(parsed.param, false);
    } else if (parsed.view === 'playlist' && parsed.param) {
      openPlaylistPage(parsed.param);
    } else if (parsed.view === 'search') {
      openSearchPage(parsed.searchQuery || '');
    } else if (parsed.view === 'library') {
      setActiveViewState('library');
    }
  };

  const didInitialDeepLinkRef = useRef(false);
  useEffect(() => {
    if (didInitialDeepLinkRef.current) return;
    didInitialDeepLinkRef.current = true;
    if (typeof window === 'undefined') return;
    const parsed = parseDynamicRoute(window.location.pathname, window.location.search);
    if (parsed.isDynamicMusicRoute && parsed.view !== 'library') {
      routeDispatchRef.current(parsed);
    }
  }, []);

  const addRecentSearch = useCallback((item: RecentSearchItem) => {
    setRecentSearches((prev) => [item, ...prev.filter((x) => x.label !== item.label)].slice(0, 12));
  }, []);

  const removeRecentSearch = useCallback((id: string) => {
    setRecentSearches((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
  }, []);

  const cycleLyricProvider = useCallback(
    (dir: 1 | -1) => {
      if (!currentTrack) return;
      const enabled = getTrackProviders(currentTrack.id).filter((p) => p.enabled);
      if (enabled.length === 0) {
        showToast('All lyric providers are disabled for this track');
        return;
      }

      if (lyricMatches.length > 1) {
        const enabledIds = new Set(enabled.map((p) => p.id));
        const filteredMatches = lyricMatches.filter(
          (m) => !m.providerId || enabledIds.has(m.providerId)
        );
        if (filteredMatches.length > 0) {
          const curMatch = lyricMatches[lyricMatchIndex - 1];
          const curFilteredIdx = curMatch ? filteredMatches.findIndex((m) => m.id === curMatch.id) : 0;
          const nextFilteredIdx =
            (Math.max(0, curFilteredIdx) + dir + filteredMatches.length) % filteredMatches.length;
          const chosenMatch = filteredMatches[nextFilteredIdx];
          const rawIdx = lyricMatches.findIndex((m) => m.id === chosenMatch.id);
          setLyricMatchIndex(rawIdx >= 0 ? rawIdx + 1 : 1);
          setLyricsMap((prev) => ({ ...prev, [currentTrack.id]: chosenMatch.lines }));
          setLyricsStatus(chosenMatch.status);
          if (showTranslatedLyrics) {
            void translateLyricsForTrack(currentTrack.id, chosenMatch.lines);
          }
          const matchingProv = enabled.find(
            (p) =>
              p.id === chosenMatch.providerId ||
              chosenMatch.providerNickname.toLowerCase().includes(p.nickname.toLowerCase())
          );
          if (matchingProv) setActiveProviderId(matchingProv.id);
          if (connectedNearbyDevice) {
            lockRemoteField('activeProviderId');
            void sendNearbyCommand({ type: 'cycleLyricProvider', dir });
          }
          return;
        }
      }

      const curIdx = enabled.findIndex((p) => p.id === activeProviderId);
      const nextIdx = (Math.max(0, curIdx) + dir + enabled.length) % enabled.length;
      void refetchLyrics(currentTrack.id, enabled[nextIdx].id);
      if (connectedNearbyDevice) {
        lockRemoteField('activeProviderId');
        void sendNearbyCommand({ type: 'cycleLyricProvider', dir });
      }
    },
    [
      lyricMatches,
      lyricMatchIndex,
      currentTrack,
      getTrackProviders,
      activeProviderId,
      showTranslatedLyrics,
      translateLyricsForTrack,
      refetchLyrics,
      showToast,
      connectedNearbyDevice,
      lockRemoteField,
      sendNearbyCommand,
    ]
  );

  const adjustLyricOffset = useCallback(
    (delta: number) => {
      setLyricOffset((prev) => {
        const next = Number(Math.max(-15, Math.min(15, prev + delta)).toFixed(1));
        if (connectedNearbyDevice) {
          lockRemoteField('lyricOffset');
          void sendNearbyCommand({ type: 'setLyricOffset', lyricOffset: next });
        }
        return next;
      });
    },
    [connectedNearbyDevice, lockRemoteField, sendNearbyCommand]
  );

  // Wire latest receiver handlers so incoming Cast commands always execute fresh closures
  receiverExecRef.current = (cmd: NearbyRemoteCommandPayload) => {
    switch (cmd.type) {
      case 'playTrack':
        if (cmd.track) {
          registerTracks([cmd.track], false);
          setCurrentTrackId(cmd.track.id);
          const pos = typeof cmd.time === 'number' ? cmd.time : 0;
          setCurrentTime(pos);
          setWorkerTime(pos);
          setIsPlaying(true);
          void audioEngine.playTrack(cmd.track, pos, true);
          showNearbyNotice(
            {
              id: `played-${Date.now()}-${cmd.track.id}`,
              type: 'played',
              headline: `Played - ${cmd.track.title} by ${cmd.track.artist}`,
              subline: 'Streaming from connected controller',
              artworkUrl: cmd.track.artworkUrl,
            },
            7500
          );
        }
        break;
      case 'togglePlay':
        if (isPlayingRef.current) {
          audioEngine.pause();
          setIsPlaying(false);
        } else {
          void audioEngine.resume();
          setIsPlaying(true);
        }
        break;
      case 'setPlaying':
        if (cmd.playing === false) {
          audioEngine.pause();
          setIsPlaying(false);
        } else if (cmd.playing === true) {
          if (currentTimeRef.current === 0 && currentTrack) {
            void audioEngine.playTrack(currentTrack, 0, true);
          } else {
            void audioEngine.resume();
          }
          setIsPlaying(true);
        }
        break;
      case 'seek':
        if (typeof cmd.time === 'number') {
          audioEngine.seekTo(cmd.time);
          setCurrentTime(cmd.time);
          setWorkerTime(cmd.time);
          timingWorkerRef.current?.postMessage({
            type: 'sync',
            time: cmd.time,
            duration: playbackDuration || currentTrack?.duration || 180,
            isPlaying: isPlayingRef.current,
            playbackRate: playbackRateRef.current,
          });
        }
        break;
      case 'nextTrack':
        nextTrack();
        break;
      case 'prevTrack':
        prevTrack();
        break;
      case 'setShuffle':
        if (typeof cmd.shuffle === 'boolean') {
          setShuffle(cmd.shuffle);
          showToast(cmd.shuffle ? 'Smart similar shuffle enabled' : 'Shuffle disabled');
        }
        break;
      case 'setRepeat':
        if (cmd.repeat === 'off' || cmd.repeat === 'all' || cmd.repeat === 'one') {
          setRepeat(cmd.repeat);
          showToast(
            cmd.repeat === 'one'
              ? 'Repeat track'
              : cmd.repeat === 'all'
              ? 'Repeat queue'
              : 'Repeat off'
          );
        }
        break;
      case 'volume':
        if (typeof cmd.volume === 'number') {
          const v = Math.max(0, Math.min(1, cmd.volume));
          setVolumeState(v);
          if (v > 0) setIsMuted(false);
          audioEngine.setVolume(v, v === 0);
        }
        break;
      case 'setMuted':
        if (typeof cmd.muted === 'boolean') {
          setIsMuted(cmd.muted);
          audioEngine.setVolume(volume, cmd.muted);
        }
        break;
      case 'setPlaybackRate':
        if (typeof cmd.playbackRate === 'number') {
          const clampedRate = Number(Math.max(0.5, Math.min(2, cmd.playbackRate)).toFixed(2));
          setPlaybackRateState(clampedRate);
          audioEngine.setPlaybackRate(clampedRate);
          timingWorkerRef.current?.postMessage({
            type: 'sync',
            time: currentTimeRef.current,
            duration: playbackDuration || currentTrack?.duration || 180,
            isPlaying: isPlayingRef.current,
            playbackRate: clampedRate,
          });
        }
        break;
      case 'setAudioProfile':
        if (
          cmd.audioProfile === 'flat' ||
          cmd.audioProfile === 'speech' ||
          cmd.audioProfile === 'instrumental' ||
          cmd.audioProfile === 'rock' ||
          cmd.audioProfile === 'stadium'
        ) {
          setAudioProfileState(cmd.audioProfile);
          audioEngine.setAudioProfile(cmd.audioProfile);
        }
        break;
      case 'setLyricsFormat':
        if (cmd.lyricsFormat === 'lbl' || cmd.lyricsFormat === 'wbw') {
          setLyricsFormatState(cmd.lyricsFormat);
        }
        break;
      case 'setLyricOffset':
        if (typeof cmd.lyricOffset === 'number') {
          setLyricOffset(Number(Math.max(-15, Math.min(15, cmd.lyricOffset)).toFixed(1)));
        }
        break;
      case 'adjustLyricOffset':
        if (typeof cmd.delta === 'number') {
          setLyricOffset((prev) => Number(Math.max(-15, Math.min(15, prev + cmd.delta!)).toFixed(1)));
        }
        break;
      case 'setShowTranslatedLyrics':
        if (typeof cmd.enabled === 'boolean') {
          setShowTranslatedLyricsState(cmd.enabled);
        }
        break;
      case 'setShowRomanizedLyrics':
        if (typeof cmd.enabled === 'boolean') {
          setShowRomanizedLyricsState(cmd.enabled);
        }
        break;
      case 'cycleLyricProvider':
        cycleLyricProvider(cmd.dir === -1 ? -1 : 1);
        break;
      case 'refetchLyrics':
        void refetchLyrics(cmd.trackId, cmd.providerId);
        break;
      case 'toggleTrackProvider':
        if (cmd.trackId && cmd.providerId) {
          toggleProviderForTrack(cmd.trackId, cmd.providerId);
        }
        break;
      case 'resetTrackProviderOverrides':
        if (cmd.trackId) {
          resetTrackProviderOverrides(cmd.trackId);
        }
        break;
      case 'reorderQueuePlayNext':
        if (cmd.trackId) {
          reorderQueuePlayNext(cmd.trackId);
        }
        break;
      case 'toggleLike':
        if (cmd.track) {
          void toggleTrackReaction(cmd.track, 'like');
        } else if (currentTrack) {
          void toggleTrackReaction(currentTrack, 'like');
        }
        break;
      case 'setAutoSongEffects':
        if (typeof cmd.enabled === 'boolean') setAutoSongEffects(cmd.enabled);
        break;
      case 'setAdaptiveAlbumColor':
        if (typeof cmd.enabled === 'boolean') setAdaptiveAlbumColor(cmd.enabled);
        break;
      default:
        break;
    }
  };

  const updateLyricLine = useCallback(
    (trackId: string, lineId: string, updates: Partial<LyricLine>) => {
      setLyricsMap((prev) => {
        const list = prev[trackId] || [];
        return {
          ...prev,
          [trackId]: list.map((line) => {
            if (line.id !== lineId) return line;
            const merged = { ...line, ...updates };
            // If text changed, drop stale word timestamps rather than fabricating fake ones
            if (updates.text !== undefined && updates.text !== line.text) {
              const { words: _dropped, ...rest } = merged;
              return rest;
            }
            // If only timestamp shifted on a word-synced line, shift existing real word cues by delta
            if (
              updates.time !== undefined &&
              updates.time !== line.time &&
              Array.isArray(line.words) &&
              line.words.length > 0
            ) {
              const delta = updates.time - line.time;
              return {
                ...merged,
                words: line.words.map((w) => ({
                  ...w,
                  start: Number(Math.max(0, w.start + delta).toFixed(3)),
                  end: Number(Math.max(0.05, w.end + delta).toFixed(3)),
                })),
              };
            }
            return merged;
          }),
        };
      });
    },
    []
  );

  const addLyricLine = useCallback(
    (trackId: string, text: string, time: number): LyricLine => {
      // Create a pure line-level timestamp without inventing fake word timings
      const newLine: LyricLine = {
        id: `line-${Date.now()}`,
        time: Number(time.toFixed(2)),
        text,
      };
      setLyricsMap((prev) => {
        const list = prev[trackId] || [];
        return {
          ...prev,
          [trackId]: [...list, newLine].sort((a, b) => a.time - b.time),
        };
      });
      setLyricsStatus('synced');
      return newLine;
    },
    []
  );

  const importLrcContent = useCallback(
    (trackId: string, rawText: string, sourceLabel = 'Imported .LRC'): { ok: boolean; count: number } => {
      const target = tracks.find((t) => t.id === trackId) || currentTrack;
      const parsed = parseLrcTextContent(rawText, target?.duration || playbackDuration || 180);
      if (parsed.status === 'empty' || parsed.lines.length === 0) {
        showToast('No valid lyric lines detected in pasted text, .lrc, or .lyrics.json file');
        return { ok: false, count: 0 };
      }
      setLyricsMap((prev) => ({
        ...prev,
        [trackId]: parsed.lines,
      }));
      setLyricsStatus(parsed.status === 'synced' ? 'synced' : 'plain');
      if (parsed.hasWordTags) setLyricsFormat('wbw');
      if (showTranslatedLyrics) {
        void translateLyricsForTrack(trackId, parsed.lines);
      }
      showToast(`${sourceLabel}: loaded ${parsed.lines.length} lyric lines`);
      if (target) {
        appendActivityLog(sourceLabel, target.title, `${parsed.lines.length} lines loaded into Studio`);
      }
      return { ok: true, count: parsed.lines.length };
    },
    [tracks, currentTrack, playbackDuration, showTranslatedLyrics, translateLyricsForTrack, showToast, appendActivityLog]
  );

  const autoSyncLyrics = useCallback(
    (trackId: string) => {
      const track = tracks.find((t) => t.id === trackId) || currentTrack;
      if (!track || !track.bpm) {
        showToast('Live BPM not reported for this track — use Tap to Sync (Spacebar)');
        return;
      }
      const beatSec = 60 / track.bpm;
      setLyricsMap((prev) => {
        const list = prev[trackId] || [];
        const aligned = list.map((line) => {
          const snapped = Number((Math.round(line.time / beatSec) * beatSec).toFixed(2));
          const delta = snapped - line.time;
          return {
            ...line,
            time: snapped,
            ...(line.words && line.words.length > 0
              ? {
                  words: line.words.map((w) => ({
                    ...w,
                    start: Number(Math.max(0, w.start + delta).toFixed(3)),
                    end: Number(Math.max(0.05, w.end + delta).toFixed(3)),
                  })),
                }
              : {}),
          };
        });
        return { ...prev, [trackId]: aligned };
      });
      showToast(`Aligned lyric stems to ${track.bpm} BPM grid`);
    },
    [tracks, currentTrack, showToast]
  );

  const saveCustomLyricsToCloud = useCallback(
    async (trackId: string) => {
      if (isGuest || !authUser || !getRaarkkSessionToken()) {
        showToast('Saved locally — sign in to sync lyrics to Raarkk Cloud');
        return;
      }
      const lines = (lyricsMap[trackId] || []).slice(0, 300).map((l) => ({
        id: l.id,
        time: l.time,
        text: l.text.slice(0, 200),
      }));
      if (lines.length === 0) {
        showToast('Add or import lyric lines before saving to Cloud');
        return;
      }
      try {
        const res = await authFetch(`/api/cloud/lyrics/${encodeURIComponent(trackId)}`, {
          method: 'POST',
          body: JSON.stringify({
            format: lyricsFormat,
            providerId: activeProviderId.slice(0, 64) || 'unison',
            offsetSeconds: Math.max(-60, Math.min(60, lyricOffset)),
            lines,
          }),
        });
        if (!res.ok) throw new Error('Cloud lyric save failed');
        showToast('Custom lyrics saved to Raarkk Cloud');
      } catch {
        showToast('Unable to save lyrics to Raarkk Cloud right now');
      }
    },
    [isGuest, authUser, lyricsMap, lyricsFormat, activeProviderId, lyricOffset, showToast]
  );

  const toggleProviderEnabled = useCallback((id: string) => {
    setProviders((prev) =>
      prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p))
    );
  }, []);

  const moveProvider = useCallback((fromIndex: number, toIndex: number) => {
    setProviders((prev) => {
      if (toIndex < 0 || toIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return copy;
    });
  }, []);

  const addCustomProvider = useCallback(
    (nickname: string, supportsWordByWord: boolean) => {
      const clean = nickname.trim().slice(0, 24);
      if (!clean) return;
      const id = `custom-${clean.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-3)}`;
      const code = clean.slice(0, 2).toUpperCase();
      setProviders((prev) => [
        ...prev,
        {
          id,
          nickname: clean,
          code,
          tag: supportsWordByWord ? 'CUSTOM · WBW' : 'CUSTOM · LBL',
          description: 'User-configured custom lyric relay nickname',
          enabled: true,
          supportsWordByWord,
          isCustom: true,
        },
      ]);
      showToast(`Added lyric provider "${clean}"`);
    },
    [showToast]
  );

  // Offline Cache + Real Audio Download + Exports
  const offlineCacheRef = useRef(offlineCache);
  offlineCacheRef.current = offlineCache;
  const lyricsMapRef = useRef(lyricsMap);
  lyricsMapRef.current = lyricsMap;

  const cacheTrackOffline = useCallback(
    async (trackOrId: Track | string) => {
      const target =
        typeof trackOrId === 'string'
          ? tracks.find((t) => t.id === trackOrId) ||
            offlineCacheRef.current[trackOrId]?.track ||
            currentTrack
          : trackOrId;
      if (!target) return;

      if (isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        showToast('Downloading song audio requires an internet connection');
        return;
      }

      if (downloadingIdsRef.current.has(target.id)) {
        return;
      }

      const existingCache = offlineCacheRef.current;
      const alreadyCached = Boolean(existingCache[target.id]);
      if (
        isGuest &&
        !alreadyCached &&
        Object.keys(existingCache).length >= GUEST_OFFLINE_CACHE_LIMIT
      ) {
        showToast(
          `Guest accounts can cache up to ${GUEST_OFFLINE_CACHE_LIMIT} tracks offline. Sign in with Raarkk Cloud for unlimited caching.`
        );
        return;
      }

      downloadingIdsRef.current.add(target.id);
      registerTracks([target], false);
      const provName = providers.find((p) => p.id === activeProviderId)?.nickname || 'Unison';

      setActiveDownloads((prev) => ({
        ...prev,
        [target.id]: {
          trackId: target.id,
          title: target.title,
          artist: target.artist,
          artworkUrl: target.artworkUrl,
          progress: 2,
          loadedBytes: 0,
          totalBytes: 0,
          status: 'downloading',
        },
      }));

      try {
        // Preload lyrics for the exact selected track (never overwrite track identity with a substituted video ID)
        const lyricsPromise =
          (lyricsMapRef.current[target.id] || []).length > 0
            ? Promise.resolve(lyricsMapRef.current[target.id])
            : fetch(
                `/api/lyrics/fetch?${new URLSearchParams({
                  title: target.title,
                  artist: target.artist,
                  duration: String(target.duration || 0),
                  provider: provName,
                }).toString()}`
              )
                .then(async (r) => {
                  if (!r.ok) return [] as LyricLine[];
                  const d = (await r.json()) as {
                    matches?: LyricMatchCandidate[];
                    lines?: LyricLine[];
                  };
                  const picked = d.matches?.[0]?.lines || d.lines || [];
                  if (picked.length > 0) {
                    setLyricsMap((prev) => ({ ...prev, [target.id]: picked }));
                  }
                  return picked;
                })
                .catch(() => [] as LyricLine[]);

        const dlParams = new URLSearchParams({
          trackId: target.id,
          ...(target.streamUrl ? { streamUrl: target.streamUrl } : {}),
        });

        const [dlResult, resolvedLyrics] = await Promise.all([
          downloadAudioWithMetadata(
            `/api/audio/download?${dlParams.toString()}`,
            (info) => {
              setActiveDownloads((prev) => {
                const cur = prev[target.id];
                if (!cur) return prev;
                return {
                  ...prev,
                  [target.id]: {
                    ...cur,
                    loadedBytes: info.loadedBytes,
                    totalBytes: info.totalBytes,
                    progress: info.progress,
                    status: 'downloading',
                  },
                };
              });
            },
            undefined,
            target.duration
          ),
          lyricsPromise,
        ]);

        const { blob, audioKind, probedDurationSec } = dlResult;
        setActiveDownloads((prev) => {
          const cur = prev[target.id];
          if (!cur) return prev;
          return {
            ...prev,
            [target.id]: {
              ...cur,
              progress: 99,
              loadedBytes: blob.size,
              totalBytes: blob.size,
              audioKind,
              status: 'saving',
            },
          };
        });

        const resolvedTrack: Track = {
          ...target,
          audioKind,
        };
        await saveOfflineAudioBlob(resolvedTrack.id, blob, {
          streamUrl: resolvedTrack.streamUrl,
          youtubeVideoId: resolvedTrack.youtubeVideoId,
          expectedTitle: resolvedTrack.title,
          audioKind,
        });
        setOfflineAudioIds((prev) => {
          const next = new Set(prev);
          next.add(resolvedTrack.id);
          return next;
        });

        setOfflineCache((prevCache) => {
          const res = cacheTrackWithLyrics(
            prevCache,
            resolvedTrack,
            resolvedLyrics,
            lyricsFormat,
            provName,
            isGuest,
            {
              hasOfflineAudio: true,
              audioSizeBytes: blob.size,
              audioMimeType: blob.type || 'audio/mp4',
              audioKind,
            }
          );
          return res.ok ? res.cache : prevCache;
        });

        setActiveDownloads((prev) => {
          const cur = prev[target.id];
          if (!cur) return prev;
          return {
            ...prev,
            [target.id]: {
              ...cur,
              progress: 100,
              loadedBytes: blob.size,
              totalBytes: blob.size,
              audioKind,
              status: 'done',
            },
          };
        });

        if (audioKind === 'preview_30s') {
          const durText = probedDurationSec ? `${Math.round(probedDurationSec)}s` : '30s';
          showToast(
            `Saved "${resolvedTrack.title}" as ${durText} Preview (${formatBytes(blob.size)}). Full-length audio unavailable from catalog — attach a local file to upgrade.`
          );
        } else {
          showToast(
            `Downloaded "${resolvedTrack.title}" (${formatBytes(blob.size)}) for offline playback`
          );
        }
        appendActivityLog(
          audioKind === 'preview_30s' ? 'Downloaded 30s Preview' : 'Downloaded Offline Audio',
          resolvedTrack.title,
          `${formatBytes(blob.size)} · ${resolvedLyrics.length} lyric lines (${provName})`
        );

        setTimeout(() => {
          setActiveDownloads((prev) => {
            if (prev[target.id]?.status !== 'done') return prev;
            const next = { ...prev };
            delete next[target.id];
            return next;
          });
        }, 2200);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Download failed';
        setActiveDownloads((prev) => ({
          ...prev,
          [target.id]: {
            trackId: target.id,
            title: target.title,
            artist: target.artist,
            artworkUrl: target.artworkUrl,
            progress: 0,
            loadedBytes: 0,
            totalBytes: 0,
            status: 'error',
            error: msg,
          },
        }));
        showToast(`Could not download "${target.title}": ${msg}`);
        setTimeout(() => {
          setActiveDownloads((prev) => {
            if (prev[target.id]?.status !== 'error') return prev;
            const next = { ...prev };
            delete next[target.id];
            return next;
          });
        }, 4000);
      } finally {
        downloadingIdsRef.current.delete(target.id);
      }
    },
    [
      tracks,
      currentTrack,
      isOffline,
      registerTracks,
      providers,
      activeProviderId,
      lyricsFormat,
      isGuest,
      showToast,
      appendActivityLog,
    ]
  );

  cacheTrackOfflineRef.current = cacheTrackOffline;

  // Device-Owned Local Music Folder Storage Actions
  const applyLocalScanResults = useCallback(
    (result: { tracks: LocalFolderTrack[]; subfolders: string[]; playlistTags: string[] }) => {
      setLocalFolderTracks(result.tracks);
      setLocalFolderSubfolders((prev) => {
        const merged = new Set([...prev, ...result.subfolders]);
        return Array.from(merged).sort((a, b) => a.localeCompare(b));
      });
      setLocalFolderPlaylistTags(result.playlistTags);
      if (result.tracks.length > 0) {
        registerTracks(
          result.tracks.map((lt) => lt.track),
          false
        );
        setLyricsMap((prev) => {
          const next = { ...prev };
          for (const lt of result.tracks) {
            if (lt.lyrics.length > 0) {
              next[lt.id] = lt.lyrics;
            }
          }
          return next;
        });
      }
    },
    [registerTracks]
  );

  const rescanLocalMusicFolder = useCallback(async () => {
    setLocalFolderScanning(true);
    setLocalFolderError(null);
    try {
      const scan = await scanLocalMusicFolder(localFolderConfig.mode, localDirHandleRef.current);
      setLocalFolderSubfolders(scan.subfolders);
      applyLocalScanResults(scan);
      const updated = await updateLocalFolderPreferences(
        localFolderConfig,
        { lastScannedAt: new Date().toISOString() },
        localDirHandleRef.current
      );
      setLocalFolderConfig(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to scan local music folder';
      setLocalFolderError(msg);
      showToast(msg);
    } finally {
      setLocalFolderScanning(false);
    }
  }, [localFolderConfig, applyLocalScanResults, showToast]);

  useEffect(() => {
    audioEngine.setLocalBlobResolver(resolveLocalFolderAudioBlob);
    let cancelled = false;
    void (async () => {
      try {
        const init = await getInitialLocalFolderState();
        if (cancelled) return;
        localDirHandleRef.current = init.dirHandle;
        setLocalFolderConfig(init.config);
        if (
          init.config.permissionState === 'ready' ||
          init.config.permissionState === 'fallback_ready'
        ) {
          setLocalFolderScanning(true);
          const scan = await scanLocalMusicFolder(init.config.mode, init.dirHandle);
          if (cancelled) return;
          setLocalFolderSubfolders(scan.subfolders);
          applyLocalScanResults(scan);
        }
      } catch {
        // ignore startup scan error
      } finally {
        if (!cancelled) setLocalFolderScanning(false);
      }
    })();
    return () => {
      cancelled = true;
      audioEngine.setLocalBlobResolver(null);
    };
  }, [applyLocalScanResults]);

  const createOrPickLocalMusicFolder = useCallback(
    async (folderName: string) => {
      setLocalFolderError(null);
      const res = await pickParentAndCreateNamedMusicFolder(
        folderName,
        localFolderConfig.includeMetadataJson
      );
      if (res.status === 'cancelled') {
        return { ok: false, cancelled: true };
      }
      if (res.status === 'fallback_required') {
        const fbConfig = await activateFallbackMusicFolder(
          folderName,
          localFolderConfig.includeMetadataJson
        );
        localDirHandleRef.current = null;
        setLocalFolderConfig(fbConfig);
        setLocalFolderError(res.message);
        const scan = await scanLocalMusicFolder('fallback', null);
        setLocalFolderSubfolders(scan.subfolders);
        applyLocalScanResults(scan);
        showToast('Activated Device Fallback Folder (paired downloads + local vault)');
        return { ok: true, message: res.message };
      }
      localDirHandleRef.current = res.dirHandle;
      setLocalFolderConfig(res.config);
      setLocalFolderScanning(true);
      try {
        const scan = await scanLocalMusicFolder('fs_access', res.dirHandle);
        setLocalFolderSubfolders(scan.subfolders);
        applyLocalScanResults(scan);
        showToast(`Connected local folder "${res.config.folderName}" (${scan.tracks.length} songs)`);
        return { ok: true };
      } finally {
        setLocalFolderScanning(false);
      }
    },
    [localFolderConfig.includeMetadataJson, applyLocalScanResults, showToast]
  );

  const enableFallbackLocalMusicFolder = useCallback(
    async (folderName?: string) => {
      const fbConfig = await activateFallbackMusicFolder(
        folderName || localFolderConfig.folderName,
        localFolderConfig.includeMetadataJson
      );
      localDirHandleRef.current = null;
      setLocalFolderConfig(fbConfig);
      setLocalFolderError(null);
      const scan = await scanLocalMusicFolder('fallback', null);
      setLocalFolderSubfolders(scan.subfolders);
      applyLocalScanResults(scan);
      showToast(`Using "${fbConfig.folderName}" in offline browser vault + paired downloads`);
    },
    [localFolderConfig.folderName, localFolderConfig.includeMetadataJson, applyLocalScanResults, showToast]
  );

  const reconnectLocalMusicFolder = useCallback(async () => {
    if (!localDirHandleRef.current) return false;
    const perm = await requestDirectoryPermission(localDirHandleRef.current, 'readwrite');
    if (perm !== 'granted') {
      setLocalFolderError('Folder access permission was not granted.');
      showToast('Permission is required to read and save music files in your folder');
      return false;
    }
    setLocalFolderError(null);
    setLocalFolderConfig((prev) => ({ ...prev, permissionState: 'ready' }));
    setLocalFolderScanning(true);
    try {
      const scan = await scanLocalMusicFolder('fs_access', localDirHandleRef.current);
      setLocalFolderSubfolders(scan.subfolders);
      applyLocalScanResults(scan);
      showToast(`Reconnected "${localFolderConfig.folderName}" (${scan.tracks.length} songs)`);
      return true;
    } finally {
      setLocalFolderScanning(false);
    }
  }, [localFolderConfig.folderName, applyLocalScanResults, showToast]);

  const disconnectLocalMusicFolder = useCallback(async () => {
    localDirHandleRef.current = null;
    await clearStoredLocalFolderConfig();
    setLocalFolderTracks([]);
    setLocalFolderSubfolders([]);
    setLocalFolderPlaylistTags([]);
    setLocalFolderError(null);
    setLocalFolderConfig({
      folderName: 'Raarkk Music',
      mode: supportsFileSystemAccess() ? 'fs_access' : 'fallback',
      permissionState: 'unconfigured',
      includeMetadataJson: true,
      fsSupported: supportsFileSystemAccess(),
    });
    showToast('Disconnected local music folder (files on device untouched)');
  }, [showToast]);

  const setLocalFolderIncludeJson = useCallback(
    async (include: boolean) => {
      const next = await updateLocalFolderPreferences(
        localFolderConfig,
        { includeMetadataJson: include },
        localDirHandleRef.current
      );
      setLocalFolderConfig(next);
    },
    [localFolderConfig]
  );

  const createLocalMusicSubfolder = useCallback(
    async (name: string) => {
      const clean = normalizeSubfolderPath(name);
      if (!clean) return { ok: false, message: 'Enter a valid subfolder name' };
      if (localFolderConfig.mode === 'fs_access' && localDirHandleRef.current) {
        if (localFolderConfig.permissionState !== 'ready') {
          const granted = await reconnectLocalMusicFolder();
          if (!granted) return { ok: false, message: 'Grant folder access first' };
        }
        await createSubfolderInDirectory(localDirHandleRef.current, clean);
      }
      setLocalFolderSubfolders((prev) =>
        Array.from(new Set([...prev, clean])).sort((a, b) => a.localeCompare(b))
      );
      showToast(`Subfolder "${clean}" ready`);
      return { ok: true, subfolder: clean };
    },
    [localFolderConfig, reconnectLocalMusicFolder, showToast]
  );

  const saveTrackToLocalFolder = useCallback(
    async (
      trackOrId: Track | string,
      options?: { subfolder?: string; playlistTags?: string[] }
    ) => {
      const target =
        typeof trackOrId === 'string'
          ? tracks.find((t) => t.id === trackOrId) ||
            offlineCacheRef.current[trackOrId]?.track ||
            currentTrack
          : trackOrId;
      if (!target) return { ok: false, message: 'Track not found' };

      let activeMode = localFolderConfig.mode;
      let activeHandle = localDirHandleRef.current;

      if (localFolderConfig.permissionState === 'unconfigured') {
        const fb = await activateFallbackMusicFolder(
          localFolderConfig.folderName,
          localFolderConfig.includeMetadataJson
        );
        setLocalFolderConfig(fb);
        activeMode = 'fallback';
        activeHandle = null;
      } else if (
        localFolderConfig.mode === 'fs_access' &&
        localFolderConfig.permissionState === 'needs_permission'
      ) {
        const granted = await reconnectLocalMusicFolder();
        if (!granted) {
          return { ok: false, message: 'Grant folder permission to save files locally' };
        }
        activeHandle = localDirHandleRef.current;
      }

      if (downloadingIdsRef.current.has(target.id)) {
        return { ok: false, message: 'Download already in progress' };
      }

      downloadingIdsRef.current.add(target.id);
      const provName = providers.find((p) => p.id === activeProviderId)?.nickname || 'Unison';
      setActiveDownloads((prev) => ({
        ...prev,
        [target.id]: {
          trackId: target.id,
          title: target.title,
          artist: target.artist,
          artworkUrl: target.artworkUrl,
          progress: 5,
          loadedBytes: 0,
          totalBytes: 0,
          status: 'downloading',
        },
      }));

      try {
        // Reuse existing offline audio blob if already cached locally to avoid duplicate API requests
        let audioBlob = await resolveLocalFolderAudioBlob(target.id);
        let audioKind: 'full' | 'preview_30s' = target.audioKind || 'full';

        if (!audioBlob) {
          const cachedBlob = await getOfflineAudioBlob(target.id, {
            id: target.id,
            streamUrl: target.streamUrl,
            youtubeVideoId: target.youtubeVideoId,
            title: target.title,
          });
          if (cachedBlob) {
            audioBlob = cachedBlob;
            const cachedKind = offlineCacheRef.current[target.id]?.audioKind;
            if (cachedKind) {
              audioKind = cachedKind;
            } else {
              const dur = await probeAudioBlobDurationSec(cachedBlob);
              if (dur && dur > 0 && dur <= 35 && (!target.duration || target.duration >= 55)) {
                audioKind = 'preview_30s';
              }
            }
          }
        }

        if (!audioBlob) {
          if (isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
            throw new Error('Internet connection required to download uncached audio');
          }
          const dlParams = new URLSearchParams({
            trackId: target.id,
            ...(target.streamUrl ? { streamUrl: target.streamUrl } : {}),
          });
          const dlRes = await downloadAudioWithMetadata(
            `/api/audio/download?${dlParams.toString()}`,
            (info) => {
              setActiveDownloads((prev) => {
                const cur = prev[target.id];
                if (!cur) return prev;
                return {
                  ...prev,
                  [target.id]: {
                    ...cur,
                    loadedBytes: info.loadedBytes,
                    totalBytes: info.totalBytes,
                    progress: info.progress,
                    status: 'downloading',
                  },
                };
              });
            },
            undefined,
            target.duration
          );
          audioBlob = dlRes.blob;
          audioKind = dlRes.audioKind;
        }

        let resolvedLyrics = lyricsMapRef.current[target.id] || [];
        if (
          resolvedLyrics.length === 0 &&
          !(isOffline || (typeof navigator !== 'undefined' && !navigator.onLine))
        ) {
          resolvedLyrics = await fetch(
            `/api/lyrics/fetch?${new URLSearchParams({
              title: target.title,
              artist: target.artist,
              duration: String(target.duration || 0),
              provider: provName,
            }).toString()}`
          )
            .then(async (r) => {
              if (!r.ok) return [] as LyricLine[];
              const d = (await r.json()) as { matches?: LyricMatchCandidate[]; lines?: LyricLine[] };
              return d.matches?.[0]?.lines || d.lines || [];
            })
            .catch(() => [] as LyricLine[]);
          if (resolvedLyrics.length > 0) {
            setLyricsMap((prev) => ({ ...prev, [target.id]: resolvedLyrics }));
          }
        }

        setActiveDownloads((prev) => {
          const cur = prev[target.id];
          if (!cur) return prev;
          return {
            ...prev,
            [target.id]: {
              ...cur,
              progress: 98,
              loadedBytes: audioBlob.size,
              totalBytes: audioBlob.size,
              audioKind,
              status: 'saving',
            },
          };
        });

        const { localTrack, writtenFiles } = await saveTrackFilesToLocalStorage({
          mode: activeMode,
          dirHandle: activeHandle,
          track: target,
          audioBlob,
          lyrics: resolvedLyrics,
          includeMetadataJson: localFolderConfig.includeMetadataJson,
          subfolder: options?.subfolder || '',
          audioKind,
          playlistTags: options?.playlistTags || [],
        });

        setLocalFolderTracks((prev) => {
          const filtered = prev.filter((item) => item.id !== localTrack.id);
          return [localTrack, ...filtered];
        });
        if (localTrack.subfolder) {
          setLocalFolderSubfolders((prev) =>
            Array.from(new Set([...prev, localTrack.subfolder])).sort((a, b) => a.localeCompare(b))
          );
        }
        if (localTrack.playlistTags.length > 0) {
          setLocalFolderPlaylistTags((prev) =>
            Array.from(new Set([...prev, ...localTrack.playlistTags])).sort((a, b) => a.localeCompare(b))
          );
        }
        registerTracks([localTrack.track], false);
        if (localTrack.lyrics.length > 0) {
          setLyricsMap((prev) => ({ ...prev, [localTrack.id]: localTrack.lyrics }));
        }

        setActiveDownloads((prev) => {
          const cur = prev[target.id];
          if (!cur) return prev;
          return {
            ...prev,
            [target.id]: {
              ...cur,
              progress: 100,
              loadedBytes: audioBlob.size,
              totalBytes: audioBlob.size,
              audioKind,
              status: 'done',
            },
          };
        });

        const msg =
          audioKind === 'preview_30s'
            ? `Saved "${target.title}" as 30s Preview (${writtenFiles.join(' + ')}). Full audio unavailable — upgrade anytime in Local Folder.`
            : `Saved ${writtenFiles.join(' + ')} to "${localFolderConfig.folderName}"`;
        showToast(msg);
        appendActivityLog(
          audioKind === 'preview_30s' ? 'Saved 30s Preview Locally' : 'Saved to Local Folder',
          target.title,
          `${writtenFiles.join(', ')} (${formatBytes(audioBlob.size)})`
        );

        setTimeout(() => {
          setActiveDownloads((prev) => {
            if (prev[target.id]?.status !== 'done') return prev;
            const next = { ...prev };
            delete next[target.id];
            return next;
          });
        }, 2400);

        return { ok: true, audioKind, message: msg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to save to local folder';
        setActiveDownloads((prev) => ({
          ...prev,
          [target.id]: {
            trackId: target.id,
            title: target.title,
            artist: target.artist,
            artworkUrl: target.artworkUrl,
            progress: 0,
            loadedBytes: 0,
            totalBytes: 0,
            status: 'error',
            error: msg,
          },
        }));
        showToast(msg);
        setTimeout(() => {
          setActiveDownloads((prev) => {
            if (prev[target.id]?.status !== 'error') return prev;
            const next = { ...prev };
            delete next[target.id];
            return next;
          });
        }, 4000);
        return { ok: false, message: msg };
      } finally {
        downloadingIdsRef.current.delete(target.id);
      }
    },
    [
      tracks,
      currentTrack,
      localFolderConfig,
      reconnectLocalMusicFolder,
      providers,
      activeProviderId,
      isOffline,
      registerTracks,
      showToast,
      appendActivityLog,
    ]
  );

  const updateLocalMusicTrackOrg = useCallback(
    async (
      localTrackId: string,
      updates: { newSubfolder: string; newPlaylistTags: string[]; newStem?: string }
    ) => {
      const existing = localFolderTracks.find((item) => item.id === localTrackId);
      if (!existing) return { ok: false, message: 'Track not found in local folder' };
      if (
        localFolderConfig.mode === 'fs_access' &&
        localFolderConfig.permissionState !== 'ready'
      ) {
        const granted = await reconnectLocalMusicFolder();
        if (!granted) return { ok: false, message: 'Folder access required to organize files' };
      }
      try {
        const updated = await updateLocalFolderTrackOrganization({
          mode: localFolderConfig.mode,
          dirHandle: localDirHandleRef.current,
          item: existing,
          newSubfolder: updates.newSubfolder,
          newPlaylistTags: updates.newPlaylistTags,
          newStem: updates.newStem,
        });
        setLocalFolderTracks((prev) => {
          const next = prev.map((item) => (item.id === localTrackId ? updated : item));
          const allTags = new Set<string>();
          next.forEach((item) => item.playlistTags.forEach((t) => allTags.add(t)));
          setLocalFolderPlaylistTags(Array.from(allTags).sort((a, b) => a.localeCompare(b)));
          return next;
        });
        if (updated.subfolder) {
          setLocalFolderSubfolders((prev) =>
            Array.from(new Set([...prev, updated.subfolder])).sort((a, b) => a.localeCompare(b))
          );
        }
        registerTracks([updated.track], false);
        if (updated.lyrics.length > 0) {
          setLyricsMap((prev) => ({ ...prev, [updated.id]: updated.lyrics }));
        }
        showToast(`Updated "${updated.track.title}"`);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to update local song';
        showToast(msg);
        return { ok: false, message: msg };
      }
    },
    [localFolderTracks, localFolderConfig, reconnectLocalMusicFolder, registerTracks, showToast]
  );

  const upgradeLocalMusicTrackAudio = useCallback(
    async (localTrackId: string, file: File) => {
      const existing = localFolderTracks.find((item) => item.id === localTrackId);
      if (!existing) return { ok: false, message: 'Track not found in local folder' };
      if (
        localFolderConfig.mode === 'fs_access' &&
        localFolderConfig.permissionState !== 'ready'
      ) {
        const granted = await reconnectLocalMusicFolder();
        if (!granted) return { ok: false, message: 'Folder access required to update audio' };
      }
      try {
        const updated = await upgradeLocalTrackAudioFile({
          mode: localFolderConfig.mode,
          dirHandle: localDirHandleRef.current,
          item: existing,
          file,
        });
        setLocalFolderTracks((prev) => prev.map((item) => (item.id === localTrackId ? updated : item)));
        registerTracks([updated.track], false);
        showToast(
          updated.audioKind === 'preview_30s'
            ? `Updated "${updated.track.title}" (still <=34s)`
            : `Upgraded "${updated.track.title}" to Full Length audio`
        );
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to upgrade local audio file';
        showToast(msg);
        return { ok: false, message: msg };
      }
    },
    [localFolderTracks, localFolderConfig, reconnectLocalMusicFolder, registerTracks, showToast]
  );

  const deleteLocalMusicTrack = useCallback(
    async (localTrackId: string) => {
      const existing = localFolderTracks.find((item) => item.id === localTrackId);
      if (!existing) return;
      if (
        localFolderConfig.mode === 'fs_access' &&
        localFolderConfig.permissionState !== 'ready'
      ) {
        const granted = await reconnectLocalMusicFolder();
        if (!granted) return;
      }
      try {
        await deleteLocalTrackFromStorage({
          mode: localFolderConfig.mode,
          dirHandle: localDirHandleRef.current,
          item: existing,
        });
        setLocalFolderTracks((prev) => {
          const next = prev.filter((item) => item.id !== localTrackId);
          const allTags = new Set<string>();
          next.forEach((item) => item.playlistTags.forEach((t) => allTags.add(t)));
          setLocalFolderPlaylistTags(Array.from(allTags).sort((a, b) => a.localeCompare(b)));
          return next;
        });
        showToast(`Deleted "${existing.track.title}" and its paired files`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to delete local files');
      }
    },
    [localFolderTracks, localFolderConfig, reconnectLocalMusicFolder, showToast]
  );

  const importFilesToLocalMusicFolder = useCallback(
    async (files: FileList | File[], targetSubfolder?: string) => {
      const fileArray = Array.from(files || []);
      if (fileArray.length === 0) return 0;

      let activeMode = localFolderConfig.mode;
      let activeHandle = localDirHandleRef.current;

      if (localFolderConfig.permissionState === 'unconfigured') {
        const fb = await activateFallbackMusicFolder(
          localFolderConfig.folderName,
          localFolderConfig.includeMetadataJson
        );
        setLocalFolderConfig(fb);
        activeMode = 'fallback';
        activeHandle = null;
      } else if (activeMode === 'fs_access' && localFolderConfig.permissionState === 'needs_permission') {
        const granted = await reconnectLocalMusicFolder();
        if (!granted) return 0;
        activeHandle = localDirHandleRef.current;
      }

      setLocalFolderScanning(true);
      try {
        const count = await importPickedFilesToLocalStorage({
          files: fileArray,
          mode: activeMode,
          dirHandle: activeHandle,
          targetSubfolder,
        });
        const scan = await scanLocalMusicFolder(activeMode, activeHandle);
        setLocalFolderSubfolders(scan.subfolders);
        applyLocalScanResults(scan);
        showToast(
          count > 0
            ? `Imported ${count} song${count === 1 ? '' : 's'} with matched .LRC/.JSON files`
            : 'No readable audio files found in selection'
        );
        return count;
      } finally {
        setLocalFolderScanning(false);
      }
    },
    [localFolderConfig, reconnectLocalMusicFolder, applyLocalScanResults, showToast]
  );

  const playLocalFolderQueue = useCallback(
    (items: LocalFolderTrack[], startTrackId?: string) => {
      if (items.length === 0) return;
      const orderedTracks = items.map((i) => i.track);
      registerTracks(orderedTracks, false);
      setQueueOrder(orderedTracks.map((t) => t.id));
      const first = (startTrackId ? items.find((i) => i.id === startTrackId) : items[0]) || items[0];
      if (first.lyrics.length > 0) {
        setLyricsMap((prev) => ({ ...prev, [first.id]: first.lyrics }));
      }
      playTrack(first.track, 0);
    },
    [registerTracks, playTrack]
  );

  cacheTrackOfflineRef.current = cacheTrackOffline;

  const uncacheTrackOffline = useCallback(
    (trackId: string) => {
      const next = removeTrackFromCache(offlineCacheRef.current, trackId);
      setOfflineCache(next);
      setOfflineAudioIds((prev) => {
        const copy = new Set(prev);
        copy.delete(trackId);
        return copy;
      });
      void deleteOfflineAudioBlob(trackId);
      showToast('Removed downloaded song from device');
    },
    [showToast]
  );

  const attachOfflineAudioFile = useCallback(
    async (
      trackOrId: Track | string,
      file: File
    ): Promise<{ ok: boolean; message: string }> => {
      const target =
        typeof trackOrId === 'string'
          ? tracks.find((t) => t.id === trackOrId) || offlineCacheRef.current[trackOrId]?.track || currentTrack
          : trackOrId;
      if (!target) return { ok: false, message: 'Track not found' };

      const looksLikeAudio =
        isValidAudioMime(file.type) ||
        /\.(mp3|m4a|wav|flac|ogg|aac|opus|webm)$/i.test(file.name);
      if (!looksLikeAudio || file.size < 1024) {
        return { ok: false, message: 'Please pick a valid full-length audio file (.mp3, .m4a, .wav, .flac)' };
      }

      // Measure real full audio duration from the selected file
      let measuredSec = 0;
      if (typeof window !== 'undefined') {
        const objUrl = URL.createObjectURL(file);
        try {
          measuredSec = await new Promise<number>((resolve) => {
            const probe = new Audio();
            probe.preload = 'metadata';
            const timer = window.setTimeout(() => resolve(0), 4000);
            probe.onloadedmetadata = () => {
              window.clearTimeout(timer);
              resolve(Number.isFinite(probe.duration) ? Math.round(probe.duration) : 0);
            };
            probe.onerror = () => {
              window.clearTimeout(timer);
              resolve(0);
            };
            probe.src = objUrl;
          });
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      }

      const finalDuration = measuredSec > 0 ? measuredSec : target.duration;
      const updatedTrack: Track = {
        ...target,
        duration: finalDuration,
        durationFormatted: formatTime(finalDuration),
        isLocalFile: true,
        localFileName: file.name,
      };

      await saveOfflineAudioBlob(updatedTrack.id, file, {
        streamUrl: updatedTrack.streamUrl,
        youtubeVideoId: updatedTrack.youtubeVideoId,
        expectedTitle: updatedTrack.title,
        isLocalFile: true,
        fileName: file.name,
      });

      setDynamicTracks((prev) => {
        const idx = prev.findIndex((t) => t.id === updatedTrack.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = updatedTrack;
          return next;
        }
        return [...prev, updatedTrack];
      });
      setMusicPageTrack((prev) => (prev && prev.id === updatedTrack.id ? updatedTrack : prev));

      setOfflineAudioIds((prev) => {
        const next = new Set(prev);
        next.add(updatedTrack.id);
        return next;
      });

      const resolvedLyrics = lyricsMap[updatedTrack.id] || [];
      setOfflineCache((prevCache) => {
        const provName =
          providers.find((p) => p.id === activeProviderId)?.nickname || 'Local File';
        const res = cacheTrackWithLyrics(
          prevCache,
          updatedTrack,
          resolvedLyrics,
          lyricsFormat,
          provName,
          false,
          {
            hasOfflineAudio: true,
            audioSizeBytes: file.size,
            audioMimeType: file.type || 'audio/mpeg',
            isLocalUserFile: true,
          }
        );
        return res.ok ? res.cache : prevCache;
      });

      if (currentTrack?.id === updatedTrack.id && finalDuration > 0) {
        setPlaybackDuration(finalDuration);
      }

      showToast(
        `Saved full audio (${formatTime(finalDuration)} · ${formatBytes(file.size)}) for "${updatedTrack.title}"`
      );
      appendActivityLog(
        'Attached Full Offline Audio',
        updatedTrack.title,
        `${formatTime(finalDuration)} · ${formatBytes(file.size)}`
      );
      return {
        ok: true,
        message: `Attached ${formatTime(finalDuration)} full audio (${formatBytes(file.size)})`,
      };
    },
    [
      tracks,
      currentTrack,
      lyricsMap,
      providers,
      activeProviderId,
      lyricsFormat,
      showToast,
      appendActivityLog,
    ]
  );

  const exportTrackLrc = useCallback(
    (trackId: string, includeBundleHeader = false) => {
      const target = tracks.find((t) => t.id === trackId) || currentTrack;
      if (!target) return;
      const lines = lyricsMap[target.id] || [];
      exportLrcFileBlob(target, lines, includeBundleHeader);
      showToast(`Exported "${target.title}" (.LRC)`);
      appendActivityLog('Exported .LRC', target.title, `${lines.length} timed lines`);
    },
    [tracks, currentTrack, lyricsMap, showToast, appendActivityLog]
  );

  const exportTrackCompactJson = useCallback(
    (trackId: string) => {
      const target = tracks.find((t) => t.id === trackId) || currentTrack;
      if (!target) return;
      const lines = lyricsMap[target.id] || [];
      exportCompactLyricsJsonBlob(target, lines);
      showToast(`Exported "${target.title}" (.lyrics.json)`);
      appendActivityLog('Exported Compact Lyrics JSON', target.title, `${lines.length} lines`);
    },
    [tracks, currentTrack, lyricsMap, showToast, appendActivityLog]
  );

  const exportActivityCsv = useCallback(() => {
    const label = authUser?.username || hoProfile?.username || 'Guest Account';
    exportActivityLogsCsv(activityLogs, playlists, label);
    showToast('Exported activity & library as CSV');
  }, [authUser, hoProfile, activityLogs, playlists, showToast]);

  const exportActivityPdf = useCallback(() => {
    const label = authUser?.username || hoProfile?.username || 'Guest Account';
    exportActivityLogsPdf(
      activityLogs,
      playlists,
      label,
      Object.keys(offlineCache).length
    );
    showToast('Exported activity & backup report as PDF');
  }, [authUser, hoProfile, activityLogs, playlists, offlineCache, showToast]);

  // Raarkk Share Rooms (Server-backed)
  const createShareRoom = useCallback(
    async (roomName: string) => {
      if (isGuest || !authUser || !getRaarkkSessionToken()) {
        showToast('Sign in with Username or Passkey to host Share Rooms');
        return;
      }
      const cleanName = roomName.trim().slice(0, 80) || 'Raarkk Live Session';
      const trackIdVal = (currentTrack?.id || tracks[0]?.id || 'live-session').slice(0, 128);
      try {
        const res = await authFetch('/api/share/rooms', {
          method: 'POST',
          body: JSON.stringify({
            roomName: cleanName,
            currentTrackId: trackIdVal,
            playbackPosition: Math.min(7200, Math.max(0, Math.floor(currentTime))),
            isPlaying,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; room?: ShareRoomState; error?: string };
        if (!res.ok || !data.ok || !data.room) {
          throw new Error(data.error || 'Could not create room');
        }
        setActiveRoom(data.room);
        setActiveRoomId(data.room.id);
        setRoomMessages([]);
        showToast(`Created Raarkk Share Room "${cleanName}"`);
        appendActivityLog('Hosted Share Room', cleanName, `Room ID: ${data.room.id}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to host Share Room');
      }
    },
    [isGuest, authUser, currentTrack, tracks, currentTime, isPlaying, showToast, appendActivityLog]
  );

  const joinShareRoom = useCallback(
    (roomId: string) => {
      if (isGuest || !authUser || !getRaarkkSessionToken()) {
        showToast('Sign in to join live Share Rooms');
        return;
      }
      setActiveRoomId(safeDocId(roomId));
      showToast(`Connected to room ${roomId}`);
    },
    [isGuest, authUser, showToast]
  );

  const leaveShareRoom = useCallback(() => {
    setActiveRoomId(null);
    setActiveRoom(null);
    setRoomMessages([]);
    showToast('Left Raarkk Share Room');
  }, [showToast]);

  const toggleRoomPlayPause = useCallback(async () => {
    togglePlay();
    if (!activeRoom || !authUser || activeRoom.hostId !== authUser.uid) return;
    try {
      const res = await authFetch(`/api/share/rooms/${encodeURIComponent(activeRoom.id)}/update`, {
        method: 'POST',
        body: JSON.stringify({
          action: 'playback',
          isPlaying: !isPlaying,
          playbackPosition: Math.min(7200, Math.max(0, Math.floor(currentTime))),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { room?: ShareRoomState };
        if (data.room) setActiveRoom(data.room);
      }
    } catch {
      // ignore
    }
  }, [togglePlay, activeRoom, authUser, isPlaying, currentTime]);

  const roomSelectTrack = useCallback(
    async (trackId: string) => {
      playTrack(trackId, 0);
      if (!activeRoom || !authUser || activeRoom.hostId !== authUser.uid) return;
      try {
        const res = await authFetch(`/api/share/rooms/${encodeURIComponent(activeRoom.id)}/update`, {
          method: 'POST',
          body: JSON.stringify({
            action: 'playback',
            currentTrackId: trackId.slice(0, 128),
            playbackPosition: 0,
            isPlaying: true,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { room?: ShareRoomState };
          if (data.room) setActiveRoom(data.room);
        }
      } catch {
        // ignore
      }
    },
    [playTrack, activeRoom, authUser]
  );

  const upvoteRoomQueueItem = useCallback(
    async (itemId: string) => {
      if (!activeRoom || !authUser || isGuest) {
        showToast('Sign in to upvote tracks');
        return;
      }
      const nextQueue = activeRoom.queue
        .map((q) => {
          if (q.id !== itemId) return q;
          const voters = q.voterIds || [];
          const hasVoted = voters.includes(authUser.uid);
          return {
            ...q,
            votes: Math.max(0, q.votes + (hasVoted ? -1 : 1)),
            voterIds: hasVoted
              ? voters.filter((v) => v !== authUser.uid)
              : [...voters, authUser.uid],
          };
        })
        .sort((a, b) => b.votes - a.votes)
        .slice(0, 50);

      try {
        const res = await authFetch(`/api/share/rooms/${encodeURIComponent(activeRoom.id)}/update`, {
          method: 'POST',
          body: JSON.stringify({ action: 'queue', queue: nextQueue }),
        });
        if (res.ok) {
          const data = (await res.json()) as { room?: ShareRoomState };
          if (data.room) setActiveRoom(data.room);
        }
      } catch {
        // ignore
      }
    },
    [activeRoom, authUser, isGuest, showToast]
  );

  const addSongToRoomQueue = useCallback(
    async (trackOrQuery: Track | string) => {
      if (!activeRoom || !authUser || isGuest) {
        showToast('Sign in to queue tracks');
        return;
      }

      let matched: Track | undefined;
      if (typeof trackOrQuery !== 'string') {
        matched = trackOrQuery;
        registerTracks([matched], false);
      } else {
        const trimmed = trackOrQuery.trim();
        if (!trimmed) return;
        matched =
          tracks.find((t) => t.id === trimmed) ||
          tracks.find((t) => t.title.toLowerCase().includes(trimmed.toLowerCase()));
        if (!matched) {
          try {
            const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(trimmed)}`);
            if (res.ok) {
              const data = (await res.json()) as { results: Track[] };
              if (data.results?.[0]) {
                matched = data.results[0];
                registerTracks([matched], false);
              }
            }
          } catch {
            // ignored
          }
        }
      }

      if (!matched) {
        showToast('No matching live track found to queue');
        return;
      }

      const newItem: ShareQueueItem = {
        id: `sq-${Date.now()}`,
        trackId: matched.id,
        title: matched.title,
        artist: matched.artist,
        durationFormatted: matched.durationFormatted,
        artworkUrl: matched.artworkUrl,
        requestedBy: (authUser.displayName || 'Listener').slice(0, 40),
        votes: 1,
        voterIds: [authUser.uid],
      };

      const nextQueue = [...activeRoom.queue, newItem]
        .sort((a, b) => b.votes - a.votes)
        .slice(0, 50);

      try {
        const res = await authFetch(`/api/share/rooms/${encodeURIComponent(activeRoom.id)}/update`, {
          method: 'POST',
          body: JSON.stringify({ action: 'queue', queue: nextQueue }),
        });
        if (res.ok) {
          const data = (await res.json()) as { room?: ShareRoomState };
          if (data.room) setActiveRoom(data.room);
        }
        showToast(`Added "${matched.title}" to room queue`);
      } catch {
        showToast('Unable to update room queue');
      }
    },
    [activeRoom, authUser, isGuest, tracks, registerTracks, showToast]
  );

  const triggerRoomReaction = useCallback(
    async (type: 'fire' | 'heart' | 'headphones' | 'sparkles') => {
      if (!activeRoom || !authUser || isGuest) return;
      try {
        const res = await authFetch(`/api/share/rooms/${encodeURIComponent(activeRoom.id)}/update`, {
          method: 'POST',
          body: JSON.stringify({ action: 'reaction', type }),
        });
        if (res.ok) {
          const data = (await res.json()) as { room?: ShareRoomState };
          if (data.room) setActiveRoom(data.room);
        }
      } catch {
        // ignore
      }
    },
    [activeRoom, authUser, isGuest]
  );

  const sendRoomMessage = useCallback(
    async (text: string) => {
      if (!activeRoom || !authUser || isGuest) {
        showToast('Sign in and join a room to chat');
        return;
      }
      const clean = text.trim().slice(0, 300);
      if (!clean) return;
      try {
        const res = await authFetch(`/api/share/rooms/${encodeURIComponent(activeRoom.id)}/message`, {
          method: 'POST',
          body: JSON.stringify({ text: clean }),
        });
        if (res.ok) {
          const data = (await res.json()) as { ok?: boolean; message?: ShareMessageItem };
          if (data.message) {
            setRoomMessages((prev) => [...prev, data.message!].slice(-80));
          }
        }
      } catch {
        showToast('Unable to send room message');
      }
    },
    [activeRoom, authUser, isGuest, showToast]
  );

  // Personalization & Raarkk Cloud Backup
  const setThemeId = useCallback((theme: ThemeId) => {
    setThemeIdState(theme);
    setDarkModeState(theme !== 'daylight');
  }, []);

  const setDarkMode = useCallback(
    (dark: boolean) => {
      setDarkModeState(dark);
      if (!dark && themeId !== 'daylight') {
        setThemeIdState('daylight');
      } else if (dark && themeId === 'daylight') {
        setThemeIdState('raarkk-silver');
      }
    },
    [themeId]
  );

  const triggerCloudBackup = useCallback(async () => {
    if (isGuest || !authUser || !getRaarkkSessionToken()) {
      showToast('Cloud backup requires Username or Passkey sign-in');
      return;
    }
    try {
      const payload = buildCloudProfilePayload();
      const res = await authFetch('/api/cloud/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Backup failed');
      const data = (await res.json()) as { profile?: CloudUserProfilePayload };
      if (typeof data.profile?.updatedAtMs === 'number') {
        lastCloudSyncAtRef.current = data.profile.updatedAtMs;
      } else {
        lastCloudSyncAtRef.current = Date.now();
      }
      const stamp = `Synced at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      setLastBackupLabel(stamp);
      showToast('Synced playlists, searches, recent plays & settings to Raarkk Cloud');
      appendActivityLog('Cloud Backup', 'Library, Searches, History & Settings', stamp);
    } catch {
      showToast('Unable to save backup right now');
    }
  }, [isGuest, authUser, buildCloudProfilePayload, showToast, appendActivityLog]);

  const restoreCloudBackup = useCallback(async () => {
    if (isGuest || !authUser || !getRaarkkSessionToken()) {
      showToast('Cloud restore requires Username or Passkey sign-in');
      return;
    }
    const profile = await fetchCloudProfileServer();
    if (!profile) {
      showToast('Unable to reach Raarkk Cloud backup');
      return;
    }
    applyCloudProfileData(profile, true);
    setLastBackupLabel('Restored from Raarkk Cloud just now');
    showToast('Restored playlists, search results, recent plays & settings');
  }, [isGuest, authUser, applyCloudProfileData, showToast]);

  // Automatic Background Account Sync (Library, History, Search, Settings, Active Queue & Playback)
  useEffect(() => {
    if (isGuest || !authUser || !getRaarkkSessionToken() || isOffline || !cloudHydratedRef.current) {
      return;
    }
    if (suppressNextAutoSyncRef.current) {
      suppressNextAutoSyncRef.current = false;
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await authFetch('/api/cloud/profile', {
          method: 'PUT',
          body: JSON.stringify(buildCloudProfilePayload()),
        });
        if (res.ok) {
          const data = (await res.json()) as { profile?: CloudUserProfilePayload };
          lastCloudSyncAtRef.current = data.profile?.updatedAtMs || Date.now();
          setLastBackupLabel(
            `Auto-synced at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
          );
        }
      } catch {
        // retry on next mutation or focus
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [isGuest, authUser, isOffline, buildCloudProfilePayload]);

  // Periodic playback position push while actively playing on this device
  useEffect(() => {
    if (
      !isPlaying ||
      isGuest ||
      !authUser ||
      !getRaarkkSessionToken() ||
      isOffline ||
      !cloudHydratedRef.current
    ) {
      return;
    }
    const timer = window.setInterval(async () => {
      try {
        const res = await authFetch('/api/cloud/profile', {
          method: 'PUT',
          body: JSON.stringify(buildCloudProfilePayload()),
        });
        if (res.ok) {
          const data = (await res.json()) as { profile?: CloudUserProfilePayload };
          lastCloudSyncAtRef.current = data.profile?.updatedAtMs || Date.now();
        }
      } catch {
        // ignore transient position sync failure
      }
    }, 8000);
    return () => window.clearInterval(timer);
  }, [isPlaying, isGuest, authUser, isOffline, buildCloudProfilePayload]);

  // Cross-Device Pull Sync on Window Focus / Fast 6s Poll
  useEffect(() => {
    if (isGuest || !authUser || !getRaarkkSessionToken() || isOffline) return;
    let alive = true;
    const pullLatest = async () => {
      if (!cloudHydratedRef.current) return;
      try {
        const profile = await fetchCloudProfileServer();
        if (!alive || !profile) return;
        if (
          typeof profile.updatedAtMs === 'number' &&
          profile.updatedAtMs > lastCloudSyncAtRef.current + 400
        ) {
          applyCloudProfileData(profile, false);
        }
      } catch {
        // ignore transient poll error
      }
    };
    const onWake = () => {
      if (document.visibilityState === 'visible') {
        void pullLatest();
      }
    };
    const interval = window.setInterval(pullLatest, 6000);
    window.addEventListener('focus', onWake);
    document.addEventListener('visibilitychange', onWake);
    return () => {
      alive = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', onWake);
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [isGuest, authUser, isOffline, applyCloudProfileData]);

  const resetPreferences = useCallback(() => {
    setThemeIdState('raarkk-silver');
    setAppFontId('outfit');
    setAutoSongEffects(true);
    setShowTranslatedLyricsState(true);
    setLyricsFormatState('lbl');
    setDarkModeState(true);
    setAdaptiveAlbumColor(true);
    setPerformanceMode(false);
    setLyricOffset(-1.0);
    setBatteryMode('auto');
    setProviders(DEFAULT_PROVIDERS);
    setTrackProviderOverrides({});
    showToast('Reset to Raarkk Black & Silver defaults');
  }, [showToast]);

  const value: AppContextValue = {
    authReady,
    authUser,
    hoProfile,
    userDisplayName,
    userHandle,
    profileAvatarUrl,
    setProfileAvatarUrl,
    showAvatarModal,
    setShowAvatarModal,
    isGuest,
    hasCompletedSetup,
    devicePairingCode,
    hoSignInCode,
    refreshHoSignInCode,
    authorizeHoCode,
    connectedDevices,
    connectedDevicesLoading,
    refreshConnectedDevices,
    removeConnectedDevice,
    signInWithUsername,
    signUpWithUsername,
    signInWithPasskey,
    registerDevicePasskey,
    continueAsGuest,
    signOutAccount,
    regeneratePairingCode,
    isOffline,
    libraryShelf,
    setLibraryShelf,
    activeView,
    setActiveView,
    openLegalPage,
    selectedArtistId,
    artistProfile,
    artistLoading,
    artistError,
    openArtistProfile,
    selectedVideoId,
    musicPageTrack,
    musicPageLoading,
    musicPageError,
    openMusicTrackPage,
    selectedAlbumSlug,
    albumDetail,
    albumLoading,
    albumError,
    openAlbumPage,
    selectedPlaylistSlug,
    playlistDetail,
    playlistLoading,
    playlistError,
    openPlaylistPage,
    openSearchPage,
    showFullscreenPlayer,
    setShowFullscreenPlayer,
    showSearchModal,
    setShowSearchModal,
    showQueueDrawer,
    setShowQueueDrawer,
    showNearbyModal,
    setShowNearbyModal,
    showRemoteHud,
    setShowRemoteHud,
    country,
    setCountry,
    discoverLoading,
    discoverError,
    refreshDiscover,
    randomizeMixes,
    tracks,
    trendingTracks,
    topAlbums,
    mixes,
    playHistory,
    knownArtists,
    playlists,
    createPlaylist,
    addTrackToPlaylist,
    importPlaylistFromUrl,
    togglePlaylistDownloaded,
    currentTrack,
    isPlaying,
    currentTime,
    workerTime,
    playbackDuration,
    shuffle,
    repeat,
    volume,
    isMuted,
    playbackRate,
    setPlaybackRate,
    likedTrackIds,
    dislikedTrackIds,
    trackDetailsMap,
    fetchTrackDetails,
    toggleTrackReaction,
    followedArtistIds,
    queue,
    playTrack,
    playMix,
    togglePlay,
    seekTo,
    nextTrack,
    prevTrack,
    toggleShuffle,
    cycleRepeat,
    setVolume,
    toggleMute,
    toggleLikeTrack,
    toggleFollowArtist,
    reorderQueuePlayNext,
    isPhoneDevice,
    thisDeviceCode,
    generateNearbyCastCode,
    clearNearbyCastCode,
    nearbyDevices,
    connectedNearbyDevice,
    hasConnectedRemotePhone,
    nearbyScanning,
    nearbyNotice,
    dismissNearbyNotice,
    refreshNearbyDevices,
    requestNearbyConnect,
    pairNearbyDevice,
    disconnectNearbyDevice,
    sendNearbyCommand,
    albumVignette,
    previewAlbumVignette,
    clearAlbumVignette,
    lastSearchQuery,
    searchResults,
    searchLyricMatches,
    searchArtists,
    searchAlbums,
    searchPlaylists,
    searchSource,
    isSearching,
    searchYouTubeMusic,
    clearActiveSearch,
    recentSearches,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
    lyricsMap,
    currentLyrics,
    lyricsStatus,
    lyricMatches,
    lyricsFormat,
    setLyricsFormat,
    showTranslatedLyrics,
    setShowTranslatedLyrics,
    showRomanizedLyrics,
    setShowRomanizedLyrics,
    translateLyricsForTrack,
    lyricOffset,
    adjustLyricOffset,
    providers,
    trackProviderOverrides,
    getTrackProviders,
    hasTrackProviderOverrides,
    toggleProviderForTrack,
    resetTrackProviderOverrides,
    activeProviderId,
    setActiveProviderId,
    lyricMatchIndex,
    lyricMatchTotal,
    cycleLyricProvider,
    refetchLyrics,
    updateLyricLine,
    addLyricLine,
    importLrcContent,
    autoSyncLyrics,
    saveCustomLyricsToCloud,
    toggleProviderEnabled,
    moveProvider,
    addCustomProvider,
    offlineCache,
    offlineAudioIds,
    activeDownloads,
    cacheTrackOffline,
    uncacheTrackOffline,
    attachOfflineAudioFile,
    exportTrackLrc,
    exportTrackCompactJson,
    activityLogs,
    exportActivityCsv,
    exportActivityPdf,
    localFolderConfig,
    localFolderTracks,
    localFolderSubfolders,
    localFolderPlaylistTags,
    localFolderScanning,
    localFolderError,
    createOrPickLocalMusicFolder,
    enableFallbackLocalMusicFolder,
    reconnectLocalMusicFolder,
    rescanLocalMusicFolder,
    disconnectLocalMusicFolder,
    setLocalFolderIncludeJson,
    createLocalMusicSubfolder,
    saveTrackToLocalFolder,
    updateLocalMusicTrackOrg,
    upgradeLocalMusicTrackAudio,
    deleteLocalMusicTrack,
    importFilesToLocalMusicFolder,
    playLocalFolderQueue,
    activeRoom,
    availableRooms,
    roomMessages,
    createShareRoom,
    joinShareRoom,
    leaveShareRoom,
    toggleRoomPlayPause,
    roomSelectTrack,
    upvoteRoomQueueItem,
    addSongToRoomQueue,
    triggerRoomReaction,
    sendRoomMessage,
    audioProfile,
    setAudioProfile,
    themeId,
    setThemeId,
    appFontId,
    setAppFontId,
    autoSongEffects,
    setAutoSongEffects,
    darkMode,
    setDarkMode,
    adaptiveAlbumColor,
    setAdaptiveAlbumColor,
    performanceMode,
    setPerformanceMode,
    autoplaySimilar,
    setAutoplaySimilar,
    batteryMode,
    setBatteryMode,
    osBatterySaverActive,
    batterySaverActive,
    lastBackupLabel,
    triggerCloudBackup,
    restoreCloudBackup,
    resetPreferences,
    toastMessage,
    showToast,
    noEscapeActive,
    noEscapeStaticBurst,
    noEscapeGlitchTick,
    triggerNoEscapeStaticBurst,
    activateNoEscape,
    deactivateNoEscape,
    noEscapeIntroPending,
    setNoEscapeIntroPending,
    noEscapeExitPending,
    finishNoEscapeExit,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = (): AppContextValue => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};
