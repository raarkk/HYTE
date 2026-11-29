import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_PROVIDERS } from '../data/constants';
import {
  auth,
  db,
  getGoogleAccessToken,
  handleFirestoreError,
  OperationType,
  signInWithGooglePopup,
  signOutFirebase,
  testFirestoreConnection,
} from '../firebase';
import {
  ActivityLogEntry,
  AlbumSummary,
  ArtistProfile,
  BatteryMode,
  CachedTrackBundle,
  LyricLine,
  LyricMatchCandidate,
  LyricProviderConfig,
  LyricsFormat,
  MixCard,
  PlayerDesignId,
  Playlist,
  RecentSearchItem,
  RepeatMode,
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
  exportLrcFileBlob,
} from '../utils/exporters';
import {
  cacheTrackWithLyrics,
  GUEST_OFFLINE_CACHE_LIMIT,
  loadOfflineCache,
  removeTrackFromCache,
} from '../utils/offlineCache';

const LOCAL_STORAGE_KEY = 'hyte_music_live_v3';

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

function generateWordTimings(lineId: string, start: number, text: string, bpm: number | null): LyricLine {
  const tokens = text.split(/\s+/).filter(Boolean);
  const safeBpm = bpm && bpm > 0 ? bpm : 100;
  const beatUnit = Math.max(0.11, Math.min(0.22, (60 / safeBpm) * 0.28));
  let cursor = start;
  const words = tokens.map((w) => {
    const alpha = w.replace(/[^a-zA-Z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]/g, '');
    const syllables = Math.max(1, (alpha.match(/[aeiouy]+/gi) || []).length);
    const weight = Math.max(1.4, syllables * 1.3 + alpha.length * 0.38 + (/[,;.!?]$/.test(w) ? 1.5 : 0));
    const dur = Math.max(0.18, Math.min(1.15, weight * beatUnit));
    const wStart = Number(cursor.toFixed(3));
    cursor += dur;
    const wEnd = Number(cursor.toFixed(3));
    return { text: w, start: wStart, end: wEnd };
  });
  return {
    id: lineId,
    time: Number(start.toFixed(2)),
    text,
    words,
  };
}

function sanitizeTrackMeta(t: Track): Record<string, unknown> {
  const meta: Record<string, unknown> = {
    id: String(t.id).slice(0, 128),
    source: t.source || 'youtube',
    title: String(t.title || 'Track').slice(0, 140),
    artist: String(t.artist || 'Artist').slice(0, 100),
    artistId: String(t.artistId || 'unknown-artist').slice(0, 128),
    album: String(t.album || 'Single').slice(0, 120),
    duration: Number(t.duration || 0),
    durationFormatted: String(t.durationFormatted || '0:00').slice(0, 16),
    artworkUrl: String(t.artworkUrl || '').slice(0, 500),
    artworkAlt: String(t.artworkAlt || t.title || 'Track').slice(0, 160),
    bpm: typeof t.bpm === 'number' && t.bpm > 0 ? Math.round(t.bpm) : null,
    dominantColor: String(t.dominantColor || '#38bdf8').slice(0, 32),
    secondaryColor: String(t.secondaryColor || '#cbd5e1').slice(0, 32),
  };
  if (t.youtubeVideoId) meta.youtubeVideoId = String(t.youtubeVideoId).slice(0, 64);
  if (t.streamUrl) meta.streamUrl = String(t.streamUrl).slice(0, 500);
  return meta;
}

