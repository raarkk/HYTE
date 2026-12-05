// Client-side TTL cache, URL slug helpers, and single-flight Promise request deduplication

export function toSlug(raw: string): string {
  return (raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

export function slugMatches(candidateName: string, targetSlugOrId: string): boolean {
  if (!candidateName || !targetSlugOrId) return false;
  const decoded = decodeURIComponent(targetSlugOrId).trim().toLowerCase();
  return (
    candidateName.trim().toLowerCase() === decoded ||
    toSlug(candidateName) === toSlug(decoded)
  );
}

export function buildEntitySlug(title: string, id?: string): string {
  const base = toSlug(title) || 'item';
  if (!id) return base;
  const cleanId = id.trim();
  if (/^(dz-album-|dz-pl-|dz-artist-|it-album-|am-album-|yt-)/i.test(cleanId)) {
    return `${base}--${cleanId}`;
  }
  return base;
}

export function extractEmbeddedIdFromSlug(slugOrId: string): { slug: string; embeddedId: string | null } {
  const decoded = decodeURIComponent(slugOrId || '').trim();
  const sepIdx = decoded.lastIndexOf('--');
  if (sepIdx > 0) {
    return {
      slug: decoded.slice(0, sepIdx),
      embeddedId: decoded.slice(sepIdx + 2) || null,
    };
  }
  return { slug: decoded, embeddedId: null };
}

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

export interface CacheLike<T> {
  get(key: string): T | null;
  set(key: string, value: T, ttlMs?: number): void;
}

class BoundedTtlCache<T> implements CacheLike<T> {
  private map = new Map<string, CacheEntry<T>>();
  constructor(private readonly maxEntries: number, private readonly defaultTtlMs: number) {}

  get(key: string): T | null {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (entry.expiresAtMs <= Date.now()) {
      this.map.delete(key);
      return null;
    }
    // Refresh LRU position
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) this.map.delete(oldestKey);
    }
    this.map.set(key, { value, expiresAtMs: Date.now() + ttlMs });
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }
}

const inFlightRequests = new Map<string, Promise<unknown>>();

export async function dedupedFetchJson<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  cache?: CacheLike<T>,
  ttlMs?: number
): Promise<T> {
  if (cache) {
    const hit = cache.get(cacheKey);
    if (hit !== null) return hit;
  }
  const active = inFlightRequests.get(cacheKey) as Promise<T> | undefined;
  if (active) return active;

  const p = (async () => {
    try {
      const result = await fetcher();
      if (cache && result !== null && result !== undefined) {
        cache.set(cacheKey, result, ttlMs);
      }
      return result;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, p);
  return p;
}

export const trackMetaCache = new BoundedTtlCache<unknown>(160, 15 * 60 * 1000);
export const albumDetailCache = new BoundedTtlCache<unknown>(60, 10 * 60 * 1000);
export const playlistDetailCache = new BoundedTtlCache<unknown>(60, 10 * 60 * 1000);
export const artistProfileCache = new BoundedTtlCache<unknown>(60, 10 * 60 * 1000);
export const searchQueryCache = new BoundedTtlCache<unknown>(50, 4 * 60 * 1000);
export const lyricsFetchCache = new BoundedTtlCache<unknown>(120, 15 * 60 * 1000);
