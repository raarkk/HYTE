import {
  CompactWordLyricsDoc,
  LocalFolderConfig,
  LocalFolderMode,
  LocalFolderTrack,
  LocalTrackMetadataJson,
  LyricLine,
  Track,
} from '../types/music';
import { buildLrcFileContent } from './exporters';
import { parseLrcTextContent } from './lrcParser';
import { fromCompactWordLyricsDoc, toCompactWordLyricsDoc, trackHasWordTimings } from './lyricsEngine';
import { probeAudioBlobDurationSec } from './offlineAudioDb';

const LOCAL_FOLDER_DB_NAME = 'raarkk_local_folder_v1';
const LOCAL_FOLDER_DB_VERSION = 1;
const CONFIG_STORE = 'folder_config';
const FALLBACK_TRACKS_STORE = 'fallback_tracks';
const ACTIVE_CONFIG_KEY = 'active_config';

const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'm4a',
  'mp4',
  'aac',
  'wav',
  'flac',
  'ogg',
  'opus',
  'webm',
]);

// Minimal browser File System Access types (portable without external @types)
export interface FsWritableFileStream {
  write: (data: Blob | BufferSource | string) => Promise<void>;
  close: () => Promise<void>;
}

export interface FsFileHandle {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FsWritableFileStream>;
}

export interface FsDirectoryHandle {
  kind: 'directory';
  name: string;
  queryPermission?: (descriptor: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (descriptor: { mode?: 'read' | 'readwrite' }) => Promise<'granted' | 'denied' | 'prompt'>;
  getDirectoryHandle: (name: string, options?: { create?: boolean }) => Promise<FsDirectoryHandle>;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<FsFileHandle>;
  removeEntry: (name: string, options?: { recursive?: boolean }) => Promise<void>;
  entries: () => AsyncIterableIterator<[string, FsDirectoryHandle | FsFileHandle]>;
}

interface WindowWithPicker extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: string;
  }) => Promise<FsDirectoryHandle>;
}

interface StoredFolderConfigRecord {
  id: string;
  folderName: string;
  mode: LocalFolderMode;
  includeMetadataJson: boolean;
  lastScannedAt?: string;
  dirHandle?: FsDirectoryHandle;
}

interface StoredFallbackTrackRecord {
  id: string;
  stem: string;
  subfolder: string;
  audioFileName: string;
  audioMimeType: string;
  audioBlob: Blob;
  sizeBytes: number;
  lrcFileName?: string;
  lrcText?: string;
  jsonFileName?: string;
  jsonMeta?: LocalTrackMetadataJson;
  audioKind: 'full' | 'preview_30s';
  playlistTags: string[];
  track: Track;
  updatedAtMs: number;
}

// Runtime map of FS file handles keyed by LocalFolderTrack.id so offline playback reads directly from disk
const runtimeFsFileHandles = new Map<string, FsFileHandle>();

export function supportsFileSystemAccess(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as WindowWithPicker).showDirectoryPicker === 'function';
}

export function sanitizePathSegment(raw: string, fallback = 'Raarkk Music'): string {
  const cleaned = String(raw || '')
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^\.+|\.+$/g, '')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

export function normalizeSubfolderPath(raw?: string): string {
  if (!raw) return '';
  return raw
    .split(/[/\\]+/)
    .map((seg) => sanitizePathSegment(seg, ''))
    .filter(Boolean)
    .join('/');
}

export function stripFileExtension(fileName: string): { stem: string; ext: string } {
  const trimmed = String(fileName || '').trim();
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1) {
    return { stem: trimmed, ext: '' };
  }
  return {
    stem: trimmed.slice(0, dotIdx),
    ext: trimmed.slice(dotIdx + 1).toLowerCase(),
  };
}

export function isSupportedAudioFileName(fileName: string): boolean {
  const { ext } = stripFileExtension(fileName);
  return AUDIO_EXTENSIONS.has(ext);
}

export function mimeToAudioExtension(mimeType?: string, fallbackName?: string): string {
  const rawMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (rawMime === 'audio/mpeg' || rawMime === 'audio/mp3') return '.mp3';
  if (rawMime === 'audio/mp4' || rawMime === 'audio/x-m4a' || rawMime === 'audio/m4a' || rawMime === 'audio/aac') {
    return '.m4a';
  }
  if (rawMime === 'audio/flac' || rawMime === 'audio/x-flac') return '.flac';
  if (rawMime === 'audio/wav' || rawMime === 'audio/x-wav') return '.wav';
  if (rawMime === 'audio/ogg') return '.ogg';
  if (rawMime === 'audio/opus') return '.opus';
  if (rawMime === 'audio/webm') return '.webm';
  if (fallbackName) {
    const { ext } = stripFileExtension(fallbackName);
    if (ext && AUDIO_EXTENSIONS.has(ext)) return `.${ext}`;
  }
  return '.m4a';
}

export function buildPairedFileStem(track: Pick<Track, 'id' | 'youtubeVideoId' | 'artist' | 'title'>): string {
  const artist = sanitizePathSegment(track.artist || 'Unknown Artist', 'Artist').slice(0, 42);
  const title = sanitizePathSegment(track.title || 'Untitled Track', 'Track').slice(0, 56);
  const rawKey = (track.youtubeVideoId || track.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  const suffix = rawKey ? ` [${rawKey}]` : '';
  return sanitizePathSegment(`${artist} - ${title}${suffix}`, 'Raarkk Track');
}

export function parseLrcTagMetadata(lrcText: string): {
  title?: string;
  artist?: string;
  album?: string;
} {
  const out: { title?: string; artist?: string; album?: string } = {};
  const lines = String(lrcText || '').split(/\r?\n/).slice(0, 20);
  for (const line of lines) {
    const ti = line.match(/^\[ti:([^\]]+)\]/i);
    if (ti && ti[1].trim()) out.title = ti[1].trim();
    const ar = line.match(/^\[ar:([^\]]+)\]/i);
    if (ar && ar[1].trim()) out.artist = ar[1].trim();
    const al = line.match(/^\[al:([^\]]+)\]/i);
    if (al && al[1].trim()) out.album = al[1].trim();
  }
  return out;
}