function parseIsoSeconds(iso?: string): number {
  if (!iso) return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

interface AppContextValue {
  // Auth & Onboarding
  authReady: boolean;
  firebaseUser: User | null;
  isGuest: boolean;
  hasCompletedSetup: boolean;
  devicePairingCode: string;
  signInWithGoogle: () => Promise<void>;
  continueAsGuest: () => void;
  signOutAccount: () => Promise<void>;
  regeneratePairingCode: () => void;

  // Navigation & Overlays
  activeView: ViewId;
  setActiveView: (view: ViewId) => void;
  selectedArtistId: string;
  artistProfile: ArtistProfile | null;
  artistLoading: boolean;
  artistError: string | null;
  openArtistProfile: (artistId: string, artistName?: string) => void;
  showFullscreenPlayer: boolean;
  setShowFullscreenPlayer: (show: boolean) => void;
  showSearchModal: boolean;
  setShowSearchModal: (show: boolean) => void;
  showQueueDrawer: boolean;
  setShowQueueDrawer: (show: boolean) => void;

  // Live Discovery & Catalog
  discoverLoading: boolean;
  discoverError: string | null;
  refreshDiscover: () => Promise<void>;
  tracks: Track[];
  trendingTracks: Track[];
  topAlbums: AlbumSummary[];
  mixes: MixCard[];
  playHistory: Track[];
  knownArtists: ArtistProfile[];
  playlists: Playlist[];
  youtubePlaylists: Playlist[];
  youtubePlaylistsLoading: boolean;
  youtubeAccountSynced: boolean;
  syncGoogleAndYouTubePlaylists: (interactive?: boolean) => Promise<void>;
  createPlaylist: (title: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;

  // Live Playback
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  playbackDuration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number;
  isMuted: boolean;
  likedTrackIds: string[];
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
  getAudioFrequencyBins: (count?: number) => number[];

  // Live Search & Recent Searches
  searchResults: Track[];
  searchSource: string;
  isSearching: boolean;
  searchYouTubeMusic: (query: string) => Promise<void>;
  recentSearches: RecentSearchItem[];
  addRecentSearch: (item: RecentSearchItem) => void;
  removeRecentSearch: (id: string) => void;
  clearRecentSearches: () => void;

  // Live Lyrics, WBW/LBL & Sync Studio
  lyricsMap: Record<string, LyricLine[]>;
  currentLyrics: LyricLine[];
  lyricsStatus: 'idle' | 'loading' | 'synced' | 'plain' | 'empty';
  lyricMatches: LyricMatchCandidate[];
  lyricsFormat: LyricsFormat;
  setLyricsFormat: (fmt: LyricsFormat) => void;
  lyricOffset: number;
  adjustLyricOffset: (delta: number) => void;
  providers: LyricProviderConfig[];
  activeProviderId: string;
  setActiveProviderId: (id: string) => void;
  lyricMatchIndex: number;
  lyricMatchTotal: number;
  cycleLyricProvider: (dir: 1 | -1) => void;
  refetchLyrics: (trackId?: string, explicitProviderId?: string) => Promise<void>;
  updateLyricLine: (trackId: string, lineId: string, updates: Partial<LyricLine>) => void;
  addLyricLine: (trackId: string, text: string, time: number) => LyricLine;
  autoSyncLyrics: (trackId: string) => void;
  saveCustomLyricsToCloud: (trackId: string) => Promise<void>;
  toggleProviderEnabled: (id: string) => void;
  moveProvider: (fromIndex: number, toIndex: number) => void;
  addCustomProvider: (nickname: string, supportsWordByWord: boolean) => void;

  // Offline Cache & Exports
  offlineCache: Record<string, CachedTrackBundle>;
  cacheTrackOffline: (trackOrId: Track | string) => void;
  uncacheTrackOffline: (trackId: string) => void;
  exportTrackLrc: (trackId: string, includeBundleHeader?: boolean) => void;
  activityLogs: ActivityLogEntry[];
  exportActivityCsv: () => void;
  exportActivityPdf: () => void;

  // Hyte Music Share (Firestore real-time)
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

  // Personalization, Themes, Battery, Cloud Backup
  themeId: ThemeId;
  setThemeId: (theme: ThemeId) => void;
  playerDesignId: PlayerDesignId;
  setPlayerDesignId: (design: PlayerDesignId) => void;
  darkMode: boolean;
  setDarkMode: (dark: boolean) => void;
  adaptiveAlbumColor: boolean;
  setAdaptiveAlbumColor: (val: boolean) => void;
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
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const saved = useMemo(() => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  // Auth & Setup
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isGuest, setIsGuest] = useState<boolean>(saved?.isGuest ?? true);
  const [hasCompletedSetup, setHasCompletedSetup] = useState<boolean>(
    saved?.hasCompletedSetup ?? false
  );
  const [devicePairingCode, setDevicePairingCode] = useState<string>(
    saved?.devicePairingCode || `HYTE-${Math.floor(100 + Math.random() * 899)}`
  );

  // Navigation & Overlays
  const [activeView, setActiveView] = useState<ViewId>(
    saved?.hasCompletedSetup ? saved?.activeView || 'home' : 'onboarding'
  );
  const [selectedArtistId, setSelectedArtistId] = useState<string>('');
  const [artistProfile, setArtistProfile] = useState<ArtistProfile | null>(null);
  const [artistLoading, setArtistLoading] = useState<boolean>(false);
  const [artistError, setArtistError] = useState<string | null>(null);
  const [knownArtists, setKnownArtists] = useState<ArtistProfile[]>(saved?.knownArtists || []);

  const [showFullscreenPlayer, setShowFullscreenPlayer] = useState<boolean>(false);
  const [showSearchModal, setShowSearchModal] = useState<boolean>(false);
  const [showQueueDrawer, setShowQueueDrawer] = useState<boolean>(false);

  // Live Discovery State (Zero fake hardcoded music)
  const [discoverLoading, setDiscoverLoading] = useState<boolean>(true);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [trendingTracks, setTrendingTracks] = useState<Track[]>([]);
  const [topAlbums, setTopAlbums] = useState<AlbumSummary[]>([]);
  const [mixes, setMixes] = useState<MixCard[]>([]);
  const [dynamicTracks, setDynamicTracks] = useState<Track[]>(saved?.dynamicTracks || []);
  const [playHistory, setPlayHistory] = useState<Track[]>(saved?.playHistory || []);

  const tracks = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of trendingTracks) map.set(t.id, t);
    for (const m of mixes) {
      for (const mt of m.tracks) map.set(mt.id, mt);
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
  }, [trendingTracks, mixes, playHistory, dynamicTracks, artistProfile]);

  const [playlists, setPlaylists] = useState<Playlist[]>(saved?.playlists || []);
  const [youtubePlaylists, setYoutubePlaylists] = useState<Playlist[]>([]);
  const [youtubePlaylistsLoading, setYoutubePlaylistsLoading] = useState<boolean>(false);
  const [youtubeAccountSynced, setYoutubeAccountSynced] = useState<boolean>(false);
  const [userDocReady, setUserDocReady] = useState<boolean>(false);
  const [currentTrackId, setCurrentTrackId] = useState<string>(saved?.currentTrackId || '');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [playbackDuration, setPlaybackDuration] = useState<number>(0);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [volume, setVolumeState] = useState<number>(0.75);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [likedTrackIds, setLikedTrackIds] = useState<string[]>(saved?.likedTrackIds || []);
  const [followedArtistIds, setFollowedArtistIds] = useState<string[]>(
    saved?.followedArtistIds || []
  );
  const [queueOrder, setQueueOrder] = useState<string[]>([]);

  // Live Search State
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchSource, setSearchSource] = useState<string>('idle');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>(
    saved?.recentSearches || []
  );

  // Live Lyrics & Providers
  const [lyricsMap, setLyricsMap] = useState<Record<string, LyricLine[]>>({});
  const [lyricsStatus, setLyricsStatus] = useState<'idle' | 'loading' | 'synced' | 'plain' | 'empty'>('idle');
  const [lyricMatches, setLyricMatches] = useState<LyricMatchCandidate[]>([]);
  const [lyricsFormat, setLyricsFormat] = useState<LyricsFormat>(saved?.lyricsFormat || 'wbw');
  const [lyricOffset, setLyricOffset] = useState<number>(0);
  const [providers, setProviders] = useState<LyricProviderConfig[]>(
    saved?.providers || DEFAULT_PROVIDERS
  );
  const [activeProviderId, setActiveProviderId] = useState<string>('unison');
  const [lyricMatchIndex, setLyricMatchIndex] = useState<number>(1);
  const [lyricMatchTotal, setLyricMatchTotal] = useState<number>(0);

  // Offline Cache & Activity Logs (Zero fake pre-seeded logs or bundles)
  const [offlineCache, setOfflineCache] = useState<Record<string, CachedTrackBundle>>(() =>
    loadOfflineCache()
  );
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>(saved?.activityLogs || []);

  // Personalization & Themes
  const [themeId, setThemeIdState] = useState<ThemeId>(saved?.themeId || 'glacier');
  const [playerDesignId, setPlayerDesignId] = useState<PlayerDesignId>(
    saved?.playerDesignId || 'screenshot-split'
  );
  const [darkMode, setDarkModeState] = useState<boolean>(saved?.darkMode ?? true);
  const [adaptiveAlbumColor, setAdaptiveAlbumColor] = useState<boolean>(
    saved?.adaptiveAlbumColor ?? true
  );
  const [batteryMode, setBatteryMode] = useState<BatteryMode>(saved?.batteryMode || 'auto');
  const [osBatterySaverActive, setOsBatterySaverActive] = useState<boolean>(false);
  const [lastBackupLabel, setLastBackupLabel] = useState<string>('Not backed up yet');

  // Share Rooms (Firestore real-time)
  const [availableRooms, setAvailableRooms] = useState<ShareRoomState[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<ShareRoomState | null>(null);
  const [roomMessages, setRoomMessages] = useState<ShareMessageItem[]>([]);

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3000);
  }, []);

  const appendActivityLog = useCallback(
    async (action: string, trackTitle: string, detail: string) => {
      const entry: ActivityLogEntry = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toLocaleString(),
        action,
        trackTitle: trackTitle.slice(0, 120),
        detail: detail.slice(0, 180),
      };
      setActivityLogs((prev) => [entry, ...prev].slice(0, 100));

      if (firebaseUser && firebaseUser.emailVerified) {
        const logPath = `users/${firebaseUser.uid}/activityLogs`;
        try {
          await setDoc(doc(db, logPath, entry.id), {
            ownerId: firebaseUser.uid,
            action: entry.action.slice(0, 60),
            trackTitle: entry.trackTitle.slice(0, 140),
            detail: entry.detail.slice(0, 200),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, logPath);
        }
      }
    },
    [firebaseUser]
  );

  // Merge new live tracks into local track store cleanly
  const registerTracks = useCallback((incoming: Track[]) => {
    if (incoming.length === 0) return;
    setDynamicTracks((prev) => {
      const map = new Map(prev.map((t) => [t.id, t]));
      for (const item of incoming) {
        map.set(item.id, item);
      }
      return Array.from(map.values()).slice(-80);
    });
    setQueueOrder((prev) => {
      const set = new Set(prev);
      const additions = incoming.map((t) => t.id).filter((id) => !set.has(id));
      return additions.length > 0 ? [...prev, ...additions] : prev;
    });
  }, []);

  // Fetch Live Home Charts, Albums & Dynamic Mixes on Startup
  const refreshDiscover = useCallback(async () => {
    setDiscoverLoading(true);
    setDiscoverError(null);
    try {
      const res = await fetch('/api/discover');
      if (!res.ok) throw new Error('Unable to reach live music discovery feed');
      const data = (await res.json()) as {
        trendingTracks: Track[];
        topAlbums: AlbumSummary[];
        liveMixes: MixCard[];
      };
      setTrendingTracks(data.trendingTracks || []);
      setTopAlbums(data.topAlbums || []);
      setMixes(data.liveMixes || []);

      const allLive = [
        ...(data.trendingTracks || []),
        ...((data.liveMixes || []).flatMap((m) => m.tracks)),
      ];
      registerTracks(allLive);

      setCurrentTrackId((prevId) => {
        if (prevId && allLive.some((t) => t.id === prevId)) return prevId;
        return data.trendingTracks?.[0]?.id || prevId;
      });
    } catch (err) {
      setDiscoverError(err instanceof Error ? err.message : 'Live discovery unavailable');
    } finally {
      setDiscoverLoading(false);
    }
  }, [registerTracks]);

  useEffect(() => {
    void refreshDiscover();
  }, [refreshDiscover]);

  // Startup Firestore check
  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  // Auth listener + user profile sync + local playlist migration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user || !user.emailVerified) {
        setUserDocReady(false);
        setYoutubeAccountSynced(false);
        setYoutubePlaylists([]);
        return;
      }

      setIsGuest(false);
      const userRef = doc(db, 'users', user.uid);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, {
            ownerId: user.uid,
            displayName: (user.displayName || 'Hyte Listener').slice(0, 80),
            email: (user.email || '').slice(0, 120),
            photoURL: (user.photoURL || '').slice(0, 500),
            appThemeId: themeId,
            playerDesignId,
            darkMode,
            adaptiveAlbumColor,
            batteryMode,
            devicePairingCode,
            customProviderNames: providers
              .filter((p) => p.isCustom)
              .map((p) => p.nickname)
              .slice(0, 20),
            likedTrackIds: likedTrackIds.slice(0, 200),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const data = snap.data();
          if (data.appThemeId) setThemeIdState(data.appThemeId as ThemeId);
          if (data.playerDesignId) setPlayerDesignId(data.playerDesignId as PlayerDesignId);
          if (typeof data.darkMode === 'boolean') setDarkModeState(data.darkMode);
          if (typeof data.adaptiveAlbumColor === 'boolean')
            setAdaptiveAlbumColor(data.adaptiveAlbumColor);
          if (data.batteryMode) setBatteryMode(data.batteryMode as BatteryMode);
          if (Array.isArray(data.likedTrackIds)) setLikedTrackIds(data.likedTrackIds);
          if (data.devicePairingCode) setDevicePairingCode(data.devicePairingCode);
          setLastBackupLabel('Synced from Cloud');
        }
        setUserDocReady(true);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) || trendingTracks[0] || null,
    [tracks, trendingTracks, currentTrackId]
  );

  // Sync YouTube Account Playlists using in-memory OAuth access token (youtube.readonly)
  const syncYouTubePlaylistsWithToken = useCallback(
    async (accessToken: string, user: User | null) => {
      setYoutubePlaylistsLoading(true);
      try {
        const headers = { Authorization: `Bearer ${accessToken}` };
        const plRes = await fetch(
          'https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=20',
          { headers }
        );
        if (!plRes.ok) {
          if (plRes.status === 401 || plRes.status === 403) {
            setYoutubeAccountSynced(false);
          }
          return;
        }
        const plJson = (await plRes.json()) as {
          items?: Array<{
            id: string;
            snippet?: {
              title?: string;
              channelTitle?: string;
              thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
            };
            contentDetails?: { itemCount?: number };
          }>;
        };

        const rawPlaylists = plJson.items || [];
        const resolvedPlaylists: Playlist[] = [];

        // Fetch YouTube Liked Videos as an auto YouTube Liked Music shelf
        try {
          const likesRes = await fetch(
            'https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&myRating=like&maxResults=25',
            { headers }
          );
          if (likesRes.ok) {
            const likesJson = (await likesRes.json()) as {
              items?: Array<{
                id: string;
                snippet?: {
                  title?: string;
                  channelTitle?: string;
                  thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
                };
                contentDetails?: { duration?: string };
              }>;
            };
            const likedTracks: Track[] = (likesJson.items || [])
              .filter((v) => v.id && v.snippet?.title)
              .map((v) => {
                const dur = parseIsoSeconds(v.contentDetails?.duration);
                const artist = (v.snippet?.channelTitle || 'YouTube').replace(/ - Topic$/i, '').trim();
                const title = v.snippet?.title || 'YouTube Video';
                return {
                  id: `yt-${v.id}`,
                  source: 'youtube',
                  youtubeVideoId: v.id,
                  title,
                  artist,
                  artistId: `yt-artist-${encodeURIComponent(artist.toLowerCase())}`,
                  album: 'YouTube Liked Music',
                  duration: dur,
                  durationFormatted: formatTime(dur),
                  artworkUrl:
                    v.snippet?.thumbnails?.high?.url ||
                    v.snippet?.thumbnails?.medium?.url ||
                    `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
                  artworkAlt: title,
                  bpm: null,
                  dominantColor: '#38bdf8',
                  secondaryColor: '#cbd5e1',
                };
              });
            if (likedTracks.length > 0) {
              registerTracks(likedTracks);
              resolvedPlaylists.push({
                id: 'yt-liked-music',
                title: 'YouTube Liked Music',
                type: 'Playlist',
                source: 'youtube',
                subtitle: `YouTube Account · ${user?.displayName || 'Synced'} · ${likedTracks.length} songs`,
                trackCount: likedTracks.length,
                artworkUrl: likedTracks[0].artworkUrl,
                mosaicUrls:
                  likedTracks.length >= 4 ? likedTracks.slice(0, 4).map((t) => t.artworkUrl) : undefined,
                artworkAlt: 'YouTube Liked Music',
                trackIds: likedTracks.map((t) => t.id),
                tracksMeta: likedTracks,
                ownerName: user?.displayName || 'YouTube',
              });
            }
          }
        } catch {
          // ignore if myRating=like unavailable
        }

        // Fetch playlist items for user's YouTube playlists
        await Promise.all(
          rawPlaylists.slice(0, 12).map(async (pl) => {
            try {
              const itemsRes = await fetch(
                `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&maxResults=30&playlistId=${encodeURIComponent(pl.id)}`,
                { headers }
              );
              if (!itemsRes.ok) return;
              const itemsJson = (await itemsRes.json()) as {
                items?: Array<{
                  snippet?: {
                    title?: string;
                    videoOwnerChannelTitle?: string;
                    channelTitle?: string;
                    resourceId?: { videoId?: string };
                    thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
                  };
                  contentDetails?: { videoId?: string };
                }>;
              };

              const rawItems = (itemsJson.items || []).filter((it) => {
                const vid = it.contentDetails?.videoId || it.snippet?.resourceId?.videoId;
                const t = it.snippet?.title || '';
                return Boolean(vid) && t !== 'Deleted video' && t !== 'Private video';
              });

              const vidIds = rawItems
                .map((it) => it.contentDetails?.videoId || it.snippet?.resourceId?.videoId)
                .filter((id): id is string => Boolean(id));

              const durMap = new Map<string, number>();
              if (vidIds.length > 0) {
                const durRes = await fetch(
                  `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${encodeURIComponent(vidIds.slice(0, 50).join(','))}`,
                  { headers }
                );
                if (durRes.ok) {
                  const durJson = (await durRes.json()) as {
                    items?: Array<{ id?: string; contentDetails?: { duration?: string } }>;
                  };
                  for (const dv of durJson.items || []) {
                    if (dv.id && dv.contentDetails?.duration) {
                      durMap.set(dv.id, parseIsoSeconds(dv.contentDetails.duration));
                    }
                  }
                }
              }

              const plTracks: Track[] = rawItems.map((it) => {
                const vid = (it.contentDetails?.videoId || it.snippet?.resourceId?.videoId)!;
                const dur = durMap.get(vid) || 180;
                const title = it.snippet?.title || 'YouTube Track';
                const artist = (
                  it.snippet?.videoOwnerChannelTitle ||
                  it.snippet?.channelTitle ||
                  'YouTube'
                )
                  .replace(/ - Topic$/i, '')
                  .trim();
                return {
                  id: `yt-${vid}`,
                  source: 'youtube',
                  youtubeVideoId: vid,
                  title,
                  artist,
                  artistId: `yt-artist-${encodeURIComponent(artist.toLowerCase())}`,
                  album: pl.snippet?.title || 'YouTube Playlist',
                  duration: dur,
                  durationFormatted: formatTime(dur),
                  artworkUrl:
                    it.snippet?.thumbnails?.high?.url ||
                    it.snippet?.thumbnails?.medium?.url ||
                    `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                  artworkAlt: title,
                  bpm: null,
                  dominantColor: '#38bdf8',
                  secondaryColor: '#cbd5e1',
                };
              });

              if (plTracks.length > 0) {
                registerTracks(plTracks);
              }

              const plTitle = String(pl.snippet?.title || 'YouTube Playlist').slice(0, 100);
              const art =
                plTracks[0]?.artworkUrl ||
                pl.snippet?.thumbnails?.high?.url ||
                pl.snippet?.thumbnails?.medium?.url ||
                '';

              resolvedPlaylists.push({
                id: `ytpl-${pl.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)}`,
                title: plTitle,
                type: 'Playlist',
                source: 'youtube',
                subtitle: `YouTube · ${pl.snippet?.channelTitle || user?.displayName || 'You'} · ${plTracks.length || pl.contentDetails?.itemCount || 0} songs`,
                trackCount: plTracks.length || pl.contentDetails?.itemCount || 0,
                artworkUrl: art,
                mosaicUrls:
                  plTracks.length >= 4 ? plTracks.slice(0, 4).map((t) => t.artworkUrl) : undefined,
                artworkAlt: plTitle,
                trackIds: plTracks.map((t) => t.id),
                tracksMeta: plTracks,
                ownerName: pl.snippet?.channelTitle || user?.displayName || 'YouTube',
              });
            } catch {
              // skip unreachable individual playlist
            }
          })
        );

        setYoutubePlaylists(resolvedPlaylists);
        setYoutubeAccountSynced(true);

        // Mirror synced YouTube playlists to Google Firestore so they persist across reloads!
        if (user && user.emailVerified && resolvedPlaylists.length > 0) {
          const batch = writeBatch(db);
          for (const ypl of resolvedPlaylists.slice(0, 12)) {
            const safeDocId = ypl.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
            if (!safeDocId) continue;
            batch.set(
              doc(db, 'users', user.uid, 'playlists', safeDocId),
              {
                ownerId: user.uid,
                title: ypl.title.slice(0, 100),
                type: 'Playlist',
                source: 'youtube',
                trackIds: ypl.trackIds.slice(0, 200),
                tracksMeta: (ypl.tracksMeta || []).slice(0, 120).map(sanitizeTrackMeta),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }
          await batch.commit().catch(() => {});
        }
      } finally {
        setYoutubePlaylistsLoading(false);
      }
    },
    [registerTracks]
  );

  // Real-time Firestore listener for User Playlists (with tracksMeta hydration) & Active Share Rooms
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified || !userDocReady) {
      setAvailableRooms([]);
      return;
    }

    const playlistsPath = `users/${firebaseUser.uid}/playlists`;
    const qPlaylists = query(
      collection(db, playlistsPath),
      where('ownerId', '==', firebaseUser.uid)
    );
    const unsubPlaylists = onSnapshot(
      qPlaylists,
      (snap) => {
        const hydratedFromCloud: Track[] = [];
        const cloudPlaylists: Playlist[] = snap.docs.map((d) => {
          const data = d.data();
          const ids: string[] = Array.isArray(data.trackIds) ? data.trackIds : [];
          const metaList: Track[] = Array.isArray(data.tracksMeta)
            ? (data.tracksMeta as Track[])
            : [];
          if (metaList.length > 0) {
            hydratedFromCloud.push(...metaList);
          }
          const resolveTrack = (id: string) =>
            metaList.find((t) => t.id === id) || tracks.find((t) => t.id === id);

          const firstTrack = resolveTrack(ids[0]);
          const mosaic = ids
            .slice(0, 4)
            .map((id) => resolveTrack(id)?.artworkUrl || '')
            .filter(Boolean);
          const source = (data.source as 'hyte' | 'youtube') || 'hyte';

          return {
            id: d.id,
            title: String(data.title || 'Untitled Playlist'),
            type: (data.type as Playlist['type']) || 'Playlist',
            source,
            subtitle:
              source === 'youtube'
                ? `YouTube · ${firebaseUser.displayName || 'Google'} · ${ids.length} songs`
                : `Google Synced · ${firebaseUser.displayName || 'You'} · ${ids.length} songs`,
            trackCount: ids.length,
            artworkUrl: firstTrack?.artworkUrl || '',
            mosaicUrls: mosaic.length >= 4 ? mosaic : undefined,
            artworkAlt: String(data.title || 'Playlist'),
            trackIds: ids,
            tracksMeta: metaList,
            ownerName: firebaseUser.displayName || 'You',
          };
        });

        if (hydratedFromCloud.length > 0) {
          registerTracks(hydratedFromCloud);
        }
        setPlaylists(cloudPlaylists);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, playlistsPath);
      }
    );

    const qRooms = query(collection(db, 'shareRooms'), where('isActive', '==', true));
    const unsubRooms = onSnapshot(
      qRooms,
      (snap) => {
        const list: ShareRoomState[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            hostId: String(data.hostId || ''),
            hostName: String(data.hostName || 'Host'),
            roomName: String(data.roomName || 'Hyte Share Room'),
            isActive: Boolean(data.isActive),
            currentTrackId: String(data.currentTrackId || ''),
            playbackPosition: Number(data.playbackPosition || 0),
            isPlaying: Boolean(data.isPlaying),
            queue: Array.isArray(data.queue) ? (data.queue as ShareQueueItem[]) : [],
            reactions: (data.reactions as ShareRoomState['reactions']) || {
              fire: 0,
              heart: 0,
              headphones: 0,
              sparkles: 0,
            },
          };
        });
        setAvailableRooms(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'shareRooms');
      }
    );

    return () => {
      unsubPlaylists();
      unsubRooms();
    };
  }, [authReady, firebaseUser, tracks]);

  // Active ShareRoom listeners
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified || !activeRoomId) {
      setActiveRoom(null);
      setRoomMessages([]);
      return;
    }

    const roomPath = `shareRooms/${activeRoomId}`;
    const unsubRoom = onSnapshot(
      doc(db, 'shareRooms', activeRoomId),
      (snap) => {
        if (!snap.exists()) {
          setActiveRoom(null);
          return;
        }
        const data = snap.data();
        const state: ShareRoomState = {
          id: snap.id,
          hostId: String(data.hostId || ''),
          hostName: String(data.hostName || 'Host'),
          roomName: String(data.roomName || 'Share Room'),
          isActive: Boolean(data.isActive),
          currentTrackId: String(data.currentTrackId || ''),
          playbackPosition: Number(data.playbackPosition || 0),
          isPlaying: Boolean(data.isPlaying),
          queue: Array.isArray(data.queue) ? (data.queue as ShareQueueItem[]) : [],
          reactions: (data.reactions as ShareRoomState['reactions']) || {
            fire: 0,
            heart: 0,
            headphones: 0,
            sparkles: 0,
          },
        };
        setActiveRoom(state);

        if (state.hostId !== firebaseUser.uid && state.currentTrackId) {
          const target = tracks.find((t) => t.id === state.currentTrackId);
          setCurrentTrackId(state.currentTrackId);
          setCurrentTime(state.playbackPosition);
          if (target) {
            void audioEngine.playTrack(target, state.playbackPosition, state.isPlaying);
          }
          setIsPlaying(state.isPlaying);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, roomPath);
      }
    );

    const messagesPath = `shareRooms/${activeRoomId}/messages`;
    const qMsgs = query(collection(db, messagesPath), where('roomId', '==', activeRoomId));
    const unsubMsgs = onSnapshot(
      qMsgs,
      (snap) => {
        const msgs: ShareMessageItem[] = snap.docs
          .map((d) => {
            const data = d.data();
            const ts = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
            return {
              id: d.id,
              roomId: String(data.roomId || activeRoomId),
              senderId: String(data.senderId || ''),
              senderName: String(data.senderName || 'Listener'),
              text: String(data.text || ''),
              emoji: data.emoji ? String(data.emoji) : undefined,
              createdAtMs: ts.getTime(),
              createdAtLabel: ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };
          })
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
        setRoomMessages(msgs);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, messagesPath);
      }
    );

    return () => {
      unsubRoom();
      unsubMsgs();
    };
  }, [authReady, firebaseUser, activeRoomId, tracks]);

  const queue = useMemo(() => {
    const ordered = queueOrder
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
    if (!currentTrack) return ordered;
    const idx = ordered.findIndex((t) => t.id === currentTrack.id);
    if (idx === -1) return ordered;
    return [...ordered.slice(idx + 1), ...ordered.slice(0, idx)];
  }, [queueOrder, tracks, currentTrack]);

  // Refetch live lyrics from /api/lyrics/fetch (strictly real upstream matches, no fake fallback verses)
  const refetchLyrics = useCallback(
    async (explicitTrackId?: string, explicitProviderId?: string) => {
      const target =
        (explicitTrackId ? tracks.find((t) => t.id === explicitTrackId) : null) || currentTrack;
      if (!target) return;

      const enabledProviders = providers.filter((p) => p.enabled);
      const chosen =
        providers.find((p) => p.id === (explicitProviderId || activeProviderId)) ||
        enabledProviders[0] ||
        providers[0];

      setActiveProviderId(chosen.id);
      setLyricsStatus('loading');

      try {
        const params = new URLSearchParams({
          title: target.title,
          artist: target.artist,
          duration: String(target.duration || 0),
          provider: chosen.nickname,
        });
        const res = await fetch(`/api/lyrics/fetch?${params.toString()}`);
        if (!res.ok) throw new Error('Lyrics API failed');
        const data = (await res.json()) as {
          status: 'synced' | 'plain' | 'empty';
          matches: LyricMatchCandidate[];
          lines: LyricLine[];
        };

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
          setLyricsFormat(chosen.supportsWordByWord && first.status === 'synced' ? 'wbw' : 'lbl');
          void appendActivityLog(
            'Refetched Live Lyrics',
            target.title,
            `${data.matches.length} match(es) via ${chosen.nickname}`
          );
        } else {
          setLyricMatches([]);
          setLyricMatchIndex(0);
          setLyricMatchTotal(0);
          setLyricsStatus('empty');
        }
      } catch {
        setLyricMatches([]);
        setLyricMatchIndex(0);
        setLyricMatchTotal(0);
        setLyricsStatus('empty');
      }
    },
    [tracks, currentTrack, providers, activeProviderId, appendActivityLog]
  );

  // Auto-load real lyrics & enrich missing BPM whenever active track changes
  const lastFetchedLyricsTrackId = useRef<string>('');
  useEffect(() => {
    if (!currentTrack) return;

    // Reset playback duration to track metadata until stream loads exact duration
    setPlaybackDuration(currentTrack.duration || 30);

    // Enrich missing BPM live from /api/track/:id or real audio onset analysis
    if (currentTrack.bpm === null) {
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
            // fall through to signal analysis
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

    // Check offline cache first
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
      return;
    }

    void refetchLyrics(currentTrack.id);
  }, [currentTrack, offlineCache, refetchLyrics]);

  const currentLyrics = useMemo(() => {
    if (!currentTrack) return [];
    const list = lyricsMap[currentTrack.id];
    if (!list || list.length === 0) return [];
    return [...list].sort((a, b) => a.time - b.time);
  }, [lyricsMap, currentTrack]);

  // Apply Dark Mode & 10 Full-App Themes
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', themeId);
    if (themeId === 'daylight' || !darkMode) {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
  }, [themeId, darkMode]);

  // Apply Album-Cover Dynamic Color Adaptation
  useEffect(() => {
    const root = document.documentElement;
    if (!adaptiveAlbumColor || !currentTrack) {
      root.style.setProperty('--adaptive-primary', '#7dd3fc');
      root.style.setProperty('--adaptive-glow-1', 'rgba(125, 211, 252, 0.22)');
      root.style.setProperty('--adaptive-glow-2', 'rgba(192, 216, 232, 0.14)');
      return;
    }

    let cancelled = false;
    void extractAlbumPalette(
      currentTrack.artworkUrl,
      currentTrack.dominantColor,
      currentTrack.secondaryColor
    ).then((palette) => {
      if (cancelled) return;
      root.style.setProperty('--adaptive-primary', palette.primary);
      root.style.setProperty('--adaptive-glow-1', palette.glow1);
      root.style.setProperty('--adaptive-glow-2', palette.glow2);
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack, adaptiveAlbumColor]);

  // Battery Saver detection + HTML attribute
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

  // Local state persistence
  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify({
          isGuest,
          hasCompletedSetup,
          devicePairingCode,
          activeView,
          currentTrackId,
          dynamicTracks: dynamicTracks.slice(-40),
          playHistory: playHistory.slice(0, 20),
          knownArtists: knownArtists.slice(0, 20),
          playlists,
          likedTrackIds,
          followedArtistIds,
          recentSearches: recentSearches.slice(0, 20),
          lyricsFormat,
          providers,
          themeId,
          playerDesignId,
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
    isGuest,
    hasCompletedSetup,
    devicePairingCode,
    activeView,
    currentTrackId,
    dynamicTracks,
    playHistory,
    knownArtists,
    playlists,
    likedTrackIds,
    followedArtistIds,
    recentSearches,
    lyricsFormat,
    providers,
    themeId,
    playerDesignId,
    darkMode,
    adaptiveAlbumColor,
    batteryMode,
    activityLogs,
  ]);

  // Playback Actions backed by LiveAudioEngine (always resolves full-length YouTube audio first!)
  const playRequestSeqRef = useRef(0);
  const playTrack = useCallback(
    (trackOrId: Track | string, startTime = 0) => {
      const target =
        typeof trackOrId === 'string'
          ? tracks.find((t) => t.id === trackOrId) || null
          : trackOrId;
      if (!target) return;

      const seq = ++playRequestSeqRef.current;
      registerTracks([target]);
      setCurrentTrackId(target.id);
      setCurrentTime(startTime);
      setPlaybackDuration(target.duration || 30);
      setIsPlaying(true);

      setPlayHistory((prev) => [target, ...prev.filter((t) => t.id !== target.id)].slice(0, 18));
      void appendActivityLog(
        'Played Live Track',
        target.title,
        `${target.artist}${target.bpm ? ` · ${target.bpm} BPM` : ''}`
      );

      if (target.youtubeVideoId) {
        void audioEngine.playTrack(target, startTime, true);
        return;
      }

      // Resolve full-length YouTube song automatically so user never gets stuck on a 30s preview!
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
              registerTracks([resolvedTrack]);
              setTrendingTracks((prev) =>
                prev.map((t) => (t.id === target.id ? resolvedTrack : t))
              );
              setPlaybackDuration(fullDur || 180);
              void audioEngine.playTrack(resolvedTrack, startTime, true);
              return;
            }
          }
        } catch {
          // fallback to streamUrl below
        }
        if (seq !== playRequestSeqRef.current) return;
        void audioEngine.playTrack(target, startTime, true);
      })();
    },
    [tracks, registerTracks, appendActivityLog]
  );

  const nextTrack = useCallback(() => {
    if (!currentTrack) return;
    let next: Track | undefined;
    if (shuffle) {
      const candidates = tracks.filter((t) => t.id !== currentTrack.id);
      next = candidates[Math.floor(Math.random() * candidates.length)];
    } else {
      next = queue[0];
    }
    if (next) {
      playTrack(next, 0);
    }
  }, [shuffle, tracks, currentTrack, queue, playTrack]);

  const prevTrack = useCallback(() => {
    if (!currentTrack) return;
    if (currentTime > 4) {
      audioEngine.seekTo(0);
      setCurrentTime(0);
      return;
    }
    const prev = queue[queue.length - 1];
    if (prev) {
      playTrack(prev, 0);
    }
  }, [currentTrack, currentTime, queue, playTrack]);

  // Bind Real Audio Engine Callbacks
  useEffect(() => {
    audioEngine.setCallbacks({
      onTimeUpdate: (cur, dur) => {
        setCurrentTime(Number(cur.toFixed(2)));
        if (dur > 0) {
          setPlaybackDuration(Number(dur.toFixed(2)));
        }
      },
      onStateChange: (playing) => {
        setIsPlaying(playing);
      },
      onEnded: () => {
        if (repeat === 'one' && currentTrack) {
          audioEngine.seekTo(0);
          void audioEngine.resume();
        } else if (repeat === 'all' || queue.length > 0) {
          nextTrack();
        } else {
          setIsPlaying(false);
        }
      },
      onError: (msg) => {
        showToast(msg);
      },
    });
  }, [repeat, currentTrack, queue.length, nextTrack, showToast]);

  const playMix = useCallback(
    (mix: MixCard) => {
      if (mix.tracks.length === 0) return;
      registerTracks(mix.tracks);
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
  }, [currentTrack, isPlaying, currentTime]);

  const seekTo = useCallback(
    (time: number) => {
      const maxDur = playbackDuration || currentTrack?.duration || 30;
      const clamped = Math.max(0, Math.min(maxDur, time));
      setCurrentTime(Number(clamped.toFixed(2)));
      audioEngine.seekTo(clamped);
    },
    [playbackDuration, currentTrack]
  );

  const toggleShuffle = useCallback(() => {
    setShuffle((s) => {
      showToast(!s ? 'Shuffle enabled' : 'Shuffle disabled');
      return !s;
    });
  }, [showToast]);

  const cycleRepeat = useCallback(() => {
    setRepeat((r) => {
      const next: RepeatMode = r === 'off' ? 'all' : r === 'all' ? 'one' : 'off';
      showToast(
        next === 'one' ? 'Repeat track' : next === 'all' ? 'Repeat queue' : 'Repeat off'
      );
      return next;
    });
  }, [showToast]);

  const setVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(1, vol));
      setVolumeState(clamped);
      if (clamped > 0 && isMuted) setIsMuted(false);
      audioEngine.setVolume(clamped, clamped === 0);
    },
    [isMuted]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((m) => {
      const next = !m;
      audioEngine.setVolume(volume, next);
      return next;
    });
  }, [volume]);

  const getAudioFrequencyBins = useCallback((count = 24): number[] => {
    return audioEngine.getFrequencyBins(count);
  }, []);

  // Auth & Playlist Sync Actions
  const syncGoogleAndYouTubePlaylists = useCallback(
    async (interactive = false) => {
      let token = getGoogleAccessToken();
      let activeUser = firebaseUser;

      if (!token && interactive) {
        try {
          const cred = await signInWithGooglePopup();
          activeUser = cred.user;
          token = getGoogleAccessToken();
          setIsGuest(false);
          setHasCompletedSetup(true);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Google Sign-In cancelled');
          return;
        }
      }

      if (token) {
        await syncYouTubePlaylistsWithToken(token, activeUser);
        showToast('Synced Google Account & YouTube Playlists');
        return;
      }

      if (activeUser && activeUser.emailVerified) {
        await restoreCloudBackup();
      } else {
        showToast('Sign in with Google to sync Google & YouTube Playlists');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [firebaseUser, syncYouTubePlaylistsWithToken, showToast]
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      const cred = await signInWithGooglePopup();
      setIsGuest(false);
      setHasCompletedSetup(true);
      if (activeView === 'onboarding') setActiveView('home');
      showToast(`Signed in as ${cred.user.displayName || cred.user.email || 'Google User'}`);
      void appendActivityLog(
        'Google Sign-In',
        'Account Connected',
        'Google Cloud & YouTube playlist sync unlocked'
      );
      const token = getGoogleAccessToken();
      if (token) {
        void syncYouTubePlaylistsWithToken(token, cred.user);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google Sign-In cancelled');
    }
  }, [activeView, appendActivityLog, showToast, syncYouTubePlaylistsWithToken]);

  const continueAsGuest = useCallback(() => {
    setIsGuest(true);
    setHasCompletedSetup(true);
    setActiveView('home');
    showToast(`Guest mode active (offline cache limited to ${GUEST_OFFLINE_CACHE_LIMIT} tracks)`);
  }, [showToast]);

  const signOutAccount = useCallback(async () => {
    await signOutFirebase();
    setIsGuest(true);
    setActiveRoomId(null);
    setActiveView('onboarding');
    showToast('Signed out — switched to Setup');
  }, [showToast]);

  const regeneratePairingCode = useCallback(() => {
    const code = `HYTE-${Math.floor(100 + Math.random() * 899)}`;
    setDevicePairingCode(code);
    showToast(`New pairing code: ${code}`);
  }, [showToast]);

  const toggleLikeTrack = useCallback(
    (trackOrId: Track | string) => {
      if (typeof trackOrId !== 'string') registerTracks([trackOrId]);
      const trackId = typeof trackOrId === 'string' ? trackOrId : trackOrId.id;
      setLikedTrackIds((prev) => {
        const exists = prev.includes(trackId);
        const next = exists ? prev.filter((id) => id !== trackId) : [...prev, trackId];
        showToast(exists ? 'Removed from Liked Songs' : 'Added to Liked Songs');
        if (firebaseUser && firebaseUser.emailVerified) {
          void updateDoc(doc(db, 'users', firebaseUser.uid), {
            likedTrackIds: next.slice(0, 200),
            updatedAt: serverTimestamp(),
          }).catch((err) =>
            handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`)
          );
        }
        return next;
      });
    },
    [firebaseUser, registerTracks, showToast]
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

  // Live Artist Profile Lookup (/api/artist/:id?name=...)
  const openArtistProfile = useCallback(
    (artistId: string, artistName?: string) => {
      setSelectedArtistId(artistId);
      setShowFullscreenPlayer(false);
      setShowSearchModal(false);
      setActiveView('artist');
      setArtistLoading(true);
      setArtistError(null);

      const url = `/api/artist/${encodeURIComponent(artistId)}${
        artistName ? `?name=${encodeURIComponent(artistName)}` : ''
      }`;

      fetch(url)
        .then(async (res) => {
          if (!res.ok) throw new Error('Artist catalog unavailable');
          return (await res.json()) as ArtistProfile;
        })
        .then((profile) => {
          setArtistProfile(profile);
          if (profile.topTracks.length > 0) registerTracks(profile.topTracks);
          setKnownArtists((prev) => [profile, ...prev.filter((a) => a.id !== profile.id)].slice(0, 12));
        })
        .catch((err) => {
          setArtistProfile(null);
          setArtistError(err instanceof Error ? err.message : 'Unable to load artist');
        })
        .finally(() => {
          setArtistLoading(false);
        });
    },
    [registerTracks]
  );

  const reorderQueuePlayNext = useCallback(
    (trackId: string) => {
      if (!currentTrack) return;
      setQueueOrder((prev) => {
        const filtered = prev.filter((id) => id !== trackId);
        const curIdx = filtered.indexOf(currentTrack.id);
        filtered.splice(curIdx + 1, 0, trackId);
        return filtered;
      });
      const t = tracks.find((x) => x.id === trackId);
      if (t) showToast(`Added "${t.title}" to play next`);
    },
    [currentTrack, tracks, showToast]
  );

  // Playlists (with tracksMeta persistence so Google Cloud playlists restore completely across reloads)
  const createPlaylist = useCallback(
    async (title: string) => {
      const clean = title.trim().slice(0, 100);
      if (!clean) return;
      const id = `pl-${Date.now()}`;
      const seedTracks = currentTrack ? [currentTrack] : [];
      const seedIds = seedTracks.map((t) => t.id);
      const newPl: Playlist = {
        id,
        title: clean,
        type: 'Playlist',
        source: 'hyte',
        subtitle: firebaseUser ? `Google Synced · ${firebaseUser.displayName || 'You'} · ${seedIds.length} songs` : 'Guest · Local',
        trackCount: seedIds.length,
        artworkUrl: currentTrack?.artworkUrl || '',
        artworkAlt: clean,
        trackIds: seedIds,
        tracksMeta: seedTracks,
        ownerName: firebaseUser?.displayName || 'Guest',
      };
      setPlaylists((prev) => [newPl, ...prev]);
      showToast(`Created playlist "${clean}"`);
      void appendActivityLog('Created Playlist', clean, `${seedIds.length} track(s)`);

      if (firebaseUser && firebaseUser.emailVerified && userDocReady) {
        const path = `users/${firebaseUser.uid}/playlists/${id}`;
        try {
          await setDoc(doc(db, 'users', firebaseUser.uid, 'playlists', id), {
            ownerId: firebaseUser.uid,
            title: clean,
            type: 'Playlist',
            source: 'hyte',
            trackIds: seedIds,
            tracksMeta: seedTracks.map(sanitizeTrackMeta),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
    },
    [firebaseUser, userDocReady, currentTrack, showToast, appendActivityLog]
  );

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, track: Track) => {
      registerTracks([track]);
      let updatedIds: string[] = [];
      let updatedMeta: Track[] = [];
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (pl.trackIds.includes(track.id)) {
            updatedIds = pl.trackIds;
            updatedMeta = pl.tracksMeta || [];
            return pl;
          }
          updatedIds = [...pl.trackIds, track.id].slice(0, 200);
          const baseMeta = pl.tracksMeta || [];
          updatedMeta = [...baseMeta.filter((m) => m.id !== track.id), track].slice(0, 200);
          return {
            ...pl,
            trackIds: updatedIds,
            tracksMeta: updatedMeta,
            trackCount: updatedIds.length,
            artworkUrl: pl.artworkUrl || track.artworkUrl,
          };
        })
      );
      showToast(`Added "${track.title}" to playlist`);
      if (firebaseUser && firebaseUser.emailVerified && userDocReady && updatedIds.length > 0) {
        try {
          await updateDoc(doc(db, 'users', firebaseUser.uid, 'playlists', playlistId), {
            trackIds: updatedIds,
            tracksMeta: updatedMeta.map(sanitizeTrackMeta),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // ignore if local-only
        }
      }
    },
    [firebaseUser, userDocReady, registerTracks, showToast]
  );

  // Live Multi-Source Search Proxy
  const searchYouTubeMusic = useCallback(
    async (queryStr: string) => {
      const clean = queryStr.trim();
      if (!clean) {
        setSearchResults([]);
        setSearchSource('idle');
        return;
      }
      setIsSearching(true);
      try {
        const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(clean)}`);
        if (!res.ok) throw new Error('Search failed');
        const data = (await res.json()) as { source: string; results: Track[] };
        const liveResults = data.results || [];
        registerTracks(liveResults);
        setSearchResults(liveResults);
        setSearchSource(data.source);
      } catch {
        setSearchResults([]);
        setSearchSource('error');
        showToast('Live search temporarily unavailable');
      } finally {
        setIsSearching(false);
      }
    },
    [registerTracks, showToast]
  );

  const addRecentSearch = useCallback((item: RecentSearchItem) => {
    setRecentSearches((prev) => [item, ...prev.filter((x) => x.label !== item.label)].slice(0, 12));
  }, []);

  const removeRecentSearch = useCallback((id: string) => {
    setRecentSearches((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
  }, []);

  // Cycle across real fetched lyric match candidates (1/N)
  const cycleLyricProvider = useCallback(
    (dir: 1 | -1) => {
      if (lyricMatches.length > 1 && currentTrack) {
        const nextIdx = (lyricMatchIndex - 1 + dir + lyricMatches.length) % lyricMatches.length;
        const chosenMatch = lyricMatches[nextIdx];
        setLyricMatchIndex(nextIdx + 1);
        setLyricsMap((prev) => ({ ...prev, [currentTrack.id]: chosenMatch.lines }));
        setLyricsStatus(chosenMatch.status);
        setLyricsFormat(chosenMatch.status === 'synced' ? chosenMatch.format : 'lbl');
        const matchingProv = providers.find((p) => p.nickname === chosenMatch.providerNickname);
        if (matchingProv) setActiveProviderId(matchingProv.id);
        return;
      }

      const enabled = providers.filter((p) => p.enabled);
      if (enabled.length === 0 || !currentTrack) return;
      const curIdx = enabled.findIndex((p) => p.id === activeProviderId);
      const nextIdx = (curIdx + dir + enabled.length) % enabled.length;
      void refetchLyrics(currentTrack.id, enabled[nextIdx].id);
    },
    [lyricMatches, lyricMatchIndex, currentTrack, providers, activeProviderId, refetchLyrics]
  );

  const adjustLyricOffset = useCallback((delta: number) => {
    setLyricOffset((prev) => Number(Math.max(-15, Math.min(15, prev + delta)).toFixed(1)));
  }, []);

  const updateLyricLine = useCallback(
    (trackId: string, lineId: string, updates: Partial<LyricLine>) => {
      const track = tracks.find((t) => t.id === trackId) || currentTrack;
      setLyricsMap((prev) => {
        const list = prev[trackId] || [];
        return {
          ...prev,
          [trackId]: list.map((line) => {
            if (line.id !== lineId) return line;
            const merged = { ...line, ...updates };
            if (updates.text !== undefined || updates.time !== undefined) {
              return generateWordTimings(merged.id, merged.time, merged.text, track?.bpm ?? null);
            }
            return merged;
          }),
        };
      });
    },
    [tracks, currentTrack]
  );

  const addLyricLine = useCallback(
    (trackId: string, text: string, time: number): LyricLine => {
      const track = tracks.find((t) => t.id === trackId) || currentTrack;
      const newLine = generateWordTimings(`line-${Date.now()}`, time, text, track?.bpm ?? null);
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
    [tracks, currentTrack]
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
          return generateWordTimings(line.id, snapped, line.text, track.bpm);
        });
        return { ...prev, [trackId]: aligned };
      });
      showToast(`Aligned lyric stems to ${track.bpm} BPM grid`);
    },
    [tracks, currentTrack, showToast]
  );

  const saveCustomLyricsToCloud = useCallback(
    async (trackId: string) => {
      if (isGuest || !firebaseUser || !firebaseUser.emailVerified) {
        showToast('Saved locally — sign in with Google to sync lyrics to Cloud');
        return;
      }
      const lines = (lyricsMap[trackId] || []).slice(0, 300).map((l) => ({
        id: l.id,
        time: l.time,
        text: l.text.slice(0, 200),
      }));
      if (lines.length === 0) {
        showToast('Add or fetch lyric lines before saving to Cloud');
        return;
      }
      const path = `users/${firebaseUser.uid}/customLyrics/${trackId}`;
      try {
        await setDoc(doc(db, 'users', firebaseUser.uid, 'customLyrics', trackId), {
          ownerId: firebaseUser.uid,
          trackId,
          format: lyricsFormat,
          providerId: activeProviderId,
          offsetSeconds: lyricOffset,
          lines,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Custom lyrics synced to Firebase Cloud');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [isGuest, firebaseUser, lyricsMap, lyricsFormat, activeProviderId, lyricOffset, showToast]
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

  // Offline Cache + Exports
  const cacheTrackOffline = useCallback(
    (trackOrId: Track | string) => {
      const target =
        typeof trackOrId === 'string'
          ? tracks.find((t) => t.id === trackOrId) || currentTrack
          : trackOrId;
      if (!target) return;
      registerTracks([target]);
      const lines = lyricsMap[target.id] || [];
      const provName = providers.find((p) => p.id === activeProviderId)?.nickname || 'Unison';
      const result = cacheTrackWithLyrics(
        offlineCache,
        target,
        lines,
        lyricsFormat,
        provName,
        isGuest
      );
      if (!result.ok) {
        showToast(result.reason || 'Guest offline cache limit reached');
        return;
      }
      setOfflineCache(result.cache);
      showToast(
        lines.length > 0
          ? `Cached "${target.title}" with ${lines.length} preloaded ${lyricsFormat.toUpperCase()} lines`
          : `Cached "${target.title}" for offline playback`
      );
      void appendActivityLog(
        'Offline Cached',
        target.title,
        `${lines.length} preloaded lyric lines (${provName})`
      );
    },
    [
      tracks,
      currentTrack,
      registerTracks,
      lyricsMap,
      providers,
      activeProviderId,
      offlineCache,
      lyricsFormat,
      isGuest,
      showToast,
      appendActivityLog,
    ]
  );

  const uncacheTrackOffline = useCallback(
    (trackId: string) => {
      const next = removeTrackFromCache(offlineCache, trackId);
      setOfflineCache(next);
      showToast('Removed from offline cache');
    },
    [offlineCache, showToast]
  );

  const exportTrackLrc = useCallback(
    (trackId: string, includeBundleHeader = false) => {
      const target = tracks.find((t) => t.id === trackId) || currentTrack;
      if (!target) return;
      const lines = lyricsMap[target.id] || [];
      exportLrcFileBlob(target, lines, includeBundleHeader);
      showToast(`Exported "${target.title}" (.LRC)`);
      void appendActivityLog('Exported .LRC', target.title, `${lines.length} timed lines`);
    },
    [tracks, currentTrack, lyricsMap, showToast, appendActivityLog]
  );

  const exportActivityCsv = useCallback(() => {
    const label = firebaseUser?.email || 'Guest Account';
    exportActivityLogsCsv(activityLogs, playlists, label);
    showToast('Exported activity & library as CSV');
  }, [firebaseUser, activityLogs, playlists, showToast]);

  const exportActivityPdf = useCallback(() => {
    const label = firebaseUser?.email || 'Guest Account';
    exportActivityLogsPdf(
      activityLogs,
      playlists,
      label,
      Object.keys(offlineCache).length
    );
    showToast('Exported activity & backup report as PDF');
  }, [firebaseUser, activityLogs, playlists, offlineCache, showToast]);

  // Hyte Music Share Room Actions (Zero fake queue — starts empty)
  const createShareRoom = useCallback(
    async (roomName: string) => {
      if (isGuest || !firebaseUser || !firebaseUser.emailVerified) {
        showToast('Guest accounts cannot host Share Rooms — please sign in with Google');
        return;
      }
      const cleanName = roomName.trim().slice(0, 80) || 'Hyte Live Session';
      const roomId = `hyte-${Math.random().toString(36).slice(2, 7)}`;
      const path = `shareRooms/${roomId}`;
      try {
        await setDoc(doc(db, 'shareRooms', roomId), {
          hostId: firebaseUser.uid,
          hostName: (firebaseUser.displayName || 'Host').slice(0, 80),
          roomName: cleanName,
          isActive: true,
          currentTrackId: currentTrack?.id || '',
          playbackPosition: Math.floor(currentTime),
          isPlaying,
          queue: [],
          reactions: { fire: 0, heart: 0, headphones: 0, sparkles: 0 },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setActiveRoomId(roomId);
        showToast(`Created Hyte Share Room "${cleanName}"`);
        void appendActivityLog('Hosted Share Room', cleanName, `Room ID: ${roomId}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [isGuest, firebaseUser, currentTrack, currentTime, isPlaying, showToast, appendActivityLog]
  );

  const joinShareRoom = useCallback(
    (roomId: string) => {
      if (isGuest || !firebaseUser) {
        showToast('Sign in with Google to join live cloud Share Rooms');
        return;
      }
      setActiveRoomId(roomId);
      showToast(`Connected to room ${roomId}`);
    },
    [isGuest, firebaseUser, showToast]
  );

  const leaveShareRoom = useCallback(() => {
    setActiveRoomId(null);
    setActiveRoom(null);
    showToast('Left Hyte Share Room');
  }, [showToast]);

  const toggleRoomPlayPause = useCallback(async () => {
    togglePlay();
    if (!activeRoom || !firebaseUser || activeRoom.hostId !== firebaseUser.uid) return;
    const path = `shareRooms/${activeRoom.id}`;
    try {
      await updateDoc(doc(db, 'shareRooms', activeRoom.id), {
        isPlaying: !isPlaying,
        playbackPosition: Math.floor(currentTime),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }, [togglePlay, activeRoom, firebaseUser, isPlaying, currentTime]);

  const roomSelectTrack = useCallback(
    async (trackId: string) => {
      playTrack(trackId, 0);
      if (!activeRoom || !firebaseUser || activeRoom.hostId !== firebaseUser.uid) return;
      const path = `shareRooms/${activeRoom.id}`;
      try {
        await updateDoc(doc(db, 'shareRooms', activeRoom.id), {
          currentTrackId: trackId,
          playbackPosition: 0,
          isPlaying: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [playTrack, activeRoom, firebaseUser]
  );

  const upvoteRoomQueueItem = useCallback(
    async (itemId: string) => {
      if (!activeRoom || !firebaseUser) {
        showToast('Sign in with Google to upvote tracks in live Share Rooms');
        return;
      }
      const nextQueue = activeRoom.queue
        .map((q) => {
          if (q.id !== itemId) return q;
          const voters = q.voterIds || [];
          const hasVoted = voters.includes(firebaseUser.uid);
          return {
            ...q,
            votes: Math.max(0, q.votes + (hasVoted ? -1 : 1)),
            voterIds: hasVoted
              ? voters.filter((v) => v !== firebaseUser.uid)
              : [...voters, firebaseUser.uid],
          };
        })
        .sort((a, b) => b.votes - a.votes)
        .slice(0, 50);

      const path = `shareRooms/${activeRoom.id}`;
      try {
        await updateDoc(doc(db, 'shareRooms', activeRoom.id), {
          queue: nextQueue,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [activeRoom, firebaseUser, showToast]
  );

  const addSongToRoomQueue = useCallback(
    async (trackOrQuery: Track | string) => {
      if (!activeRoom || !firebaseUser) {
        showToast('Sign in with Google to queue tracks in live rooms');
        return;
      }

      let matched: Track | undefined;
      if (typeof trackOrQuery !== 'string') {
        matched = trackOrQuery;
        registerTracks([matched]);
      } else {
        const trimmed = trackOrQuery.trim();
        if (!trimmed) return;
        matched =
          tracks.find((t) => t.id === trimmed) ||
          tracks.find((t) => t.title.toLowerCase().includes(trimmed.toLowerCase()));
        if (!matched) {
          // Live search via backend so user can queue any real song by name!
          try {
            const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(trimmed)}`);
            if (res.ok) {
              const data = (await res.json()) as { results: Track[] };
              if (data.results?.[0]) {
                matched = data.results[0];
                registerTracks([matched]);
              }
            }
          } catch {
            // handled below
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
        requestedBy: (firebaseUser.displayName || 'Listener').slice(0, 40),
        votes: 1,
        voterIds: [firebaseUser.uid],
      };

      const nextQueue = [...activeRoom.queue, newItem]
        .sort((a, b) => b.votes - a.votes)
        .slice(0, 50);
      const path = `shareRooms/${activeRoom.id}`;
      try {
        await updateDoc(doc(db, 'shareRooms', activeRoom.id), {
          queue: nextQueue,
          updatedAt: serverTimestamp(),
        });
        showToast(`Added "${matched.title}" to room queue`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [activeRoom, firebaseUser, tracks, registerTracks, showToast]
  );

  const triggerRoomReaction = useCallback(
    async (type: 'fire' | 'heart' | 'headphones' | 'sparkles') => {
      if (!activeRoom || !firebaseUser) return;
      const nextReactions = {
        ...activeRoom.reactions,
        [type]: (activeRoom.reactions[type] || 0) + 1,
      };
      const path = `shareRooms/${activeRoom.id}`;
      try {
        await updateDoc(doc(db, 'shareRooms', activeRoom.id), {
          reactions: nextReactions,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [activeRoom, firebaseUser]
  );

  const sendRoomMessage = useCallback(
    async (text: string) => {
      if (!activeRoom || !firebaseUser || !firebaseUser.emailVerified) {
        showToast('Join an active room with Google Sign-In to chat');
        return;
      }
      const clean = text.trim().slice(0, 300);
      if (!clean) return;
      const msgId = `msg-${Date.now()}`;
      const path = `shareRooms/${activeRoom.id}/messages/${msgId}`;
      try {
        await setDoc(doc(db, 'shareRooms', activeRoom.id, 'messages', msgId), {
          roomId: activeRoom.id,
          senderId: firebaseUser.uid,
          senderName: (firebaseUser.displayName || 'Listener').slice(0, 80),
          text: clean,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [activeRoom, firebaseUser, showToast]
  );

  // Personalization & Cloud Backup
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
        setThemeIdState('glacier');
      }
    },
    [themeId]
  );

  const triggerCloudBackup = useCallback(async () => {
    if (isGuest || !firebaseUser || !firebaseUser.emailVerified) {
      showToast('Cloud backup requires Google Sign-In');
      return;
    }
    const uid = firebaseUser.uid;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        appThemeId: themeId,
        playerDesignId,
        darkMode,
        adaptiveAlbumColor,
        batteryMode,
        devicePairingCode,
        customProviderNames: providers
          .filter((p) => p.isCustom)
          .map((p) => p.nickname)
          .slice(0, 20),
        likedTrackIds: likedTrackIds.slice(0, 200),
        updatedAt: serverTimestamp(),
      });

      for (const pl of playlists.filter((p) => p.type === 'Playlist').slice(0, 20)) {
        const ref = doc(db, 'users', uid, 'playlists', pl.id);
        const resolvedMeta =
          pl.tracksMeta && pl.tracksMeta.length > 0
            ? pl.tracksMeta
            : pl.trackIds
                .map((id) => tracks.find((t) => t.id === id))
                .filter((t): t is Track => Boolean(t));
        batch.set(
          ref,
          {
            ownerId: uid,
            title: pl.title.slice(0, 100),
            type: pl.type,
            source: pl.source || 'hyte',
            trackIds: pl.trackIds.slice(0, 200),
            tracksMeta: resolvedMeta.slice(0, 120).map(sanitizeTrackMeta),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      await batch.commit();
      const stamp = `Backed up at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      setLastBackupLabel(stamp);
      showToast('Cloud backup saved to Firebase');
      void appendActivityLog('Cloud Backup', 'Library & Preferences', stamp);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  }, [
    isGuest,
    firebaseUser,
    themeId,
    playerDesignId,
    darkMode,
    adaptiveAlbumColor,
    batteryMode,
    devicePairingCode,
    providers,
    likedTrackIds,
    playlists,
    tracks,
    showToast,
    appendActivityLog,
  ]);

  const restoreCloudBackup = useCallback(async () => {
    if (isGuest || !firebaseUser || !firebaseUser.emailVerified) {
      showToast('Cloud restore requires Google Sign-In');
      return;
    }
    const uid = firebaseUser.uid;
    try {
      const userSnap = await getDoc(doc(db, 'users', uid));
      if (userSnap.exists()) {
        const data = userSnap.data();
        if (data.appThemeId) setThemeIdState(data.appThemeId as ThemeId);
        if (data.playerDesignId) setPlayerDesignId(data.playerDesignId as PlayerDesignId);
        if (typeof data.darkMode === 'boolean') setDarkModeState(data.darkMode);
        if (typeof data.adaptiveAlbumColor === 'boolean')
          setAdaptiveAlbumColor(data.adaptiveAlbumColor);
        if (data.batteryMode) setBatteryMode(data.batteryMode as BatteryMode);
        if (Array.isArray(data.likedTrackIds)) setLikedTrackIds(data.likedTrackIds);
      }
      const plSnap = await getDocs(
        query(collection(db, `users/${uid}/playlists`), where('ownerId', '==', uid))
      );
      if (!plSnap.empty) {
        const hydrated: Track[] = [];
        const restored: Playlist[] = plSnap.docs.map((d) => {
          const data = d.data();
          const ids: string[] = Array.isArray(data.trackIds) ? data.trackIds : [];
          const metaList: Track[] = Array.isArray(data.tracksMeta)
            ? (data.tracksMeta as Track[])
            : [];
          if (metaList.length > 0) hydrated.push(...metaList);
          const first = metaList.find((t) => t.id === ids[0]) || tracks.find((t) => t.id === ids[0]);
          const source = (data.source as 'hyte' | 'youtube') || 'hyte';
          return {
            id: d.id,
            title: String(data.title || 'Restored Playlist'),
            type: (data.type as Playlist['type']) || 'Playlist',
            source,
            subtitle:
              source === 'youtube'
                ? `YouTube · ${firebaseUser.displayName || 'Google'} · ${ids.length} songs`
                : `Google Synced · ${firebaseUser.displayName || 'You'} · ${ids.length} songs`,
            trackCount: ids.length,
            artworkUrl: first?.artworkUrl || '',
            artworkAlt: String(data.title || 'Restored Playlist'),
            trackIds: ids,
            tracksMeta: metaList,
          };
        });
        if (hydrated.length > 0) registerTracks(hydrated);
        setPlaylists(restored);
      }
      setLastBackupLabel('Restored from Cloud just now');
      showToast('Restored settings & playlists from Firebase');
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
  }, [isGuest, firebaseUser, tracks, registerTracks, showToast]);

  const resetPreferences = useCallback(() => {
    setThemeIdState('glacier');
    setPlayerDesignId('screenshot-split');
    setDarkModeState(true);
    setAdaptiveAlbumColor(true);
    setBatteryMode('auto');
    setProviders(DEFAULT_PROVIDERS);
    showToast('Reset to Blue & Silver defaults');
  }, [showToast]);

  const value: AppContextValue = {
    authReady,
    firebaseUser,
    isGuest,
    hasCompletedSetup,
    devicePairingCode,
    signInWithGoogle,
    continueAsGuest,
    signOutAccount,
    regeneratePairingCode,
    activeView,
    setActiveView,
    selectedArtistId,
    artistProfile,
    artistLoading,
    artistError,
    openArtistProfile,
    showFullscreenPlayer,
    setShowFullscreenPlayer,
    showSearchModal,
    setShowSearchModal,
    showQueueDrawer,
    setShowQueueDrawer,
    discoverLoading,
    discoverError,
    refreshDiscover,
    tracks,
    trendingTracks,
    topAlbums,
    mixes,
    playHistory,
    knownArtists,
    playlists,
    youtubePlaylists,
    youtubePlaylistsLoading,
    youtubeAccountSynced,
    syncGoogleAndYouTubePlaylists,
    createPlaylist,
    addTrackToPlaylist,
    currentTrack,
    isPlaying,
    currentTime,
    playbackDuration,
    shuffle,
    repeat,
    volume,
    isMuted,
    likedTrackIds,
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
    getAudioFrequencyBins,
    searchResults,
    searchSource,
    isSearching,
    searchYouTubeMusic,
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
    lyricOffset,
    adjustLyricOffset,
    providers,
    activeProviderId,
    setActiveProviderId,
    lyricMatchIndex,
    lyricMatchTotal,
    cycleLyricProvider,
    refetchLyrics,
    updateLyricLine,
    addLyricLine,
    autoSyncLyrics,
    saveCustomLyricsToCloud,
    toggleProviderEnabled,
    moveProvider,
    addCustomProvider,
    offlineCache,
    cacheTrackOffline,
    uncacheTrackOffline,
    exportTrackLrc,
    activityLogs,
    exportActivityCsv,
    exportActivityPdf,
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
    themeId,
    setThemeId,
    playerDesignId,
    setPlayerDesignId,
    darkMode,
    setDarkMode,
    adaptiveAlbumColor,
    setAdaptiveAlbumColor,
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
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = (): AppContextValue => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};
