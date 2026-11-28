import { CachedTrackBundle, LyricLine, LyricsFormat, Track } from '../types/music';

const OFFLINE_CACHE_KEY = 'hyte_offline_cache_v2';
export const GUEST_OFFLINE_CACHE_LIMIT = 3;

export function loadOfflineCache(): Record<string, CachedTrackBundle> {
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CachedTrackBundle>;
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
  isGuest: boolean
): { ok: boolean; cache: Record<string, CachedTrackBundle>; reason?: string } {
  const alreadyCached = Boolean(currentCache[track.id]);
  const currentCount = Object.keys(currentCache).length;

  if (isGuest && !alreadyCached && currentCount >= GUEST_OFFLINE_CACHE_LIMIT) {
    return {
      ok: false,
      cache: currentCache,
      reason: `Guest accounts can cache up to ${GUEST_OFFLINE_CACHE_LIMIT} tracks offline. Sign in with Google for unlimited offline caching.`,
    };
  }

  const nextCache: Record<string, CachedTrackBundle> = {
    ...currentCache,
    [track.id]: {
      track,
      lyrics,
      format,
      providerNickname,
      cachedAt: new Date().toISOString(),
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