export function buildLocalTrackId(subfolder: string, stem: string): string {
  const normFolder = normalizeSubfolderPath(subfolder);
  const cleanStem = sanitizePathSegment(stem, 'track');
  return `local:${normFolder ? `${normFolder}/` : ''}${cleanStem}`;
}

export function buildLocalMetadataJson(options: {
  track: Track;
  audioFileName: string;
  lrcFileName?: string;
  subfolder: string;
  audioKind: 'full' | 'preview_30s';
  playlistTags: string[];
  lyrics: LyricLine[];
}): LocalTrackMetadataJson {
  const { track, audioFileName, lrcFileName, subfolder, audioKind, playlistTags, lyrics } = options;
  const compactLyrics =
    lyrics.length > 0
      ? toCompactWordLyricsDoc(lyrics, {
          trackId: track.id,
          youtubeVideoId: track.youtubeVideoId,
        })
      : undefined;

  return {
    v: 1,
    id: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album || 'Local Folder',
    ...(track.youtubeVideoId ? { youtubeVideoId: track.youtubeVideoId } : {}),
    source: track.source,
    duration: track.duration,
    durationFormatted: track.durationFormatted,
    ...(track.artworkUrl ? { artworkUrl: track.artworkUrl } : {}),
    audioKind,
    audioFileName,
    ...(lrcFileName ? { lrcFileName } : {}),
    ...(subfolder ? { subfolder } : {}),
    playlistTags: Array.from(new Set(playlistTags.map((t) => t.trim()).filter(Boolean))),
    ...(compactLyrics ? { compactLyrics } : {}),
    savedAt: new Date().toISOString(),
  };
}

function formatDurationMMSS(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function buildFallbackArtworkSvg(title: string, artist: string): string {
  const label = sanitizePathSegment(title || artist || 'L', 'L')
    .slice(0, 2)
    .toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e2430"/><stop offset="100%" stop-color="#0b0d12"/></linearGradient></defs><rect width="320" height="320" rx="28" fill="url(#g)"/><circle cx="160" cy="160" r="84" fill="none" stroke="rgba(226,232,240,0.22)" stroke-width="2"/><text x="160" y="176" text-anchor="middle" font-family="system-ui,sans-serif" font-size="64" font-weight="700" fill="#e2e8f0">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function parseArtistTitleFromStem(stem: string): { artist: string; title: string } {
  const strippedId = stem.replace(/\s*\[[a-zA-Z0-9_-]{4,28}\]$/, '').trim();
  const dashIdx = strippedId.indexOf(' - ');
  if (dashIdx > 0 && dashIdx < strippedId.length - 3) {
    return {
      artist: strippedId.slice(0, dashIdx).trim(),
      title: strippedId.slice(dashIdx + 3).trim(),
    };
  }
  return {
    artist: 'Local Audio',
    title: strippedId || 'Untitled Track',
  };
}

function triggerSingleDownload(blob: Blob, fileName: string): void {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function openLocalFolderDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(LOCAL_FOLDER_DB_NAME, LOCAL_FOLDER_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CONFIG_STORE)) {
        db.createObjectStore(CONFIG_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(FALLBACK_TRACKS_STORE)) {
        db.createObjectStore(FALLBACK_TRACKS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local folder DB'));
  });
}

async function readStoredConfigRecord(): Promise<StoredFolderConfigRecord | null> {
  try {
    const db = await openLocalFolderDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(CONFIG_STORE, 'readonly');
      const req = tx.objectStore(CONFIG_STORE).get(ACTIVE_CONFIG_KEY);
      req.onsuccess = () => resolve((req.result as StoredFolderConfigRecord | undefined) || null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return null;
  }
}

async function writeStoredConfigRecord(record: StoredFolderConfigRecord): Promise<void> {
  const db = await openLocalFolderDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(CONFIG_STORE, 'readwrite');
    tx.objectStore(CONFIG_STORE).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to persist local folder settings'));
    };
  });
}

export async function clearStoredLocalFolderConfig(): Promise<void> {
  runtimeFsFileHandles.clear();
  try {
    const db = await openLocalFolderDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(CONFIG_STORE, 'readwrite');
      tx.objectStore(CONFIG_STORE).delete(ACTIVE_CONFIG_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // ignore
  }
}

async function listFallbackRecords(): Promise<StoredFallbackTrackRecord[]> {
  try {
    const db = await openLocalFolderDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(FALLBACK_TRACKS_STORE, 'readonly');
      const req = tx.objectStore(FALLBACK_TRACKS_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as StoredFallbackTrackRecord[]) : []);
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return [];
  }
}

async function putFallbackRecord(record: StoredFallbackTrackRecord): Promise<void> {
  const db = await openLocalFolderDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(FALLBACK_TRACKS_STORE, 'readwrite');
    tx.objectStore(FALLBACK_TRACKS_STORE).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to save track to local device storage'));
    };
  });
}

