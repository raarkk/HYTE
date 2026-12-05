// IndexedDB Offline Audio Blob Storage & Verified Track-Bound Downloader

const DB_NAME = 'raarkk_offline_audio_v1';
const DB_VERSION = 1;
const STORE_NAME = 'audio_blobs';
export const CURRENT_AUDIO_VERSION = 3;

export interface OfflineAudioTrackBinding {
  id: string;
  streamUrl?: string;
  youtubeVideoId?: string;
  title?: string;
}

interface StoredAudioRecord {
  trackId: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  updatedAt: number;
  audioVersion?: number;
  sourcePathKey?: string;
  youtubeVideoId?: string;
  expectedTitle?: string;
  isLocalFile?: boolean;
  fileName?: string;
  audioKind?: 'full' | 'preview_30s';
}

export function normalizeAudioSourceKey(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.hostname.toLowerCase()}${parsed.pathname}`;
  } catch {
    return rawUrl.split('?')[0].trim().toLowerCase();
  }
}

export function isValidAudioMime(mimeType?: string | null): boolean {
  const base = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (!base) return true;
  if (base.startsWith('text/') || base === 'application/json' || base === 'application/xml') {
    return false;
  }
  return base.startsWith('audio/') || base === 'application/octet-stream' || base === 'video/mp4';
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'trackId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline audio DB'));
  });
}

export async function saveOfflineAudioBlob(
  trackId: string,
  blob: Blob,
  binding?: {
    streamUrl?: string;
    youtubeVideoId?: string;
    expectedTitle?: string;
    isLocalFile?: boolean;
    fileName?: string;
    audioKind?: 'full' | 'preview_30s';
  }
): Promise<void> {
  if (!trackId) throw new Error('Missing track reference');
  if (!(blob instanceof Blob) || blob.size < 1024) {
    throw new Error('Downloaded audio file was empty or incomplete');
  }
  if (!isValidAudioMime(blob.type)) {
    throw new Error('Downloaded asset was not a valid audio stream');
  }

  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: StoredAudioRecord = {
      trackId,
      blob,
      mimeType: blob.type || 'audio/mp4',
      sizeBytes: blob.size,
      updatedAt: Date.now(),
      audioVersion: CURRENT_AUDIO_VERSION,
      sourcePathKey: binding?.isLocalFile ? 'local-user-file' : normalizeAudioSourceKey(binding?.streamUrl),
      youtubeVideoId: binding?.youtubeVideoId || undefined,
      expectedTitle: binding?.expectedTitle || undefined,
      isLocalFile: Boolean(binding?.isLocalFile),
      fileName: binding?.fileName,
      audioKind: binding?.audioKind,
    };
    store.put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to save offline audio'));
    };
  });
}

export async function getOfflineAudioBlob(
  trackId: string,
  expectedTrack?: OfflineAudioTrackBinding
): Promise<Blob | null> {
  try {
    const db = await openAudioDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(trackId);
      req.onsuccess = () => {
        const rec = req.result as StoredAudioRecord | undefined;
        if (!rec || !(rec.blob instanceof Blob) || rec.trackId !== trackId) {
          resolve(null);
          return;
        }
        const retireRecord = () => {
          try {
            store.delete(trackId);
          } catch {
            // ignore cleanup
          }
          resolve(null);
        };
        // Retire unverified legacy downloads (which could come from unverified substitutions)
        if ((rec.audioVersion || 1) < CURRENT_AUDIO_VERSION) {
          retireRecord();
          return;
        }
        if (rec.blob.size < 1024 || !isValidAudioMime(rec.mimeType || rec.blob.type)) {
          retireRecord();
          return;
        }
        if (!rec.isLocalFile && expectedTrack?.streamUrl && rec.sourcePathKey && rec.sourcePathKey !== 'local-user-file') {
          const expectedPathKey = normalizeAudioSourceKey(expectedTrack.streamUrl);
          if (expectedPathKey && rec.sourcePathKey !== expectedPathKey) {
            retireRecord();
            return;
          }
        }
        if (
          !rec.isLocalFile &&
          expectedTrack?.youtubeVideoId &&
          rec.youtubeVideoId &&
          rec.youtubeVideoId !== expectedTrack.youtubeVideoId
        ) {
          retireRecord();
          return;
        }
        resolve(rec.blob);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function deleteOfflineAudioBlob(trackId: string): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(trackId);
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
    // ignore cleanup failure
  }
}

export async function listOfflineAudioTrackIds(): Promise<Set<string>> {
  try {
    const db = await openAudioDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as StoredAudioRecord[]) : [];
        const verifiedIds = rows
          .filter(
            (r) =>
              (r.audioVersion || 1) >= CURRENT_AUDIO_VERSION &&
              r.blob instanceof Blob &&
              r.blob.size >= 1024 &&
              isValidAudioMime(r.mimeType || r.blob.type)
          )
          .map((r) => String(r.trackId));
        resolve(new Set(verifiedIds));
      };
      req.onerror = () => resolve(new Set());
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return new Set();
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface AudioDownloadProgressInfo {
  loadedBytes: number;
  totalBytes: number;
  progress: number;
}

export interface DownloadedAudioResult {
  blob: Blob;
  audioKind: 'full' | 'preview_30s';
  audioSource: string;
  probedDurationSec: number | null;
}

export async function probeAudioBlobDurationSec(blob: Blob): Promise<number | null> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  return new Promise((resolve) => {
    let settled = false;
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    const cleanup = (val: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      audio.removeAttribute('src');
      URL.revokeObjectURL(url);
      resolve(val);
    };
    const timer = setTimeout(() => cleanup(null), 3500);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
      cleanup(dur);
    };
    audio.onerror = () => cleanup(null);
    audio.src = url;
  });
}

export function inferPreviewAudioKind(options: {
  headerKind?: string | null;
  sourceHeader?: string | null;
  probedDurationSec?: number | null;
  expectedDurationSec?: number | null;
}): 'full' | 'preview_30s' {
  const hk = (options.headerKind || '').trim().toLowerCase();
  if (hk === 'preview_30s') return 'preview_30s';
  const src = (options.sourceHeader || '').trim().toLowerCase();
  if (src === 'deezer-id' || src === 'itunes-id' || src === 'apple-id') {
    return 'preview_30s';
  }
  const probed = options.probedDurationSec;
  const expected = options.expectedDurationSec;
  if (typeof probed === 'number' && probed > 0 && probed <= 35) {
    if (!expected || expected >= 55) {
      return 'preview_30s';
    }
  }
  return 'full';
}

export async function downloadAudioWithMetadata(
  url: string,
  onProgress: (info: AudioDownloadProgressInfo) => void,
  signal?: AbortSignal,
  expectedDurationSec?: number
): Promise<DownloadedAudioResult> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: string };
      if (errJson?.error) message = errJson.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }

  const contentType = res.headers.get('content-type') || 'audio/mp4';
  if (!isValidAudioMime(contentType)) {
    throw new Error('Server did not return a valid authorized audio stream');
  }
  const headerKind = res.headers.get('X-Raarkk-Audio-Kind');
  const sourceHeader = res.headers.get('X-Raarkk-Audio-Source') || 'direct-cdn';
  const totalHeader = Number(res.headers.get('content-length') || 0);
  const totalBytes = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : 0;

  let blob: Blob;
  if (!res.body) {
    const buf = await res.arrayBuffer();
    blob = new Blob([buf], { type: contentType });
    if (blob.size < 1024) {
      throw new Error('Downloaded audio file was empty or incomplete');
    }
    onProgress({ loadedBytes: blob.size, totalBytes: blob.size, progress: 99 });
  } else {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loadedBytes = 0;
    let lastEmitMs = 0;

    const emit = (force = false) => {
      const now = performance.now();
      if (!force && now - lastEmitMs < 80) return;
      lastEmitMs = now;
      const progress =
        totalBytes > 0
          ? Math.min(99, Math.max(1, Math.round((loadedBytes / totalBytes) * 100)))
          : Math.min(95, Math.max(2, Math.round(100 * (1 - Math.exp(-loadedBytes / 1_400_000)))));
      onProgress({ loadedBytes, totalBytes, progress });
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        loadedBytes += value.byteLength;
        emit(chunks.length === 1);
      }
    }

    blob = new Blob(chunks as BlobPart[], { type: contentType });
    if (blob.size < 1024) {
      throw new Error('Downloaded audio file was empty or incomplete');
    }
    onProgress({
      loadedBytes: blob.size,
      totalBytes: totalBytes > 0 ? totalBytes : blob.size,
      progress: 99,
    });
  }

  const probedDurationSec = await probeAudioBlobDurationSec(blob);
  const audioKind = inferPreviewAudioKind({
    headerKind,
    sourceHeader,
    probedDurationSec,
    expectedDurationSec,
  });

  return {
    blob,
    audioKind,
    audioSource: sourceHeader,
    probedDurationSec,
  };
}

export async function downloadAudioWithProgress(
  url: string,
  onProgress: (info: AudioDownloadProgressInfo) => void,
  signal?: AbortSignal
): Promise<Blob> {
  const result = await downloadAudioWithMetadata(url, onProgress, signal);
  return result.blob;
}
