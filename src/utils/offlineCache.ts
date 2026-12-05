import { CachedTrackBundle, LyricLine, LyricsFormat, Track } from '../types/music';
import {
  fromCompactWordLyricsDoc,
  toCompactWordLyricsDoc,
  trackHasWordTimings,
} from './lyricsEngine';

const OFFLINE_CACHE_KEY = 'raarkk_offline_cache_v1';
export const GUEST_OFFLINE_CACHE_LIMIT = 3;

export function loadOfflineCache(): Record<string, CachedTrackBundle> {
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_KEY) || localStorage.getItem('hyte_offline_cache_v2');
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CachedTrackBundle>;
    const hydrated: Record<string, CachedTrackBundle> = {};
    for (const [id, bundle] of Object.entries(parsed || {})) {
      if (!bundle || !bundle.track) continue;
      if (bundle.compactLyrics && (!Array.isArray(bundle.lyrics) || bundle.lyrics.length === 0)) {
        const restored = fromCompactWordLyricsDoc(bundle.compactLyrics);
        hydrated[id] = {
          ...bundle,
          lyrics: restored.lines,
          hasWordTimings: restored.hasWordTimings,
        };
      } else {
        hydrated[id] = {
          ...bundle,
          hasWordTimings: bundle.hasWordTimings ?? trackHasWordTimings(bundle.lyrics || []),
        };
      }
    }
    return hydrated;
  } catch {
    return {};
  }
}

export function saveOfflineCache(cache: Record<string, CachedTrackBundle>): void {
  try {
    localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota error
  }
}

export function cacheTrackWithLyrics(
  currentCache: Record<string, CachedTrackBundle>,
  track: Track,
  lyrics: LyricLine[],
  format: LyricsFormat,
  providerNickname: string,
  isGuest: boolean,
  audioMeta?: {
    hasOfflineAudio?: boolean;
    audioSizeBytes?: number;
    audioMimeType?: string;
    isLocalUserFile?: boolean;
    audioKind?: 'full' | 'preview_30s';
  }
): { ok: boolean; cache: Record<string, CachedTrackBundle>; reason?: string } {
  const alreadyCached = Boolean(currentCache[track.id]);
  const currentCount = Object.keys(currentCache).length;

  if (isGuest && !alreadyCached && currentCount >= GUEST_OFFLINE_CACHE_LIMIT) {
    return {
      ok: false,
      cache: currentCache,
      reason: `Guest accounts can cache up to ${GUEST_OFFLINE_CACHE_LIMIT} tracks offline. Sign in with Raarkk Cloud for unlimited caching.`,
    };
  }

  const existing = currentCache[track.id];
  const resolvedLyrics = lyrics.length > 0 ? lyrics : existing?.lyrics || [];
  const compactLyrics =
    resolvedLyrics.length > 0
      ? toCompactWordLyricsDoc(resolvedLyrics, {
          trackId: track.id,
          youtubeVideoId: track.youtubeVideoId,
        })
      : existing?.compactLyrics;
  const hasWordTimings = compactLyrics ? compactLyrics.hasWordTimings : existing?.hasWordTimings;

  const resolvedAudioKind = audioMeta?.audioKind ?? existing?.audioKind ?? track.audioKind;
  const nextTrack: Track = resolvedAudioKind ? { ...track, audioKind: resolvedAudioKind } : track;

  const nextCache: Record<string, CachedTrackBundle> = {
    ...currentCache,
    [track.id]: {
      track: nextTrack,
      lyrics: resolvedLyrics,
      ...(compactLyrics ? { compactLyrics } : {}),
      hasWordTimings: Boolean(hasWordTimings),
      format,
      providerNickname,
      cachedAt: new Date().toISOString(),
      hasOfflineAudio: audioMeta?.hasOfflineAudio ?? existing?.hasOfflineAudio,
      audioSizeBytes: audioMeta?.audioSizeBytes ?? existing?.audioSizeBytes,
      audioMimeType: audioMeta?.audioMimeType ?? existing?.audioMimeType,
      isLocalUserFile: audioMeta?.isLocalUserFile ?? existing?.isLocalUserFile,
      audioKind: resolvedAudioKind,
    },
  };
  saveOfflineCache(nextCache);
  return { ok: true, cache: nextCache };
}

export function removeTrackFromCache(
  currentCache: Record<string, CachedTrackBundle>,
  trackId: string
): Record<string, CachedTrackBundle> {
  const copy = { ...currentCache };
  delete copy[trackId];
  saveOfflineCache(copy);
  return copy;
}