async function getFallbackRecord(id: string): Promise<StoredFallbackTrackRecord | null> {
  try {
    const db = await openLocalFolderDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(FALLBACK_TRACKS_STORE, 'readonly');
      const req = tx.objectStore(FALLBACK_TRACKS_STORE).get(id);
      req.onsuccess = () => resolve((req.result as StoredFallbackTrackRecord | undefined) || null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return null;
  }
}

async function deleteFallbackRecord(id: string): Promise<void> {
  try {
    const db = await openLocalFolderDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(FALLBACK_TRACKS_STORE, 'readwrite');
      tx.objectStore(FALLBACK_TRACKS_STORE).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // ignore
  }
}

export async function resolveLocalFolderAudioBlob(trackId: string): Promise<Blob | null> {
  if (!trackId) return null;
  const fsHandle = runtimeFsFileHandles.get(trackId);
  if (fsHandle) {
    try {
      const file = await fsHandle.getFile();
      if (file && file.size >= 1024) return file;
    } catch {
      // fall through to fallback record lookup
    }
  }
  const fallbackRec = await getFallbackRecord(trackId);
  if (fallbackRec?.audioBlob && fallbackRec.audioBlob.size >= 1024) {
    return fallbackRec.audioBlob;
  }
  return null;
}

export async function queryDirectoryPermission(
  handle: FsDirectoryHandle | undefined,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<'granted' | 'prompt' | 'denied'> {
  if (!handle) return 'denied';
  try {
    if (typeof handle.queryPermission === 'function') {
      return await handle.queryPermission({ mode });
    }
    return 'granted';
  } catch {
    return 'denied';
  }
}

export async function requestDirectoryPermission(
  handle: FsDirectoryHandle | undefined,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<'granted' | 'prompt' | 'denied'> {
  if (!handle) return 'denied';
  try {
    if (typeof handle.requestPermission === 'function') {
      return await handle.requestPermission({ mode });
    }
    return 'granted';
  } catch {
    return 'denied';
  }
}

export async function getInitialLocalFolderState(): Promise<{
  config: LocalFolderConfig;
  dirHandle: FsDirectoryHandle | null;
}> {
  const fsSupported = supportsFileSystemAccess();
  const stored = await readStoredConfigRecord();
  const fallbackCount = (await listFallbackRecords()).length;

  if (!stored) {
    if (fallbackCount > 0) {
      return {
        config: {
          folderName: 'Device Music Vault',
          mode: 'fallback',
          permissionState: 'fallback_ready',
          includeMetadataJson: true,
          fsSupported,
        },
        dirHandle: null,
      };
    }
    return {
      config: {
        folderName: 'Raarkk Music',
        mode: fsSupported ? 'fs_access' : 'fallback',
        permissionState: 'unconfigured',
        includeMetadataJson: true,
        fsSupported,
      },
      dirHandle: null,
    };
  }

  if (stored.mode === 'fallback' || !stored.dirHandle) {
    return {
      config: {
        folderName: stored.folderName || 'Device Music Vault',
        mode: 'fallback',
        permissionState: 'fallback_ready',
        includeMetadataJson: stored.includeMetadataJson ?? true,
        lastScannedAt: stored.lastScannedAt,
        fsSupported,
      },
      dirHandle: null,
    };
  }

  const perm = await queryDirectoryPermission(stored.dirHandle, 'readwrite');
  return {
    config: {
      folderName: stored.folderName || stored.dirHandle.name || 'Raarkk Music',
      mode: 'fs_access',
      permissionState: perm === 'granted' ? 'ready' : 'needs_permission',
      includeMetadataJson: stored.includeMetadataJson ?? true,
      lastScannedAt: stored.lastScannedAt,
      fsSupported,
    },
    dirHandle: stored.dirHandle,
  };
}

export async function updateLocalFolderPreferences(
  current: LocalFolderConfig,
  updates: Partial<Pick<LocalFolderConfig, 'folderName' | 'includeMetadataJson' | 'lastScannedAt' | 'mode'>>,
  dirHandle?: FsDirectoryHandle | null
): Promise<LocalFolderConfig> {
  const stored = await readStoredConfigRecord();
  const next: LocalFolderConfig = {
    ...current,
    ...updates,
    folderName: sanitizePathSegment(updates.folderName ?? current.folderName, 'Raarkk Music'),
  };
  await writeStoredConfigRecord({
    id: ACTIVE_CONFIG_KEY,
    folderName: next.folderName,
    mode: next.mode,
    includeMetadataJson: next.includeMetadataJson,
    lastScannedAt: next.lastScannedAt,
    dirHandle: dirHandle !== undefined ? dirHandle || undefined : stored?.dirHandle,
  });
  return next;
}

export async function activateFallbackMusicFolder(
  folderName: string,
  includeMetadataJson = true
): Promise<LocalFolderConfig> {
  const cleanName = sanitizePathSegment(folderName, 'Device Music Vault');
  const fsSupported = supportsFileSystemAccess();
  const config: LocalFolderConfig = {
    folderName: cleanName,
    mode: 'fallback',
    permissionState: 'fallback_ready',
    includeMetadataJson,
    fsSupported,
    lastScannedAt: new Date().toISOString(),
  };
  await writeStoredConfigRecord({
    id: ACTIVE_CONFIG_KEY,
    folderName: cleanName,
    mode: 'fallback',
    includeMetadataJson,
    lastScannedAt: config.lastScannedAt,
  });
  return config;
}

export async function pickParentAndCreateNamedMusicFolder(
  desiredName: string,
  includeMetadataJson = true
): Promise<
  | { status: 'ok'; config: LocalFolderConfig; dirHandle: FsDirectoryHandle }
  | { status: 'cancelled' }
  | { status: 'fallback_required'; message: string }
> {
  const cleanName = sanitizePathSegment(desiredName, 'Raarkk Music');
  const picker = (window as WindowWithPicker).showDirectoryPicker;
  if (typeof picker !== 'function') {
    return {
      status: 'fallback_required',
      message: 'This browser does not allow folder access directly. Switching to device download + local vault mode.',
    };
  }

  try {
    const parentHandle = await picker({
      id: 'raarkk-music-parent',
      mode: 'readwrite',
    });

    const perm = await queryDirectoryPermission(parentHandle, 'readwrite');
    if (perm !== 'granted') {
      const granted = await requestDirectoryPermission(parentHandle, 'readwrite');
      if (granted !== 'granted') {
        return {
          status: 'fallback_required',
          message: 'Folder read/write permission was declined.',
        };
      }
    }

    const namedHandle =
      parentHandle.name.toLowerCase() === cleanName.toLowerCase()
        ? parentHandle
        : await parentHandle.getDirectoryHandle(cleanName, { create: true });

    const config: LocalFolderConfig = {
      folderName: cleanName,
      mode: 'fs_access',
      permissionState: 'ready',
      includeMetadataJson,
      lastScannedAt: new Date().toISOString(),
      fsSupported: true,
    };

    await writeStoredConfigRecord({
      id: ACTIVE_CONFIG_KEY,
      folderName: cleanName,
      mode: 'fs_access',
      includeMetadataJson,
      lastScannedAt: config.lastScannedAt,
      dirHandle: namedHandle,
    });

    return { status: 'ok', config, dirHandle: namedHandle };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'AbortError') {
      return { status: 'cancelled' };
    }
    return {
      status: 'fallback_required',
      message:
        err instanceof Error && err.message
          ? `Folder picker unavailable in this context (${err.message}). Using device download + local vault fallback.`
          : 'Folder picker unavailable in this browser context. Using device download + local vault fallback.',
    };
  }
}

async function getOrCreateSubfolderHandle(
  rootHandle: FsDirectoryHandle,
  subfolder: string,
  create = true
): Promise<FsDirectoryHandle> {
  const clean = normalizeSubfolderPath(subfolder);
  if (!clean) return rootHandle;
  let current = rootHandle;
  for (const part of clean.split('/')) {
    current = await current.getDirectoryHandle(part, { create });
  }
  return current;
}

export async function createSubfolderInDirectory(
  rootHandle: FsDirectoryHandle,
  subfolderName: string
): Promise<string> {
  const normalized = normalizeSubfolderPath(subfolderName);
  if (!normalized) throw new Error('Enter a valid subfolder name');
  await getOrCreateSubfolderHandle(rootHandle, normalized, true);
  return normalized;
}

async function writeFileToDirectory(
  dirHandle: FsDirectoryHandle,
  fileName: string,
  content: Blob | string
): Promise<void> {
  const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function saveTrackFilesToLocalStorage(options: {
  mode: LocalFolderMode;
  dirHandle: FsDirectoryHandle | null;
  track: Track;
  audioBlob: Blob;
  lyrics: LyricLine[];
  includeMetadataJson: boolean;
  subfolder?: string;
  audioKind: 'full' | 'preview_30s';
  playlistTags?: string[];
}): Promise<{
  localTrack: LocalFolderTrack;
  writtenFiles: string[];
}> {
  const subfolder = normalizeSubfolderPath(options.subfolder);
  const stem = buildPairedFileStem(options.track);
  const ext = mimeToAudioExtension(options.audioBlob.type, options.track.localFileName);
  const audioFileName = `${stem}${ext}`;
  const lrcFileName = `${stem}.lrc`;
  const tags = Array.from(new Set((options.playlistTags || []).map((t) => t.trim()).filter(Boolean)));
  const shouldWriteJson = options.includeMetadataJson || tags.length > 0 || options.audioKind === 'preview_30s';
  const jsonFileName = shouldWriteJson ? `${stem}.json` : undefined;

  const lrcText = buildLrcFileContent(
    options.track,
    options.lyrics.length > 0
      ? options.lyrics
      : [{ id: 'lrc-empty', time: 0, text: `${options.track.artist} - ${options.track.title}` }],
    false
  );

  const jsonMeta = buildLocalMetadataJson({
    track: options.track,
    audioFileName,
    lrcFileName,
    subfolder,
    audioKind: options.audioKind,
    playlistTags: tags,
    lyrics: options.lyrics,
  });

  const localId = buildLocalTrackId(subfolder, stem);
  const localTrackPayload: Track = {
    ...options.track,
    id: localId,
    isLocalFile: true,
    localFileName: audioFileName,
    audioKind: options.audioKind,
    artworkUrl: options.track.artworkUrl || buildFallbackArtworkSvg(options.track.title, options.track.artist),
  };

  const writtenFiles = [audioFileName, lrcFileName, ...(jsonFileName ? [jsonFileName] : [])];

  if (options.mode === 'fs_access' && options.dirHandle) {
    const targetDir = await getOrCreateSubfolderHandle(options.dirHandle, subfolder, true);
    await writeFileToDirectory(targetDir, audioFileName, options.audioBlob);
    await writeFileToDirectory(targetDir, lrcFileName, lrcText);
    if (jsonFileName) {
      await writeFileToDirectory(targetDir, jsonFileName, JSON.stringify(jsonMeta, null, 2));
    }
    const audioFileHandle = await targetDir.getFileHandle(audioFileName);
    runtimeFsFileHandles.set(localId, audioFileHandle);
  } else {
    // Fallback mode (iOS / unsupported browsers / restricted iframes):
    // 1. Store offline playable audio + LRC + JSON locally in IndexedDB
    const fallbackRecord: StoredFallbackTrackRecord = {
      id: localId,
      stem,
      subfolder,
      audioFileName,
      audioMimeType: options.audioBlob.type || 'audio/mp4',
      audioBlob: options.audioBlob,
      sizeBytes: options.audioBlob.size,
      lrcFileName,
      lrcText,
      jsonFileName,
      jsonMeta,
      audioKind: options.audioKind,
      playlistTags: tags,
      track: localTrackPayload,
      updatedAtMs: Date.now(),
    };
    await putFallbackRecord(fallbackRecord);

    // 2. Also export paired files via native device download without uploading to any server
    triggerSingleDownload(options.audioBlob, audioFileName);
    setTimeout(() => {
      triggerSingleDownload(new Blob([lrcText], { type: 'text/plain;charset=utf-8' }), lrcFileName);
    }, 180);
    if (jsonFileName) {
      setTimeout(() => {
        triggerSingleDownload(
          new Blob([JSON.stringify(jsonMeta, null, 2)], { type: 'application/json;charset=utf-8' }),
          jsonFileName
        );
      }, 360);
    }
  }

  const compactLyrics =
    jsonMeta.compactLyrics ||
    (options.lyrics.length > 0
      ? toCompactWordLyricsDoc(options.lyrics, {
          trackId: localId,
          youtubeVideoId: options.track.youtubeVideoId,
        })
      : undefined);

  const localTrack: LocalFolderTrack = {
    id: localId,
    stem,
    subfolder,
    audioFileName,
    audioMimeType: options.audioBlob.type || 'audio/mp4',
    sizeBytes: options.audioBlob.size,
    hasLrcFile: true,
    lrcFileName,
    hasJsonFile: Boolean(jsonFileName),
    jsonFileName,
    audioKind: options.audioKind,
    playlistTags: tags,
    track: localTrackPayload,
    lyrics: options.lyrics,
    compactLyrics,
    hasWordTimings: trackHasWordTimings(options.lyrics),
    updatedAtMs: Date.now(),
    storageSource: options.mode === 'fs_access' && options.dirHandle ? 'fs_access' : 'fallback',
  };

  return { localTrack, writtenFiles };
}

interface ScannedDirectoryBucket {
  subfolder: string;
  audioHandles: Map<string, FsFileHandle>;
  lrcHandles: Map<string, FsFileHandle>;
  jsonHandles: Map<string, FsFileHandle>;
}

async function hydrateScannedPair(params: {
  subfolder: string;
  stemKey: string;
  audioHandle?: FsFileHandle;
  audioFile?: File;
  lrcText?: string;
  lrcFileName?: string;
  jsonRaw?: string;
  jsonFileName?: string;
  storageSource: 'fs_access' | 'fallback';
}): Promise<LocalFolderTrack | null> {
  const audioFile = params.audioFile || (params.audioHandle ? await params.audioHandle.getFile() : null);
  if (!audioFile || audioFile.size < 1024) return null;

  const { stem } = stripFileExtension(audioFile.name);
  const localId = buildLocalTrackId(params.subfolder, stem);
  if (params.audioHandle) {
    runtimeFsFileHandles.set(localId, params.audioHandle);
  }

  let parsedJson: Partial<LocalTrackMetadataJson> | null = null;
  if (params.jsonRaw) {
    try {
      parsedJson = JSON.parse(params.jsonRaw) as Partial<LocalTrackMetadataJson>;
    } catch {
      parsedJson = null;
    }
  }

  const lrcTags = params.lrcText ? parseLrcTagMetadata(params.lrcText) : {};
  const fallbackNames = parseArtistTitleFromStem(stem);

  const title = parsedJson?.title || lrcTags.title || fallbackNames.title;
  const artist = parsedJson?.artist || lrcTags.artist || fallbackNames.artist;
  const album = parsedJson?.album || lrcTags.album || (params.subfolder ? params.subfolder : 'Local Folder');

  let durationSec = typeof parsedJson?.duration === 'number' && parsedJson.duration > 0 ? parsedJson.duration : 0;
  if (!durationSec) {
    const probed = await probeAudioBlobDurationSec(audioFile);
    if (probed && probed > 0) durationSec = Math.round(probed);
  }

  let lyrics: LyricLine[] = [];
  let compactLyrics: CompactWordLyricsDoc | undefined;
  let hasWordTimings = false;

  if (parsedJson?.compactLyrics && Array.isArray(parsedJson.compactLyrics.lines)) {
    const restored = fromCompactWordLyricsDoc(parsedJson.compactLyrics);
    if (restored.lines.length > 0) {
      lyrics = restored.lines;
      compactLyrics = parsedJson.compactLyrics;
      hasWordTimings = restored.hasWordTimings;
    }
  }

  if (lyrics.length === 0 && params.lrcText) {
    lyrics = parseLrcTextContent(params.lrcText, durationSec || 180).lines;
    if (lyrics.length > 0) {
      compactLyrics = toCompactWordLyricsDoc(lyrics, {
        trackId: localId,
        youtubeVideoId: parsedJson?.youtubeVideoId,
      });
      hasWordTimings = compactLyrics.hasWordTimings;
    }
  }

  const inferredKind: 'full' | 'preview_30s' =
    parsedJson?.audioKind === 'preview_30s' || (durationSec > 0 && durationSec <= 34)
      ? 'preview_30s'
      : 'full';

  const playlistTags = Array.isArray(parsedJson?.playlistTags)
    ? Array.from(new Set(parsedJson.playlistTags.map((t) => String(t).trim()).filter(Boolean)))
    : [];

  const durationFormatted = parsedJson?.durationFormatted || formatDurationMMSS(durationSec);
  const track: Track = {
    id: localId,
    source: parsedJson?.source || 'youtube',
    ...(parsedJson?.youtubeVideoId ? { youtubeVideoId: parsedJson.youtubeVideoId } : {}),
    title,
    artist,
    artistId: `local-artist-${sanitizePathSegment(artist, 'local').toLowerCase().replace(/\s+/g, '-')}`,
    album,
    genre: 'Local File',
    duration: durationSec || 180,
    durationFormatted,
    artworkUrl: parsedJson?.artworkUrl || buildFallbackArtworkSvg(title, artist),
    artworkAlt: `${title} by ${artist}`,
    bpm: null,
    dominantColor: '#cbd5e1',
    secondaryColor: '#475569',
    isLocalFile: true,
    localFileName: audioFile.name,
    audioKind: inferredKind,
  };

  return {
    id: localId,
    stem,
    subfolder: params.subfolder,
    audioFileName: audioFile.name,
    audioMimeType: audioFile.type || 'audio/mp4',
    sizeBytes: audioFile.size,
    hasLrcFile: Boolean(params.lrcFileName),
    lrcFileName: params.lrcFileName,
    hasJsonFile: Boolean(params.jsonFileName),
    jsonFileName: params.jsonFileName,
    audioKind: inferredKind,
    playlistTags,
    track,
    lyrics,
    compactLyrics,
    hasWordTimings,
    updatedAtMs: audioFile.lastModified || Date.now(),
    storageSource: params.storageSource,
  };
}

export async function scanLocalMusicFolder(
  mode: LocalFolderMode,
  dirHandle: FsDirectoryHandle | null
): Promise<{
  tracks: LocalFolderTrack[];
  subfolders: string[];
  playlistTags: string[];
}> {
  if (mode === 'fallback' || !dirHandle) {
    const records = await listFallbackRecords();
    const subfolderSet = new Set<string>();
    const tagSet = new Set<string>();
    const tracks: LocalFolderTrack[] = records.map((rec) => {
      if (rec.subfolder) subfolderSet.add(rec.subfolder);
      rec.playlistTags.forEach((t) => tagSet.add(t));
      let lyrics: LyricLine[] = [];
      let compactLyrics: CompactWordLyricsDoc | undefined;
      let hasWordTimings = false;
      if (rec.jsonMeta?.compactLyrics) {
        const restored = fromCompactWordLyricsDoc(rec.jsonMeta.compactLyrics);
        lyrics = restored.lines;
        compactLyrics = rec.jsonMeta.compactLyrics;
        hasWordTimings = restored.hasWordTimings;
      } else if (rec.lrcText) {
        lyrics = parseLrcTextContent(rec.lrcText, rec.track.duration || 180).lines;
        hasWordTimings = trackHasWordTimings(lyrics);
      }
      return {
        id: rec.id,
        stem: rec.stem,
        subfolder: rec.subfolder,
        audioFileName: rec.audioFileName,
        audioMimeType: rec.audioMimeType,
        sizeBytes: rec.sizeBytes,
        hasLrcFile: Boolean(rec.lrcFileName),
        lrcFileName: rec.lrcFileName,
        hasJsonFile: Boolean(rec.jsonFileName),
        jsonFileName: rec.jsonFileName,
        audioKind: rec.audioKind,
        playlistTags: rec.playlistTags,
        track: {
          ...rec.track,
          id: rec.id,
          isLocalFile: true,
          localFileName: rec.audioFileName,
          audioKind: rec.audioKind,
        },
        lyrics,
        compactLyrics,
        hasWordTimings,
        updatedAtMs: rec.updatedAtMs,
        storageSource: 'fallback',
      };
    });

    tracks.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return {
      tracks,
      subfolders: Array.from(subfolderSet).sort((a, b) => a.localeCompare(b)),
      playlistTags: Array.from(tagSet).sort((a, b) => a.localeCompare(b)),
    };
  }

  runtimeFsFileHandles.clear();
  const buckets: ScannedDirectoryBucket[] = [];
  const subfolderSet = new Set<string>();

  async function walk(handle: FsDirectoryHandle, relPath: string, depth: number): Promise<void> {
    if (depth > 5) return;
    if (relPath) subfolderSet.add(relPath);

    const bucket: ScannedDirectoryBucket = {
      subfolder: relPath,
      audioHandles: new Map(),
      lrcHandles: new Map(),
      jsonHandles: new Map(),
    };

    for await (const [entryName, entryHandle] of handle.entries()) {
      if (entryName.startsWith('.')) continue;
      if (entryHandle.kind === 'directory') {
        const nextPath = relPath ? `${relPath}/${entryName}` : entryName;
        await walk(entryHandle, nextPath, depth + 1);
      } else if (entryHandle.kind === 'file') {
        const { stem, ext } = stripFileExtension(entryName);
        if (!stem) continue;
        const stemKey = stem.toLowerCase();
        if (AUDIO_EXTENSIONS.has(ext)) {
          bucket.audioHandles.set(stemKey, entryHandle);
        } else if (ext === 'lrc' || (ext === 'txt' && !bucket.lrcHandles.has(stemKey))) {
          bucket.lrcHandles.set(stemKey, entryHandle);
        } else if (ext === 'json') {
          const normalizedStemKey = stemKey.endsWith('.lyrics') ? stemKey.slice(0, -7) : stemKey;
          bucket.jsonHandles.set(normalizedStemKey, entryHandle);
        }
      }
    }

    buckets.push(bucket);
  }

  await walk(dirHandle, '', 0);

  const tracks: LocalFolderTrack[] = [];
  const tagSet = new Set<string>();

  for (const bucket of buckets) {
    for (const [stemKey, audioHandle] of bucket.audioHandles.entries()) {
      const lrcHandle = bucket.lrcHandles.get(stemKey);
      const jsonHandle = bucket.jsonHandles.get(stemKey);

      const [lrcText, jsonRaw] = await Promise.all([
        lrcHandle ? lrcHandle.getFile().then((f) => f.text()).catch(() => undefined) : Promise.resolve(undefined),
        jsonHandle ? jsonHandle.getFile().then((f) => f.text()).catch(() => undefined) : Promise.resolve(undefined),
      ]);

      const item = await hydrateScannedPair({
        subfolder: bucket.subfolder,
        stemKey,
        audioHandle,
        lrcText,
        lrcFileName: lrcHandle?.name,
        jsonRaw,
        jsonFileName: jsonHandle?.name,
        storageSource: 'fs_access',
      });
      if (item) {
        tracks.push(item);
        item.playlistTags.forEach((t) => tagSet.add(t));
      }
    }
  }

  tracks.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  return {
    tracks,
    subfolders: Array.from(subfolderSet).sort((a, b) => a.localeCompare(b)),
    playlistTags: Array.from(tagSet).sort((a, b) => a.localeCompare(b)),
  };
}

export async function updateLocalFolderTrackOrganization(options: {
  mode: LocalFolderMode;
  dirHandle: FsDirectoryHandle | null;
  item: LocalFolderTrack;
  newSubfolder: string;
  newPlaylistTags: string[];
  newStem?: string;
}): Promise<LocalFolderTrack> {
  const { mode, dirHandle, item } = options;
  const targetSubfolder = normalizeSubfolderPath(options.newSubfolder);
  const targetStem = sanitizePathSegment(options.newStem || item.stem, item.stem);
  const cleanTags = Array.from(new Set(options.newPlaylistTags.map((t) => t.trim()).filter(Boolean)));
  const ext = `.${stripFileExtension(item.audioFileName).ext || 'm4a'}`;
  const newAudioName = `${targetStem}${ext}`;
  const newLrcName = item.hasLrcFile ? `${targetStem}.lrc` : undefined;
  const newJsonName = `${targetStem}.json`;

  const updatedTrack: Track = {
    ...item.track,
    id: buildLocalTrackId(targetSubfolder, targetStem),
    localFileName: newAudioName,
    audioKind: item.audioKind,
  };

  const jsonMeta = buildLocalMetadataJson({
    track: updatedTrack,
    audioFileName: newAudioName,
    lrcFileName: newLrcName,
    subfolder: targetSubfolder,
    audioKind: item.audioKind,
    playlistTags: cleanTags,
    lyrics: item.lyrics,
  });

  if (mode === 'fallback' || !dirHandle) {
    const rec = await getFallbackRecord(item.id);
    if (!rec) throw new Error('Local track record not found on device storage');
    if (rec.id !== updatedTrack.id) {
      await deleteFallbackRecord(rec.id);
    }
    await putFallbackRecord({
      ...rec,
      id: updatedTrack.id,
      stem: targetStem,
      subfolder: targetSubfolder,
      audioFileName: newAudioName,
      lrcFileName: newLrcName,
      jsonFileName: newJsonName,
      jsonMeta,
      playlistTags: cleanTags,
      track: updatedTrack,
      updatedAtMs: Date.now(),
    });
    return {
      ...item,
      id: updatedTrack.id,
      stem: targetStem,
      subfolder: targetSubfolder,
      audioFileName: newAudioName,
      lrcFileName: newLrcName,
      hasJsonFile: true,
      jsonFileName: newJsonName,
      playlistTags: cleanTags,
      track: updatedTrack,
      updatedAtMs: Date.now(),
    };
  }

  const oldDir = await getOrCreateSubfolderHandle(dirHandle, item.subfolder, false);
  const targetDir = await getOrCreateSubfolderHandle(dirHandle, targetSubfolder, true);
  const movedOrRenamed = targetSubfolder !== item.subfolder || targetStem !== item.stem;

  if (movedOrRenamed) {
    const oldAudioHandle = await oldDir.getFileHandle(item.audioFileName);
    const oldAudioFile = await oldAudioHandle.getFile();
    await writeFileToDirectory(targetDir, newAudioName, oldAudioFile);

    if (item.lrcFileName && newLrcName) {
      try {
        const oldLrcHandle = await oldDir.getFileHandle(item.lrcFileName);
        const lrcText = await (await oldLrcHandle.getFile()).text();
        await writeFileToDirectory(targetDir, newLrcName, lrcText);
      } catch {
        // ignore missing sibling LRC
      }
    }

    await writeFileToDirectory(targetDir, newJsonName, JSON.stringify(jsonMeta, null, 2));

    // Delete old paired files after new copies succeeded
    await oldDir.removeEntry(item.audioFileName).catch(() => {});
    if (item.lrcFileName) await oldDir.removeEntry(item.lrcFileName).catch(() => {});
    if (item.jsonFileName) await oldDir.removeEntry(item.jsonFileName).catch(() => {});

    runtimeFsFileHandles.delete(item.id);
    const nextAudioHandle = await targetDir.getFileHandle(newAudioName);
    runtimeFsFileHandles.set(updatedTrack.id, nextAudioHandle);
  } else {
    // Only updating playlistTags in companion .json
    await writeFileToDirectory(targetDir, newJsonName, JSON.stringify(jsonMeta, null, 2));
  }

  return {
    ...item,
    id: updatedTrack.id,
    stem: targetStem,
    subfolder: targetSubfolder,
    audioFileName: newAudioName,
    lrcFileName: newLrcName,
    hasJsonFile: true,
    jsonFileName: newJsonName,
    playlistTags: cleanTags,
    track: updatedTrack,
    updatedAtMs: Date.now(),
  };
}

export async function upgradeLocalTrackAudioFile(options: {
  mode: LocalFolderMode;
  dirHandle: FsDirectoryHandle | null;
  item: LocalFolderTrack;
  file: File;
}): Promise<LocalFolderTrack> {
  const { mode, dirHandle, item, file } = options;
  if (!file || file.size < 1024) {
    throw new Error('Selected audio file is empty or unreadable');
  }
  const probedDur = await probeAudioBlobDurationSec(file);
  const newAudioKind: 'full' | 'preview_30s' =
    probedDur && probedDur > 0 && probedDur <= 34 ? 'preview_30s' : 'full';
  const durationSec = probedDur && probedDur > 0 ? Math.round(probedDur) : item.track.duration;
  const newExt = mimeToAudioExtension(file.type, file.name);
  const newAudioName = `${item.stem}${newExt}`;

  const updatedTrack: Track = {
    ...item.track,
    duration: durationSec,
    durationFormatted: formatDurationMMSS(durationSec),
    localFileName: newAudioName,
    audioKind: newAudioKind,
  };

  const jsonMeta = buildLocalMetadataJson({
    track: updatedTrack,
    audioFileName: newAudioName,
    lrcFileName: item.lrcFileName,
    subfolder: item.subfolder,
    audioKind: newAudioKind,
    playlistTags: item.playlistTags,
    lyrics: item.lyrics,
  });

  if (mode === 'fallback' || !dirHandle) {
    const rec = await getFallbackRecord(item.id);
    if (!rec) throw new Error('Local track record not found');
    await putFallbackRecord({
      ...rec,
      audioFileName: newAudioName,
      audioMimeType: file.type || 'audio/mp4',
      audioBlob: file,
      sizeBytes: file.size,
      audioKind: newAudioKind,
      jsonFileName: `${item.stem}.json`,
      jsonMeta,
      track: updatedTrack,
      updatedAtMs: Date.now(),
    });
  } else {
    const targetDir = await getOrCreateSubfolderHandle(dirHandle, item.subfolder, true);
    await writeFileToDirectory(targetDir, newAudioName, file);
    if (newAudioName !== item.audioFileName) {
      await targetDir.removeEntry(item.audioFileName).catch(() => {});
    }
    await writeFileToDirectory(targetDir, `${item.stem}.json`, JSON.stringify(jsonMeta, null, 2));
    const handle = await targetDir.getFileHandle(newAudioName);
    runtimeFsFileHandles.set(item.id, handle);
  }

  return {
    ...item,
    audioFileName: newAudioName,
    audioMimeType: file.type || 'audio/mp4',
    sizeBytes: file.size,
    hasJsonFile: true,
    jsonFileName: `${item.stem}.json`,
    audioKind: newAudioKind,
    track: updatedTrack,
    updatedAtMs: Date.now(),
  };
}

export async function deleteLocalTrackFromStorage(options: {
  mode: LocalFolderMode;
  dirHandle: FsDirectoryHandle | null;
  item: LocalFolderTrack;
}): Promise<void> {
  const { mode, dirHandle, item } = options;
  runtimeFsFileHandles.delete(item.id);

  if (mode === 'fallback' || !dirHandle) {
    await deleteFallbackRecord(item.id);
    return;
  }

  const targetDir = await getOrCreateSubfolderHandle(dirHandle, item.subfolder, false);
  await targetDir.removeEntry(item.audioFileName);
  if (item.lrcFileName) {
    await targetDir.removeEntry(item.lrcFileName).catch(() => {});
  }
  if (item.jsonFileName) {
    await targetDir.removeEntry(item.jsonFileName).catch(() => {});
  }
}

export async function importPickedFilesToLocalStorage(options: {
  files: File[];
  mode: LocalFolderMode;
  dirHandle: FsDirectoryHandle | null;
  targetSubfolder?: string;
}): Promise<number> {
  const { files, mode, dirHandle } = options;
  if (!files || files.length === 0) return 0;

  const defaultSubfolder = normalizeSubfolderPath(options.targetSubfolder);
  const groups = new Map<
    string,
    { subfolder: string; audio?: File; lrc?: File; json?: File }
  >();

  for (const file of files) {
    const relRaw = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const relParts = relRaw.split('/').filter(Boolean);
    // Drop top-level picked directory name when using webkitdirectory
    const relSubfolder =
      relParts.length > 2
        ? normalizeSubfolderPath(relParts.slice(1, -1).join('/'))
        : defaultSubfolder;

    const { stem, ext } = stripFileExtension(file.name);
    if (!stem) continue;
    const normStem = ext === 'json' && stem.toLowerCase().endsWith('.lyrics')
      ? stem.slice(0, -7).toLowerCase()
      : stem.toLowerCase();
    const groupKey = `${relSubfolder}::${normStem}`;
    const entry = groups.get(groupKey) || { subfolder: relSubfolder };

    if (AUDIO_EXTENSIONS.has(ext) || file.type.startsWith('audio/')) {
      entry.audio = file;
    } else if (ext === 'lrc' || ext === 'txt') {
      entry.lrc = file;
    } else if (ext === 'json') {
      entry.json = file;
    }
    groups.set(groupKey, entry);
  }

  let imported = 0;
  for (const group of groups.values()) {
    if (!group.audio || group.audio.size < 1024) continue;
    const [lrcText, jsonRaw] = await Promise.all([
      group.lrc ? group.lrc.text().catch(() => undefined) : Promise.resolve(undefined),
      group.json ? group.json.text().catch(() => undefined) : Promise.resolve(undefined),
    ]);

    const hydrated = await hydrateScannedPair({
      subfolder: group.subfolder,
      stemKey: stripFileExtension(group.audio.name).stem.toLowerCase(),
      audioFile: group.audio,
      lrcText,
      lrcFileName: group.lrc?.name,
      jsonRaw,
      jsonFileName: group.json?.name,
      storageSource: mode === 'fs_access' && dirHandle ? 'fs_access' : 'fallback',
    });
    if (!hydrated) continue;

    if (mode === 'fs_access' && dirHandle) {
      const targetDir = await getOrCreateSubfolderHandle(dirHandle, group.subfolder, true);
      await writeFileToDirectory(targetDir, hydrated.audioFileName, group.audio);
      if (lrcText && hydrated.lrcFileName) {
        await writeFileToDirectory(targetDir, hydrated.lrcFileName, lrcText);
      }
      if (jsonRaw && hydrated.jsonFileName) {
        await writeFileToDirectory(targetDir, hydrated.jsonFileName, jsonRaw);
      }
      const handle = await targetDir.getFileHandle(hydrated.audioFileName);
      runtimeFsFileHandles.set(hydrated.id, handle);
    } else {
      let jsonMeta: LocalTrackMetadataJson | undefined;
      if (jsonRaw) {
        try {
          jsonMeta = JSON.parse(jsonRaw) as LocalTrackMetadataJson;
        } catch {
          jsonMeta = undefined;
        }
      }
      await putFallbackRecord({
        id: hydrated.id,
        stem: hydrated.stem,
        subfolder: hydrated.subfolder,
        audioFileName: hydrated.audioFileName,
        audioMimeType: hydrated.audioMimeType,
        audioBlob: group.audio,
        sizeBytes: group.audio.size,
        lrcFileName: hydrated.lrcFileName,
        lrcText,
        jsonFileName: hydrated.jsonFileName,
        jsonMeta,
        audioKind: hydrated.audioKind,
        playlistTags: hydrated.playlistTags,
        track: hydrated.track,
        updatedAtMs: Date.now(),
      });
    }
    imported += 1;
  }

  return imported;
}
