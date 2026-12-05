import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { romanizeHangulText, romanizeKanaText } from './src/utils/romanizer.ts';
import kuromoji from 'kuromoji';
import { pinyin } from 'pinyin-pro';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface LiveTrackDto {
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
  duration: number;
  durationFormatted: string;
  artworkUrl: string;
  artworkAlt: string;
  bpm: number | null;
  chartRank?: number;
  dominantColor: string;
  secondaryColor: string;
  releaseYear?: string;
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
}

interface DeezerTrackRaw {
  id: number;
  title: string;
  duration: number;
  bpm?: number;
  preview?: string;
  position?: number;
  artist?: {
    id: number;
    name: string;
    picture_medium?: string;
    picture_big?: string;
    picture_xl?: string;
  };
  album?: {
    id: number;
    title: string;
    cover_medium?: string;
    cover_big?: string;
    cover_xl?: string;
  };
}

interface DeezerAlbumRaw {
  id: number;
  title: string;
  cover_medium?: string;
  cover_big?: string;
  cover_xl?: string;
  release_date?: string;
  record_type?: string;
  nb_tracks?: number;
  artist?: {
    id: number;
    name: string;
  };
}

interface ITunesResultRaw {
  trackId?: number;
  collectionId?: number;
  artistId?: number;
  trackName?: string;
  collectionName?: string;
  artistName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  trackTimeMillis?: number;
  releaseDate?: string;
  primaryGenreName?: string;
}

interface AppleRssEntry {
  id?: string;
  name?: string;
  artistName?: string;
  artistId?: string;
  artworkUrl100?: string;
  releaseDate?: string;
  genres?: Array<{ name?: string }>;
}

const COUNTRY_STOREFRONT_MAP: Record<string, string> = {
  PH: 'ph',
  US: 'us',
  JP: 'jp',
  KR: 'kr',
  GB: 'gb',
  AU: 'au',
  DE: 'de',
  BR: 'br',
  GLOBAL: 'us',
};

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function parseIsoDuration(iso: string): number {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  return h * 3600 + m * 60 + s;
}

function pickSeededColor(seed: string): { dominant: string; secondary: string } {
  const palette = [
    ['#e2e8f0', '#94a3b8'],
    ['#cbd5e1', '#64748b'],
    ['#93c5fd', '#cbd5e1'],
    ['#fda4af', '#e2e8f0'],
    ['#a5b4fc', '#cbd5e1'],
    ['#fde68a', '#cbd5e1'],
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const [dominant, secondary] = palette[Math.abs(hash) % palette.length];
  return { dominant, secondary };
}

function mapDeezerTrack(raw: DeezerTrackRaw, bpmOverride?: number | null): LiveTrackDto {
  const colors = pickSeededColor(`${raw.id}-${raw.title}`);
  const artwork =
    raw.album?.cover_xl ||
    raw.album?.cover_big ||
    raw.album?.cover_medium ||
    raw.artist?.picture_xl ||
    '';
  const duration = Number(raw.duration || 0);
  const bpmVal =
    typeof bpmOverride === 'number' && bpmOverride > 0
      ? Math.round(bpmOverride)
      : typeof raw.bpm === 'number' && raw.bpm > 0
      ? Math.round(raw.bpm)
      : null;

  return {
    id: `dz-${raw.id}`,
    source: 'deezer',
    streamUrl: raw.preview || undefined,
    title: raw.title,
    artist: raw.artist?.name || 'Unknown Artist',
    artistId: raw.artist?.id ? `dz-artist-${raw.artist.id}` : 'unknown-artist',
    album: raw.album?.title || 'Single',
    albumId: raw.album?.id ? `dz-album-${raw.album.id}` : undefined,
    duration,
    durationFormatted: formatDuration(duration),
    artworkUrl: artwork,
    artworkAlt: `${raw.title} by ${raw.artist?.name || 'Artist'}`,
    bpm: bpmVal,
    chartRank: raw.position,
    dominantColor: colors.dominant,
    secondaryColor: colors.secondary,
  };
}

function mapITunesTrack(raw: ITunesResultRaw): LiveTrackDto | null {
  if (!raw.trackId || !raw.trackName) return null;
  const duration = Math.round((raw.trackTimeMillis || 180000) / 1000);
  const artwork = (raw.artworkUrl100 || '').replace('100x100bb', '600x600bb');
  const colors = pickSeededColor(`${raw.trackId}-${raw.trackName}`);
  return {
    id: `it-${raw.trackId}`,
    source: 'itunes',
    streamUrl: raw.previewUrl || undefined,
    title: raw.trackName,
    artist: raw.artistName || 'Unknown Artist',
    artistId: raw.artistId ? `it-artist-${raw.artistId}` : 'unknown-artist',
    album: raw.collectionName || 'Single',
    albumId: raw.collectionId ? `it-album-${raw.collectionId}` : undefined,
    genre: raw.primaryGenreName,
    duration,
    durationFormatted: formatDuration(duration),
    artworkUrl: artwork,
    artworkAlt: `${raw.trackName} by ${raw.artistName || 'Artist'}`,
    bpm: null,
    releaseYear: raw.releaseDate ? raw.releaseDate.slice(0, 4) : undefined,
    dominantColor: colors.dominant,
    secondaryColor: colors.secondary,
  };
}

function parseLengthText(lenStr?: string): number {
  if (!lenStr) return 0;
  const parts = lenStr
    .trim()
    .split(':')
    .map((p) => Number(p.replace(/[^0-9]/g, '')));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return 0;
}

function formatCompactCount(n?: number | null): string {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '';
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(n));
}

function parseCompactViewCount(raw?: string | null): number {
  if (!raw || typeof raw !== 'string') return 0;
  const cleaned = raw.trim().toLowerCase().replace(/,/g, '');
  const abbr = cleaned.match(/([\d.]+)\s*([kmb])\b/i);
  if (abbr) {
    const val = Number(abbr[1]);
    if (!Number.isFinite(val)) return 0;
    const unit = abbr[2].toLowerCase();
    const mult = unit === 'b' ? 1_000_000_000 : unit === 'm' ? 1_000_000 : 1_000;
    return Math.round(val * mult);
  }
  const digits = cleaned.match(/(\d+)/);
  return digits ? Number(digits[1]) || 0 : 0;
}

interface YouTubeResolvedVideo {
  videoId: string;
  title: string;
  artist: string;
  duration: number;
  artworkUrl: string;
  viewCount?: number;
  viewCountFormatted?: string;
}

const ytResolveCache = new Map<string, YouTubeResolvedVideo>();

function setYtResolveCache(key: string, val: YouTubeResolvedVideo) {
  if (ytResolveCache.size >= 600) {
    const firstKey = ytResolveCache.keys().next().value;
    if (firstKey) ytResolveCache.delete(firstKey);
  }
  ytResolveCache.set(key, val);
}

// Single-flight Promise deduplication & bounded server TTL cache (respects YouTube API quotas)
interface ServerCacheEntry<T> {
  value: T;
  expiresAtMs: number;
}
const serverEntityCache = new Map<string, ServerCacheEntry<unknown>>();
const serverInFlightTasks = new Map<string, Promise<unknown>>();

function getServerCache<T>(key: string): T | null {
  const hit = serverEntityCache.get(key);
  if (!hit) return null;
  if (hit.expiresAtMs <= Date.now()) {
    serverEntityCache.delete(key);
    return null;
  }
  return hit.value as T;
}

function setServerCache<T>(key: string, value: T, ttlMs: number, maxEntries = 500): void {
  if (serverEntityCache.size >= maxEntries) {
    const oldest = serverEntityCache.keys().next().value;
    if (oldest) serverEntityCache.delete(oldest);
  }
  serverEntityCache.set(key, { value, expiresAtMs: Date.now() + ttlMs });
}

async function coalesceServerTask<T>(
  key: string,
  fn: () => Promise<T>,
  cacheTtlMs = 0
): Promise<T> {
  if (cacheTtlMs > 0) {
    const cached = getServerCache<T>(key);
    if (cached !== null) return cached;
  }
  const active = serverInFlightTasks.get(key) as Promise<T> | undefined;
  if (active) return active;

  const p = (async () => {
    try {
      const result = await fn();
      if (cacheTtlMs > 0 && result !== null && result !== undefined) {
        setServerCache(key, result, cacheTtlMs);
      }
      return result;
    } finally {
      serverInFlightTasks.delete(key);
    }
  })();

  serverInFlightTasks.set(key, p);
  return p;
}

function toServerSlug(raw: string): string {
  return (raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

const DISALLOWED_YT_VARIANT_TOKENS = [
  'cover',
  'remix',
  'sped up',
  'speed up',
  'slowed',
  'reverb',
  'nightcore',
  'karaoke',
  '8d audio',
  'bass boosted',
  'chipmunk',
  'pitch shifted',
  'instrumental version',
];

function isDisallowedYouTubeVariant(candidateTitle: string, targetQuery = ''): boolean {
  const cLower = candidateTitle.toLowerCase();
  const qLower = targetQuery.toLowerCase();
  for (const token of DISALLOWED_YT_VARIANT_TOKENS) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    if (re.test(cLower) && !re.test(qLower)) {
      return true;
    }
  }
  return false;
}

async function fetchJsonSafe<T>(url: string, headers?: Record<string, string>, timeoutMs = 5500): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchTextSafe(url: string, headers?: Record<string, string>, timeoutMs = 5000): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function searchYouTubeWeb(rawQuery: string, maxResults = 8): Promise<YouTubeResolvedVideo[]> {
  try {
    const html = await fetchTextSafe(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(rawQuery)}`,
      {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      6000
    );
    if (!html) return [];
    const match = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
    if (!match) return [];

    const data = JSON.parse(match[1]) as {
      contents?: {
        twoColumnSearchResultsRenderer?: {
          primaryContents?: {
            sectionListRenderer?: {
              contents?: Array<{
                itemSectionRenderer?: {
                  contents?: Array<{
                    videoRenderer?: {
                      videoId?: string;
                      title?: { runs?: Array<{ text?: string }> };
                      ownerText?: { runs?: Array<{ text?: string }> };
                      longBylineText?: { runs?: Array<{ text?: string }> };
                      lengthText?: { simpleText?: string };
                      viewCountText?: { simpleText?: string; runs?: Array<{ text?: string }> };
                      shortViewCountText?: {
                        simpleText?: string;
                        accessibility?: { accessibilityData?: { label?: string } };
                      };
                      thumbnail?: { thumbnails?: Array<{ url?: string }> };
                    };
                  }>;
                };
              }>;
            };
          };
        };
      };
    };

    const sections =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
    const videos: YouTubeResolvedVideo[] = [];

    for (const sec of sections) {
      for (const item of sec?.itemSectionRenderer?.contents || []) {
        const vr = item.videoRenderer;
        if (!vr?.videoId) continue;
        const duration = parseLengthText(vr.lengthText?.simpleText);
        if (duration === 0 || duration < 55 || duration > 1200) continue;
        const title = (vr.title?.runs || []).map((r) => r.text || '').join('').trim();
        if (!title) continue;
        const rawArtist =
          vr.ownerText?.runs?.[0]?.text ||
          vr.longBylineText?.runs?.[0]?.text ||
          'YouTube Music';
        const artist = rawArtist.replace(/ - Topic$/i, '').trim();
        const thumbs = vr.thumbnail?.thumbnails || [];
        const artworkUrl =
          thumbs[thumbs.length - 1]?.url ||
          `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`;

        const viewRaw =
          vr.viewCountText?.simpleText ||
          (vr.viewCountText?.runs || []).map((r) => r.text || '').join('') ||
          vr.shortViewCountText?.accessibility?.accessibilityData?.label ||
          vr.shortViewCountText?.simpleText ||
          '';
        const viewCount = parseCompactViewCount(viewRaw);
        const viewCountFormatted = viewCount > 0 ? formatCompactCount(viewCount) : undefined;

        videos.push({
          videoId: vr.videoId,
          title,
          artist,
          duration,
          artworkUrl,
          viewCount: viewCount > 0 ? viewCount : undefined,
          viewCountFormatted,
        });
        if (videos.length >= maxResults) return videos;
      }
    }
    return videos;
  } catch {
    return [];
  }
}

async function searchYouTubeUnified(rawQuery: string, maxResults = 8): Promise<YouTubeResolvedVideo[]> {
  const apiKey = process.env.YOUTUBE_DATA_API_KEY;
  const hasYouTubeKey = Boolean(apiKey && apiKey !== 'MY_YOUTUBE_DATA_API_KEY');

  if (hasYouTubeKey && apiKey) {
    const searchParams = new URLSearchParams({
      part: 'snippet',
      q: rawQuery,
      type: 'video',
      videoCategoryId: '10',
      maxResults: String(maxResults),
      key: apiKey,
    });
    const ytData = await fetchJsonSafe<{
      items?: Array<{
        id?: { videoId?: string };
        snippet?: {
          title?: string;
          channelTitle?: string;
          thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
        };
      }>;
    }>(`https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`);

    const items = ytData?.items || [];
    const videoIds = items.map((i) => i.id?.videoId).filter((v): v is string => Boolean(v));
    if (videoIds.length > 0) {
      const durations = new Map<string, number>();
      const viewCounts = new Map<string, number>();
      const vidParams = new URLSearchParams({
        part: 'contentDetails,statistics',
        id: videoIds.join(','),
        key: apiKey,
      });
      const vidData = await fetchJsonSafe<{
        items?: Array<{
          id?: string;
          contentDetails?: { duration?: string };
          statistics?: { viewCount?: string };
        }>;
      }>(`https://www.googleapis.com/youtube/v3/videos?${vidParams.toString()}`);
      for (const v of vidData?.items || []) {
        if (v.id && v.contentDetails?.duration) {
          durations.set(v.id, parseIsoDuration(v.contentDetails.duration));
        }
        if (v.id && v.statistics?.viewCount) {
          const vc = Number(v.statistics.viewCount);
          if (Number.isFinite(vc) && vc > 0) viewCounts.set(v.id, vc);
        }
      }

      const apiVideos = items
        .filter((i) => i.id?.videoId && i.snippet?.title)
        .map((i) => {
          const videoId = i.id!.videoId!;
          const duration = durations.get(videoId) || 0;
          const viewCount = viewCounts.get(videoId) || 0;
          const title = i.snippet!.title!
            .replace(/&amp;/g, '&')
            .replace(/&#39;/g, "'")
            .replace(/&quot;/g, '"');
          const artist = (i.snippet!.channelTitle || 'YouTube Music')
            .replace(/ - Topic$/i, '')
            .trim();
          return {
            videoId,
            title,
            artist,
            duration,
            artworkUrl:
              i.snippet!.thumbnails?.high?.url ||
              i.snippet!.thumbnails?.medium?.url ||
              `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            viewCount: viewCount > 0 ? viewCount : undefined,
            viewCountFormatted: viewCount > 0 ? formatCompactCount(viewCount) : undefined,
          };
        })
        .filter((v) => v.duration >= 55 && v.duration <= 1200);

      if (apiVideos.length > 0) return apiVideos;
    }
  }

  return searchYouTubeWeb(rawQuery, maxResults);
}

function mapYouTubeVideoToDto(v: YouTubeResolvedVideo): LiveTrackDto {
  const colors = pickSeededColor(v.videoId + v.title);
  return {
    id: `yt-${v.videoId}`,
    source: 'youtube',
    youtubeVideoId: v.videoId,
    title: v.title,
    artist: v.artist,
    artistId: `yt-artist-${encodeURIComponent(v.artist.toLowerCase())}`,
    album: 'YouTube Music',
    duration: v.duration,
    durationFormatted: formatDuration(v.duration),
    artworkUrl: v.artworkUrl,
    artworkAlt: v.title,
    bpm: null,
    dominantColor: colors.dominant,
    secondaryColor: colors.secondary,
    ...(v.viewCount ? { viewCount: v.viewCount, viewCountFormatted: v.viewCountFormatted } : {}),
  };
}

function scoreYouTubeCandidate(
  c: YouTubeResolvedVideo,
  targetTitle = '',
  targetArtist = '',
  durationHint = 0
): number {
  let score = 0;
  const lower = c.title.toLowerCase();
  const artistLower = c.artist.toLowerCase();
  const qCombined = `${targetTitle} ${targetArtist}`.toLowerCase();
  if (c.duration >= 60 && c.duration <= 660) score += 100;
  if (lower.includes('official audio') || lower.includes('audio')) score += 35;
  if (c.artist && (artistLower.includes('topic') || lower.includes('lyrics'))) score += 24;
  if (targetArtist && artistLower.includes(targetArtist.toLowerCase().split(' ')[0])) score += 18;
  // Official Music Videos frequently block 3rd-party iframe embedding (Error 101/150); rank audio/topic higher
  if (
    lower.includes('official music video') ||
    lower.includes('music video') ||
    /\bmv\b/.test(lower)
  ) {
    score -= 22;
  }
  if (isDisallowedYouTubeVariant(lower, qCombined)) {
    score -= 180;
  }
  if (durationHint > 45 && c.duration > 0) {
    score -= Math.min(45, Math.abs(c.duration - durationHint) / 3);
  }
  return score;
}

async function resolveFullYouTubeMatch(
  title: string,
  artist: string,
  durationHint = 0,
  excludeVideoIds: string[] = []
): Promise<YouTubeResolvedVideo | null> {
  const cleanTitle = title
    .replace(/\(official.*?\)|\[official.*?\]|\(feat\..*?\)|\(with.*?\)/gi, '')
    .trim();
  const excludeSet = new Set(excludeVideoIds.filter(Boolean));
  const cacheKey = `${cleanTitle.toLowerCase()}::${artist.toLowerCase()}`;
  const cached = ytResolveCache.get(cacheKey);
  if (cached && !excludeSet.has(cached.videoId)) return cached;

  const taskKey = `yt-resolve:${cacheKey}:${Array.from(excludeSet).sort().join(',')}`;
  return coalesceServerTask(taskKey, async () => {
    const query =
      excludeSet.size > 0
        ? `${cleanTitle || title} ${artist} audio topic`.trim()
        : `${cleanTitle || title} ${artist} official audio`.trim();
    const candidates = await searchYouTubeUnified(query, 8);
    const nonExcluded = candidates.filter((c) => !excludeSet.has(c.videoId));
    // Strictly avoid covers, remixes, nightcore, sped up, slowed unless explicitly requested
    const strictNonVariant = nonExcluded.filter((c) => !isDisallowedYouTubeVariant(c.title, `${title} ${artist}`));
    const pool = strictNonVariant.length > 0 ? strictNonVariant : nonExcluded;
    if (pool.length === 0) return null;

    const scored = pool
      .map((c) => ({
        candidate: c,
        score: scoreYouTubeCandidate(c, title, artist, durationHint),
      }))
      .sort((a, b) => b.score - a.score);

    const best = scored[0]?.candidate || null;
    if (best && excludeSet.size === 0) setYtResolveCache(cacheKey, best);
    return best;
  });
}

async function enrichDeezerTrackBpms(tracks: DeezerTrackRaw[], limit = 8): Promise<Map<number, number>> {
  const bpmMap = new Map<number, number>();
  const slice = tracks.slice(0, limit);
  const details = await Promise.allSettled(
    slice.map((t) => fetchJsonSafe<{ id: number; bpm?: number }>(`https://api.deezer.com/track/${t.id}`))
  );
  for (const d of details) {
    if (d.status === 'fulfilled' && d.value && typeof d.value.bpm === 'number' && d.value.bpm > 0) {
      bpmMap.set(d.value.id, Math.round(d.value.bpm));
    }
  }
  return bpmMap;
}

function computeWordWeights(tokens: string[]): number[] {
  return tokens.map((w) => {
    const alpha = w.replace(/[^a-zA-Z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]/g, '');
    const syllables = Math.max(1, (alpha.match(/[aeiouy]+/gi) || []).length);
    const charLen = Math.max(1, alpha.length);
    const punctPause = /[,;:]$/.test(w) ? 1.4 : /[.!?…]$/.test(w) ? 2.2 : 0;
    return Math.max(1.5, syllables * 1.35 + charLen * 0.42 + punctPause);
  });
}

function buildProportionalWords(
  tokens: string[],
  startSec: number,
  maxLineSpan: number
): Array<{ text: string; start: number; end: number }> {
  if (tokens.length === 0) return [];
  const weights = computeWordWeights(tokens);
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
  const naturalPhraseSec = Math.max(1.0, Math.min(6.8, totalWeight * 0.145 + 0.32));
  const vocalSpan = Math.max(0.65, Math.min(maxLineSpan * 0.94, naturalPhraseSec));

  let cursor = startSec;
  return tokens.map((wordText, idx) => {
    const sliceDur = (weights[idx] / totalWeight) * vocalSpan;
    const wStart = Number(cursor.toFixed(3));
    cursor += sliceDur;
    const wEnd = Number(cursor.toFixed(3));
    return { text: wordText, start: wStart, end: wEnd };
  });
}

function parseTagSecondsServer(rawInner: string): number | null {
  const m = /^(?:(\d{1,2}):(\d{2}):(\d{2})\.(\d{1,3})|(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?)$/.exec(
    rawInner.trim()
  );
  if (!m) return null;
  if (m[1] !== undefined) {
    const hrs = Number(m[1]);
    const min = Number(m[2]);
    const sec = Number(m[3]);
    const frac = m[4] ? Number(m[4]) / Math.pow(10, m[4].length) : 0;
    return Number((hrs * 3600 + min * 60 + sec + frac).toFixed(3));
  }
  const min = Number(m[5]);
  const sec = Number(m[6]);
  const fracRaw = m[7] || '0';
  const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
  return Number((min * 60 + sec + frac).toFixed(3));
}

const SERVER_METADATA_TAG_RE = /^(ti|ar|al|au|by|length|offset|re|ve|tool|#):/i;
const SERVER_ANY_TAG_RE = /\[([^\]]+)\]|<([^>]+)>|\{([^}]+)\}/g;

interface ServerLyricLine {
  id: string;
  time: number;
  stopTime?: number;
  isPause?: boolean;
  text: string;
  translation?: string;
  words?: Array<{ text: string; start: number; end: number }>;
}

function parseLrcLyrics(
  syncedLrc: string | null | undefined,
  plainLyrics: string | null | undefined,
  durationSec: number
): { status: 'synced' | 'plain'; hasWordTags: boolean; lines: ServerLyricLine[] } {
  if (syncedLrc && syncedLrc.trim()) {
    const rawLines = syncedLrc.split(/\r?\n/);
    let foundWordTags = false;
    const parsed: Array<{
      time: number;
      stopTime?: number;
      isPause?: boolean;
      text: string;
      translation?: string;
      explicitWords?: Array<{ text: string; start: number; end: number }>;
    }> = [];

    for (const raw of rawLines) {
      const trimmedLine = raw.trim();
      if (!trimmedLine) continue;
      if (/^\[[a-zA-Z#]{1,12}:.*\]$/.test(trimmedLine) && parseTagSecondsServer(trimmedLine.slice(1, -1)) === null) {
        continue;
      }

      const leadingTimestamps: number[] = [];
      let cursor = 0;
      let firstInlineTime: number | null = null;
      while (cursor < trimmedLine.length) {
        const rest = trimmedLine.slice(cursor);
        const ws = /^\s+/.exec(rest);
        if (ws) {
          cursor += ws[0].length;
          continue;
        }
        const leadTag = /^(?:\[([^\]]+)\]|<([^>]+)>|\{([^}]+)\})/.exec(rest);
        if (!leadTag) break;
        const inner = leadTag[1] ?? leadTag[2] ?? leadTag[3] ?? '';
        const sec = parseTagSecondsServer(inner);
        if (sec === null) break;
        if (leadTag[1] !== undefined) {
          leadingTimestamps.push(sec);
          cursor += leadTag[0].length;
        } else {
          if (leadingTimestamps.length === 0) firstInlineTime = sec;
          break;
        }
      }

      const body = trimmedLine.slice(cursor).trim();
      const startTimestamps =
        leadingTimestamps.length > 0
          ? leadingTimestamps
          : firstInlineTime !== null
          ? [firstInlineTime]
          : [];
      if (startTimestamps.length === 0) continue;

      if (!body) {
        for (const ts of startTimestamps) {
          parsed.push({ time: ts, stopTime: ts, isPause: true, text: '···' });
        }
        continue;
      }

      const translationParts: string[] = [];
      const inlineWords: Array<{ text: string; start: number; end: number }> = [];
      let stopTime: number | undefined;
      let activeWordStart: number | null = null;
      let textBuffer = '';
      let lastEnd = 0;

      SERVER_ANY_TAG_RE.lastIndex = 0;
      let tagMatch: RegExpExecArray | null;
      while ((tagMatch = SERVER_ANY_TAG_RE.exec(body)) !== null) {
        const chunkBefore = body.slice(lastEnd, tagMatch.index);
        if (activeWordStart !== null && chunkBefore.trim()) {
          for (const w of chunkBefore.trim().split(/\s+/).filter(Boolean)) {
            inlineWords.push({
              text: w,
              start: activeWordStart,
              end: Number((activeWordStart + 0.42).toFixed(3)),
            });
          }
        }
        textBuffer += chunkBefore;

        const inner = (tagMatch[1] ?? tagMatch[2] ?? tagMatch[3] ?? '').trim();
        const ts = parseTagSecondsServer(inner);
        if (ts !== null) {
          if (inlineWords.length > 0) {
            for (let wi = inlineWords.length - 1; wi >= 0; wi--) {
              if (inlineWords[wi].end <= inlineWords[wi].start + 0.425 && inlineWords[wi].start <= ts) {
                inlineWords[wi].end = Number(Math.max(inlineWords[wi].start + 0.06, ts).toFixed(3));
              } else {
                break;
              }
            }
          }
          activeWordStart = ts;
          stopTime = ts;
        } else if (inner && !SERVER_METADATA_TAG_RE.test(inner)) {
          translationParts.push(inner);
        }
        lastEnd = SERVER_ANY_TAG_RE.lastIndex;
      }

      const tailChunk = body.slice(lastEnd);
      if (activeWordStart !== null && tailChunk.trim()) {
        for (const w of tailChunk.trim().split(/\s+/).filter(Boolean)) {
          inlineWords.push({
            text: w,
            start: activeWordStart,
            end: Number((activeWordStart + 0.45).toFixed(3)),
          });
        }
        stopTime = undefined;
      }
      textBuffer += tailChunk;

      const cleanText = textBuffer.replace(/\s+/g, ' ').trim();
      const translation = translationParts.length > 0 ? translationParts.join(' · ') : undefined;
      if (inlineWords.length > 0 && startTimestamps.length === 1) {
        foundWordTags = true;
      }
      if (!cleanText || /^[♪♫~·•—–.\s]+$/.test(cleanText)) {
        for (const ts of startTimestamps) {
          parsed.push({ time: ts, stopTime: stopTime ?? ts, isPause: true, text: '···', translation });
        }
        continue;
      }

      for (const ts of startTimestamps) {
        parsed.push({
          time: ts,
          stopTime: startTimestamps.length === 1 ? stopTime : undefined,
          text: cleanText,
          translation,
          explicitWords:
            inlineWords.length > 0 && startTimestamps.length === 1
              ? inlineWords.map((w) => ({ ...w }))
              : undefined,
        });
      }
    }

    parsed.sort((a, b) => a.time - b.time);

    const lines: ServerLyricLine[] = parsed.map((item, idx) => {
      const nextTime =
        idx + 1 < parsed.length
          ? parsed[idx + 1].time
          : Math.max(item.time + 4.0, durationSec || item.time + 5.0);
      const effectiveEnd =
        item.stopTime !== undefined && item.stopTime >= item.time
          ? Math.min(nextTime, item.stopTime)
          : nextTime;
      const span = Math.max(0.45, Math.min(10, effectiveEnd - item.time));

      if (item.isPause) {
        return {
          id: `lrc-${idx}-${Math.round(item.time * 100)}`,
          time: Number(item.time.toFixed(2)),
          stopTime: Number((item.stopTime ?? item.time).toFixed(2)),
          isPause: true,
          text: item.text,
          translation: item.translation,
        };
      }

      let words = item.explicitWords;
      if (words && words.length > 0) {
        const finalCap =
          item.stopTime !== undefined && item.stopTime > item.time
            ? item.stopTime
            : item.time + span;
        words = words.map((w, wIdx) => ({
          ...w,
          end:
            wIdx + 1 < words!.length
              ? Math.max(w.start + 0.06, Math.min(finalCap, words![wIdx + 1].start))
              : Number(
                  (item.stopTime !== undefined && item.stopTime >= w.start
                    ? item.stopTime
                    : Math.min(finalCap, Math.max(w.start + 0.32, w.start + 0.65))
                  ).toFixed(3)
                ),
        }));
      }

      const computedStop =
        item.stopTime !== undefined
          ? item.stopTime
          : words && words.length > 0
          ? words[words.length - 1].end
          : Number((item.time + span).toFixed(2));

      return {
        id: `lrc-${idx}-${Math.round(item.time * 100)}`,
        time: Number(item.time.toFixed(2)),
        stopTime: Number(computedStop.toFixed(3)),
        text: item.text,
        translation: item.translation,
        ...(words && words.length > 0 ? { words } : {}),
      };
    });

    if (lines.length > 0) {
      return { status: 'synced', hasWordTags: foundWordTags, lines };
    }
  }

  if (plainLyrics && plainLyrics.trim()) {
    const textLines = plainLyrics
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const totalDur = Math.max(textLines.length * 3, durationSec || textLines.length * 4);
    const step = totalDur / Math.max(1, textLines.length);
    return {
      status: 'plain',
      hasWordTags: false,
      lines: textLines.map((rawLine, idx) => {
        const start = Number((idx * step).toFixed(2));
        const parts: string[] = [];
        const cleanPlain = rawLine
          .replace(SERVER_ANY_TAG_RE, (_m, a, b, c) => {
            const inner = (a ?? b ?? c ?? '').trim();
            if (inner && !SERVER_METADATA_TAG_RE.test(inner)) parts.push(inner);
            return '';
          })
          .replace(/\s+/g, ' ')
          .trim();
        const text = cleanPlain || rawLine;
        return {
          id: `plain-${idx}`,
          time: start,
          stopTime: Number((start + step * 0.92).toFixed(2)),
          text,
          translation: parts.length > 0 ? parts.join(' · ') : undefined,
        };
      }),
    };
  }

  return { status: 'plain', hasWordTags: false, lines: [] };
}

// Live Lyrica / NetEase Timed Lyric Provider
async function fetchLyricaNetEase(title: string, artist: string): Promise<{ syncedLyrics?: string; duration?: number } | null> {
  try {
    const q = `${title} ${artist}`.trim();
    const searchUrl = `https://music.163.com/api/search/get/web?s=${encodeURIComponent(q)}&type=1&limit=3`;
    const searchData = await fetchJsonSafe<{
      result?: {
        songs?: Array<{
          id: number;
          name: string;
          duration?: number;
          artists?: Array<{ name?: string }>;
        }>;
      };
    }>(
      searchUrl,
      {
        Referer: 'https://music.163.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      3800
    );

    const song = searchData?.result?.songs?.[0];
    if (!song?.id) return null;

    const lyricData = await fetchJsonSafe<{
      lrc?: { lyric?: string };
      yrc?: { lyric?: string };
    }>(
      `https://music.163.com/api/song/lyric?id=${song.id}&lv=1&tv=-1`,
      {
        Referer: 'https://music.163.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      3500
    );

    const synced = lyricData?.lrc?.lyric;
    if (!synced || !synced.includes('[')) return null;
    return {
      syncedLyrics: synced,
      duration: song.duration ? Math.round(song.duration / 1000) : undefined,
    };
  } catch {
    return null;
  }
}

// Canonical MusicBrainz Recording Lookup + lyrics.ovh
async function fetchMusicBrainzAndLyricsOvh(title: string, artist: string): Promise<{ plainLyrics: string; title: string; artist: string } | null> {
  try {
    let resolvedTitle = title;
    let resolvedArtist = artist;

    if (title) {
      const mbQuery = artist ? `recording:"${title}" AND artist:"${artist}"` : `recording:"${title}"`;
      const mbRes = await fetchJsonSafe<{
        recordings?: Array<{
          title?: string;
          'artist-credit'?: Array<{ name?: string }>;
        }>;
      }>(
        `https://musicbrainz.org/ws/2/recording?query=${encodeURIComponent(mbQuery)}&fmt=json&limit=1`,
        { 'User-Agent': 'RaarkkMusic/1.0 (contact@raarkk.app)' },
        3000
      );
      const topRec = mbRes?.recordings?.[0];
      if (topRec?.title) {
        resolvedTitle = topRec.title;
        const mbArtist = topRec['artist-credit']?.[0]?.name;
        if (mbArtist) resolvedArtist = mbArtist;
      }
    }

    if (!resolvedArtist || !resolvedTitle) return null;
    const ovh = await fetchJsonSafe<{ lyrics?: string }>(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(resolvedArtist)}/${encodeURIComponent(resolvedTitle)}`,
      undefined,
      3500
    );
    if (ovh?.lyrics && ovh.lyrics.trim()) {
      return {
        plainLyrics: ovh.lyrics.trim(),
        title: resolvedTitle,
        artist: resolvedArtist,
      };
    }
    return null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Raarkk Local Auth (Username + Password + WebAuthn Passkeys), Cloud Backup, Share & Nearby
// ---------------------------------------------------------------------------
interface StoredPasskeyCredential {
  credentialId: string;
  publicKeyJwk: JsonWebKey;
  algorithm: number;
  counter: number;
  createdAt: string;
  label?: string;
}

interface StoredConnectedDeviceRecord {
  deviceId: string;
  name: string;
  deviceType: 'tv' | 'pc' | 'phone';
  method: 'session' | 'ho' | 'passkey';
  connectedAt: string;
  lastSeenAt: string;
  sessionToken?: string;
}

interface StoredUserRecord {
  uid: string;
  username: string;
  displayName: string;
  email?: string;
  photoURL?: string;
  provider: 'username' | 'passkey';
  passwordHash?: string;
  passwordSalt?: string;
  passkeys?: StoredPasskeyCredential[];
  connectedDevices?: StoredConnectedDeviceRecord[];
  profile: Record<string, unknown>;
}

interface StoredShareRoom {
  id: string;
  hostId: string;
  hostName: string;
  roomName: string;
  isActive: boolean;
  currentTrackId: string;
  playbackPosition: number;
  isPlaying: boolean;
  queue: Array<Record<string, unknown>>;
  reactions: Record<'fire' | 'heart' | 'headphones' | 'sparkles', number>;
  messages: Array<{
    id: string;
    roomId: string;
    senderId: string;
    senderName: string;
    text: string;
    createdAtLabel: string;
  }>;
  updatedAtMs: number;
}

interface ActiveSessionRecord {
  uid: string;
  expiresAtMs: number;
}

interface PersistedRaarkkStore {
  users: Record<string, StoredUserRecord>;
  rooms: Record<string, StoredShareRoom>;
  trackReactions: Record<string, { likes: number; dislikes: number }>;
  sessions?: Record<string, ActiveSessionRecord>;
}

const STORE_FILE = path.resolve(__dirname, '.raarkk-store.json');

function loadRaarkkStore(): PersistedRaarkkStore {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8')) as Partial<PersistedRaarkkStore>;
      return {
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
        rooms: parsed.rooms && typeof parsed.rooms === 'object' ? parsed.rooms : {},
        trackReactions:
          parsed.trackReactions && typeof parsed.trackReactions === 'object' ? parsed.trackReactions : {},
        sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
      };
    }
  } catch {
    // start fresh on corrupt file
  }
  return { users: {}, rooms: {}, trackReactions: {}, sessions: {} };
}

const raarkkStore = loadRaarkkStore();
let storeSaveTimer: ReturnType<typeof setTimeout> | null = null;

function saveStoreSync() {
  if (storeSaveTimer) {
    clearTimeout(storeSaveTimer);
    storeSaveTimer = null;
  }
  try {
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(raarkkStore, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch {
    try {
      fs.writeFileSync(STORE_FILE, JSON.stringify(raarkkStore, null, 2), 'utf-8');
    } catch {
      // ignore disk write failure
    }
  }
}

function scheduleStoreSave() {
  if (storeSaveTimer) return;
  storeSaveTimer = setTimeout(() => {
    storeSaveTimer = null;
    saveStoreSync();
  }, 200);
}

const activeSessions = new Map<string, ActiveSessionRecord>();
if (raarkkStore.sessions) {
  const now = Date.now();
  for (const [tok, rec] of Object.entries(raarkkStore.sessions)) {
    if (rec && typeof rec.uid === 'string' && typeof rec.expiresAtMs === 'number' && rec.expiresAtMs > now) {
      activeSessions.set(tok, rec);
    }
  }
}
const passkeyChallenges = new Map<string, { uid?: string; type: 'register' | 'login'; expiresAtMs: number }>();

function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

function createSessionToken(uid: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const record: ActiveSessionRecord = { uid, expiresAtMs: Date.now() + 30 * 24 * 60 * 60 * 1000 };
  activeSessions.set(token, record);
  if (!raarkkStore.sessions) raarkkStore.sessions = {};
  raarkkStore.sessions[token] = record;
  saveStoreSync();
  return token;
}

function getAuthenticatedUser(req: Request): StoredUserRecord | null {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const session = activeSessions.get(token) || raarkkStore.sessions?.[token];
  if (!session || session.expiresAtMs < Date.now()) {
    if (session) {
      activeSessions.delete(token);
      if (raarkkStore.sessions) delete raarkkStore.sessions[token];
      scheduleStoreSave();
    }
    return null;
  }
  if (!activeSessions.has(token)) activeSessions.set(token, session);
  return raarkkStore.users[session.uid] || null;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ ok: false, error: 'Authentication required' });
    return;
  }
  (req as Request & { raarkkUser?: StoredUserRecord }).raarkkUser = user;
  next();
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function verifyPasswordScrypt(password: string, saltHex: string, storedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, saltHex, 64);
  const stored = Buffer.from(storedHashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

// Lightweight CBOR decoder for WebAuthn attestationObject & COSE public keys (ES256 / RS256)
function decodeCborItem(buf: Buffer, offset = 0): { value: unknown; nextOffset: number } {
  const first = buf[offset];
  const major = first >> 5;
  const info = first & 0x1f;
  let pos = offset + 1;

  const readUint = (lenBytes: number) => {
    let n = 0;
    for (let i = 0; i < lenBytes; i++) n = n * 256 + buf[pos + i];
    pos += lenBytes;
    return n;
  };

  let arg = info;
  if (info === 24) arg = readUint(1);
  else if (info === 25) arg = readUint(2);
  else if (info === 26) arg = readUint(4);

  if (major === 0) return { value: arg, nextOffset: pos };
  if (major === 1) return { value: -1 - arg, nextOffset: pos };
  if (major === 2) {
    const out = buf.subarray(pos, pos + arg);
    return { value: out, nextOffset: pos + arg };
  }
  if (major === 3) {
    const out = buf.subarray(pos, pos + arg).toString('utf8');
    return { value: out, nextOffset: pos + arg };
  }
  if (major === 4) {
    const arr: unknown[] = [];
    for (let i = 0; i < arg; i++) {
      const item = decodeCborItem(buf, pos);
      arr.push(item.value);
      pos = item.nextOffset;
    }
    return { value: arr, nextOffset: pos };
  }
  if (major === 5) {
    const obj: Record<string, unknown> = {};
    for (let i = 0; i < arg; i++) {
      const k = decodeCborItem(buf, pos);
      pos = k.nextOffset;
      const v = decodeCborItem(buf, pos);
      pos = v.nextOffset;
      obj[String(k.value)] = v.value;
    }
    return { value: obj, nextOffset: pos };
  }
  if (major === 7) {
    if (info === 20) return { value: false, nextOffset: pos };
    if (info === 21) return { value: true, nextOffset: pos };
    if (info === 22) return { value: null, nextOffset: pos };
  }
  return { value: null, nextOffset: pos };
}

function parseAttestationCredential(attestationB64Url: string): {
  credentialId: string;
  publicKeyJwk: JsonWebKey;
  algorithm: number;
  counter: number;
} | null {
  try {
    const attBuf = Buffer.from(attestationB64Url, 'base64url');
    const decoded = decodeCborItem(attBuf, 0).value as { authData?: Buffer };
    const authData = decoded?.authData;
    if (!Buffer.isBuffer(authData) || authData.length < 55) return null;

    const flags = authData[32];
    if ((flags & 0x40) === 0) return null; // AT flag required
    const counter = authData.readUInt32BE(33);
    const credIdLen = authData.readUInt16BE(53);
    const credStart = 55;
    const credEnd = credStart + credIdLen;
    if (authData.length <= credEnd) return null;

    const credentialId = authData.subarray(credStart, credEnd).toString('base64url');
    const coseMap = decodeCborItem(authData, credEnd).value as Record<string, unknown>;
    const kty = Number(coseMap['1']);
    const alg = Number(coseMap['3']);

    // EC2 P-256 (kty=2, crv=1, alg=-7)
    if (kty === 2 && Buffer.isBuffer(coseMap['-2']) && Buffer.isBuffer(coseMap['-3'])) {
      return {
        credentialId,
        algorithm: alg || -7,
        counter,
        publicKeyJwk: {
          kty: 'EC',
          crv: 'P-256',
          x: (coseMap['-2'] as Buffer).toString('base64url'),
          y: (coseMap['-3'] as Buffer).toString('base64url'),
        },
      };
    }

    // RSA RS256 (kty=3, alg=-257)
    if (kty === 3 && Buffer.isBuffer(coseMap['-1']) && Buffer.isBuffer(coseMap['-2'])) {
      return {
        credentialId,
        algorithm: alg || -257,
        counter,
        publicKeyJwk: {
          kty: 'RSA',
          n: (coseMap['-1'] as Buffer).toString('base64url'),
          e: (coseMap['-2'] as Buffer).toString('base64url'),
        },
      };
    }

    return null;
  } catch {
    return null;
  }
}

function serializeUserResponse(u: StoredUserRecord) {
  return {
    uid: u.uid,
    username: u.username || u.displayName,
    displayName: u.displayName,
    photoURL: u.photoURL || '',
    passkeyCount: u.passkeys?.length || 0,
    connectedDeviceCount: u.connectedDevices?.length || 0,
    provider: u.provider,
  };
}

function inferDeviceFromRequest(
  req: Request,
  fallbackSessionToken?: string,
  overrideName?: string
): { deviceId: string; name: string; deviceType: 'tv' | 'pc' | 'phone' } {
  const rawId =
    (typeof req.body?.deviceId === 'string' && req.body.deviceId) ||
    (typeof req.headers['x-raarkk-device-id'] === 'string' && req.headers['x-raarkk-device-id']) ||
    (fallbackSessionToken ? `dev-${fallbackSessionToken.slice(0, 12)}` : `dev-${crypto.randomBytes(6).toString('hex')}`);
  const deviceId = String(rawId).trim().slice(0, 64);

  const ua = String(req.headers['user-agent'] || '');
  const rawType =
    (typeof req.body?.deviceType === 'string' && req.body.deviceType) ||
    (typeof req.headers['x-raarkk-device-type'] === 'string' && req.headers['x-raarkk-device-type']) ||
    '';
  const deviceType: 'tv' | 'pc' | 'phone' =
    rawType === 'tv' || rawType === 'phone' || rawType === 'pc'
      ? rawType
      : /SmartTV|Tizen|Web0S|GoogleTV|Android TV|BRAVIA|AppleTV/i.test(ua)
      ? 'tv'
      : /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
      ? 'phone'
      : 'pc';

  const rawName =
    overrideName ||
    (typeof req.body?.deviceName === 'string' && req.body.deviceName) ||
    (typeof req.headers['x-raarkk-device-name'] === 'string' && req.headers['x-raarkk-device-name']) ||
    '';
  let name = rawName.trim().slice(0, 64);
  if (!name) {
    if (/iPhone/i.test(ua)) name = 'iPhone Browser';
    else if (/iPad/i.test(ua)) name = 'iPad Browser';
    else if (/Android/i.test(ua)) name = deviceType === 'tv' ? 'Android TV' : 'Android Device';
    else if (/Macintosh|Mac OS X/i.test(ua)) name = 'Mac Browser';
    else if (/Windows/i.test(ua)) name = 'Windows PC';
    else if (/Linux/i.test(ua)) name = 'Linux Desktop';
    else name = deviceType === 'tv' ? 'Smart TV' : deviceType === 'phone' ? 'Mobile Device' : 'Web Browser';
  }

  return { deviceId, name, deviceType };
}

function upsertUserConnectedDevice(
  user: StoredUserRecord,
  info: {
    deviceId: string;
    name: string;
    deviceType: 'tv' | 'pc' | 'phone';
    method: 'session' | 'ho' | 'passkey';
    sessionToken?: string;
  }
) {
  const nowIso = new Date().toISOString();
  const list = Array.isArray(user.connectedDevices) ? [...user.connectedDevices] : [];
  const existingIdx = list.findIndex((d) => d.deviceId === info.deviceId);
  if (existingIdx >= 0) {
    const prev = list[existingIdx];
    list[existingIdx] = {
      ...prev,
      name: info.name || prev.name,
      deviceType: info.deviceType || prev.deviceType,
      method: info.method || prev.method,
      lastSeenAt: nowIso,
      ...(info.sessionToken ? { sessionToken: info.sessionToken } : {}),
    };
  } else {
    list.unshift({
      deviceId: info.deviceId.slice(0, 64),
      name: info.name.slice(0, 64),
      deviceType: info.deviceType,
      method: info.method,
      connectedAt: nowIso,
      lastSeenAt: nowIso,
      ...(info.sessionToken ? { sessionToken: info.sessionToken } : {}),
    });
  }
  user.connectedDevices = list.slice(0, 25);
}

function serializeConnectedDevices(user: StoredUserRecord, currentDeviceId?: string, currentToken?: string) {
  return (user.connectedDevices || []).map((d) => ({
    deviceId: d.deviceId,
    name: d.name,
    deviceType: d.deviceType,
    method: d.method,
    connectedAt: d.connectedAt,
    lastSeenAt: d.lastSeenAt,
    isCurrent: Boolean(
      (currentDeviceId && d.deviceId === currentDeviceId) ||
        (currentToken && d.sessionToken && d.sessionToken === currentToken)
    ),
  }));
}

interface HoSessionRecord {
  code: string;
  pollSecret: string;
  createdAtMs: number;
  expiresAtMs: number;
  authorized: boolean;
  targetDevice?: {
    deviceId: string;
    name: string;
    deviceType: 'tv' | 'pc' | 'phone';
  };
  sessionToken?: string;
  user?: ReturnType<typeof serializeUserResponse>;
  cloudProfile?: Record<string, unknown>;
  payload?: {
    displayName: string;
    username?: string;
    handle: string;
    themeId: string;
    preferredCountry: string;
    likedTrackIds: string[];
    cloudProfile?: Record<string, unknown>;
  };
}

interface NearbyNoticeEvent {
  id: string;
  type: 'connect_request' | 'phone_connected' | 'phone_disconnected' | 'played' | 'remote_action';
  message: string;
  code?: string;
  trackTitle?: string;
  trackArtist?: string;
  artworkUrl?: string;
  createdAtMs: number;
}

interface NearbyRemoteCommandRecord {
  id: string;
  type: string;
  track?: LiveTrackDto;
  time?: number;
  volume?: number;
  muted?: boolean;
  playing?: boolean;
  shuffle?: boolean;
  repeat?: string;
  audioProfile?: string;
  lyricsFormat?: string;
  lyricOffset?: number;
  playbackRate?: number;
  delta?: number;
  enabled?: boolean;
  dir?: number;
  providerId?: string;
  trackId?: string;
  createdAtMs: number;
}

interface NearbyDeviceRecord {
  deviceId: string;
  deviceSecret: string;
  name: string;
  deviceType: 'tv' | 'pc' | 'phone';
  clientIp?: string;
  verificationCode: string;
  verificationCodeExpiresAtMs?: number;
  isPlaying: boolean;
  currentTrackTitle?: string;
  lastSeenMs: number;
  pendingConnectPrompt: { phoneLabel: string; code: string; expiresAtMs: number } | null;
  connectedPhone: { label: string; connectedAtMs: number } | null;
  pairedTokens: Map<string, number>;
  pendingCommands: NearbyRemoteCommandRecord[];
  pendingEvents: NearbyNoticeEvent[];
  remoteState: Record<string, unknown> | null;
}

function getClientWifiKey(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  const raw = Array.isArray(xff)
    ? xff[0] || ''
    : typeof xff === 'string'
    ? xff.split(',')[0] || ''
    : req.socket?.remoteAddress || '';
  return raw.trim().replace(/^::ffff:/, '').slice(0, 64);
}

const hoSessions = new Map<string, HoSessionRecord>();
const nearbyDevices = new Map<string, NearbyDeviceRecord>();

function generateCode(length: number, prefix = ''): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return `${prefix}${out}`;
}

function generateDigitsCode(length = 4): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String(crypto.randomInt(0, 10));
  }
  return out;
}

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [k, v] of hoSessions.entries()) {
    if (v.expiresAtMs < now) hoSessions.delete(k);
  }
  for (const [token, s] of activeSessions.entries()) {
    if (s.expiresAtMs < now) {
      activeSessions.delete(token);
      if (raarkkStore.sessions) delete raarkkStore.sessions[token];
    }
  }
  for (const [ch, rec] of passkeyChallenges.entries()) {
    if (rec.expiresAtMs < now) passkeyChallenges.delete(ch);
  }
  for (const [id, dev] of nearbyDevices.entries()) {
    if (now - dev.lastSeenMs > 10 * 60 * 1000) {
      nearbyDevices.delete(id);
    } else {
      if (dev.pendingConnectPrompt && dev.pendingConnectPrompt.expiresAtMs < now) {
        dev.pendingConnectPrompt = null;
      }
      if (dev.verificationCode && dev.verificationCodeExpiresAtMs && dev.verificationCodeExpiresAtMs < now) {
        dev.verificationCode = '';
        dev.verificationCodeExpiresAtMs = undefined;
      }
    }
  }
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      brand: 'Raarkk',
      youtubeConfigured: true,
      passkeySupported: true,
      youtubeDataApiKeyPresent: Boolean(
        process.env.YOUTUBE_DATA_API_KEY &&
          process.env.YOUTUBE_DATA_API_KEY !== 'MY_YOUTUBE_DATA_API_KEY'
      ),
    });
  });

  // Username + Password & Passkey Authentication
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim().replace(/^@+/, '') : '';
    const username = normalizeUsername(rawUsername);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const displayNameRaw = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';

    if (!/^[a-z0-9_.-]{2,32}$/.test(username)) {
      res.status(400).json({
        ok: false,
        error: 'Username must be 2–32 characters using letters, numbers, _, ., or - (no spaces).',
      });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ ok: false, error: 'Password must be at least 4 characters.' });
      return;
    }

    const existing = Object.values(raarkkStore.users).find(
      (u) => normalizeUsername(u.username) === username
    );
    if (existing) {
      res.status(409).json({ ok: false, error: 'That username is already taken.' });
      return;
    }

    const uid = `usr-${crypto.createHash('sha256').update(username).digest('hex').slice(0, 16)}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);
    const displayName = (displayNameRaw || rawUsername).slice(0, 80);

    const userRecord: StoredUserRecord = {
      uid,
      username,
      displayName,
      provider: 'username',
      passwordSalt: salt,
      passwordHash: hash,
      passkeys: [],
      connectedDevices: [],
      profile: {
        handle: `@${username.replace(/[^a-z0-9]/g, '') || 'raarkk'}`,
        playlists: [],
        likedTrackIds: [],
        customLyrics: {},
      },
    };
    raarkkStore.users[uid] = userRecord;
    const sessionToken = createSessionToken(uid);
    const devInfo = inferDeviceFromRequest(req, sessionToken);
    upsertUserConnectedDevice(userRecord, { ...devInfo, method: 'session', sessionToken });
    saveStoreSync();

    res.json({
      ok: true,
      sessionToken,
      user: serializeUserResponse(userRecord),
      profile: userRecord.profile,
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const username = normalizeUsername(req.body?.username);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ ok: false, error: 'Username and password are required.' });
      return;
    }

    const userRecord = Object.values(raarkkStore.users).find(
      (u) => normalizeUsername(u.username) === username
    );
    if (!userRecord) {
      res.status(404).json({
        ok: false,
        code: 'ACCOUNT_NOT_FOUND',
        error: `No account found for "@${username}". Switch to Create Username to register it.`,
      });
      return;
    }
    if (
      !userRecord.passwordSalt ||
      !userRecord.passwordHash ||
      !verifyPasswordScrypt(password, userRecord.passwordSalt, userRecord.passwordHash)
    ) {
      res.status(401).json({ ok: false, error: 'Incorrect username or password.' });
      return;
    }

    const sessionToken = createSessionToken(userRecord.uid);
    const devInfo = inferDeviceFromRequest(req, sessionToken);
    upsertUserConnectedDevice(userRecord, { ...devInfo, method: 'session', sessionToken });
    saveStoreSync();
    res.json({
      ok: true,
      sessionToken,
      user: serializeUserResponse(userRecord),
      profile: userRecord.profile,
    });
  });

  app.post('/api/auth/passkey/register-options', requireAuth, (req: Request, res: Response) => {
    pruneExpiredSessions();
    const user = (req as Request & { raarkkUser: StoredUserRecord }).raarkkUser;
    const challenge = crypto.randomBytes(32).toString('base64url');
    passkeyChallenges.set(challenge, {
      uid: user.uid,
      type: 'register',
      expiresAtMs: Date.now() + 3 * 60 * 1000,
    });

    res.json({
      ok: true,
      challenge,
      rp: { name: 'Raarkk Music' },
      user: {
        id: Buffer.from(user.uid, 'utf8').toString('base64url'),
        name: user.username,
        displayName: user.displayName,
      },
      excludeCredentials: (user.passkeys || []).map((pk) => ({
        id: pk.credentialId,
        type: 'public-key',
      })),
    });
  });

  app.post('/api/auth/passkey/register-verify', requireAuth, (req: Request, res: Response) => {
    pruneExpiredSessions();
    const user = (req as Request & { raarkkUser: StoredUserRecord }).raarkkUser;
    const clientDataB64 = typeof req.body?.clientDataJSON === 'string' ? req.body.clientDataJSON : '';
    const attestationB64 = typeof req.body?.attestationObject === 'string' ? req.body.attestationObject : '';
    const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 48) : 'Device Passkey';

    if (!clientDataB64 || !attestationB64) {
      res.status(400).json({ ok: false, error: 'Missing passkey attestation payload.' });
      return;
    }

    let clientData: { type?: string; challenge?: string };
    try {
      clientData = JSON.parse(Buffer.from(clientDataB64, 'base64url').toString('utf8')) as {
        type?: string;
        challenge?: string;
      };
    } catch {
      res.status(400).json({ ok: false, error: 'Malformed passkey clientDataJSON.' });
      return;
    }

    const chRecord = clientData.challenge ? passkeyChallenges.get(clientData.challenge) : undefined;
    if (
      clientData.type !== 'webauthn.create' ||
      !chRecord ||
      chRecord.type !== 'register' ||
      chRecord.uid !== user.uid
    ) {
      res.status(403).json({ ok: false, error: 'Passkey registration challenge expired or invalid.' });
      return;
    }
    passkeyChallenges.delete(clientData.challenge!);

    const parsed = parseAttestationCredential(attestationB64);
    if (!parsed) {
      res.status(400).json({ ok: false, error: 'Unsupported WebAuthn passkey key format.' });
      return;
    }

    const existingKeys = user.passkeys || [];
    if (!existingKeys.some((k) => k.credentialId === parsed.credentialId)) {
      user.passkeys = [
        ...existingKeys,
        {
          credentialId: parsed.credentialId,
          publicKeyJwk: parsed.publicKeyJwk,
          algorithm: parsed.algorithm,
          counter: parsed.counter,
          createdAt: new Date().toISOString(),
          label,
        },
      ];
      saveStoreSync();
    }

    res.json({
      ok: true,
      user: serializeUserResponse(user),
    });
  });

  app.post('/api/auth/passkey/login-options', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const rawUsername = normalizeUsername(req.body?.username);
    const challenge = crypto.randomBytes(32).toString('base64url');
    let matchedUid: string | undefined;
    let allowCredentials: Array<{ id: string; type: 'public-key' }> = [];

    if (rawUsername) {
      const userRecord = Object.values(raarkkStore.users).find(
        (u) => normalizeUsername(u.username) === rawUsername
      );
      if (userRecord) {
        matchedUid = userRecord.uid;
        allowCredentials = (userRecord.passkeys || []).map((pk) => ({
          id: pk.credentialId,
          type: 'public-key',
        }));
      }
    }

    passkeyChallenges.set(challenge, {
      uid: matchedUid,
      type: 'login',
      expiresAtMs: Date.now() + 3 * 60 * 1000,
    });

    res.json({
      ok: true,
      challenge,
      allowCredentials,
    });
  });

  app.post('/api/auth/passkey/login-verify', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const credentialId = typeof req.body?.id === 'string' ? req.body.id : '';
    const clientDataB64 = typeof req.body?.clientDataJSON === 'string' ? req.body.clientDataJSON : '';
    const authDataB64 = typeof req.body?.authenticatorData === 'string' ? req.body.authenticatorData : '';
    const signatureB64 = typeof req.body?.signature === 'string' ? req.body.signature : '';

    if (!credentialId || !clientDataB64 || !authDataB64 || !signatureB64) {
      res.status(400).json({ ok: false, error: 'Missing passkey assertion fields.' });
      return;
    }

    let clientData: { type?: string; challenge?: string };
    try {
      clientData = JSON.parse(Buffer.from(clientDataB64, 'base64url').toString('utf8')) as {
        type?: string;
        challenge?: string;
      };
    } catch {
      res.status(400).json({ ok: false, error: 'Invalid passkey clientDataJSON.' });
      return;
    }

    const chRecord = clientData.challenge ? passkeyChallenges.get(clientData.challenge) : undefined;
    if (clientData.type !== 'webauthn.get' || !chRecord || chRecord.type !== 'login') {
      res.status(403).json({ ok: false, error: 'Passkey login challenge expired or invalid.' });
      return;
    }
    passkeyChallenges.delete(clientData.challenge!);

    let matchedUser: StoredUserRecord | undefined;
    let matchedCred: StoredPasskeyCredential | undefined;
    const pool = chRecord.uid && raarkkStore.users[chRecord.uid]
      ? [raarkkStore.users[chRecord.uid]]
      : Object.values(raarkkStore.users);

    for (const u of pool) {
      const found = (u.passkeys || []).find((pk) => pk.credentialId === credentialId);
      if (found) {
        matchedUser = u;
        matchedCred = found;
        break;
      }
    }

    if (!matchedUser || !matchedCred) {
      res.status(401).json({ ok: false, error: 'No registered Raarkk passkey matches this device.' });
      return;
    }

    try {
      const authData = Buffer.from(authDataB64, 'base64url');
      const clientDataHash = crypto.createHash('sha256').update(Buffer.from(clientDataB64, 'base64url')).digest();
      const signedPayload = Buffer.concat([authData, clientDataHash]);
      const signature = Buffer.from(signatureB64, 'base64url');
      const keyObj = crypto.createPublicKey({ key: matchedCred.publicKeyJwk as crypto.JsonWebKey, format: 'jwk' });
      const verified = crypto.verify('sha256', signedPayload, keyObj, signature);
      if (!verified) {
        res.status(401).json({ ok: false, error: 'Passkey signature verification failed.' });
        return;
      }
      if (authData.length >= 37) {
        const nextCounter = authData.readUInt32BE(33);
        if (nextCounter > 0 && nextCounter > matchedCred.counter) {
          matchedCred.counter = nextCounter;
          scheduleStoreSave();
        }
      }
    } catch {
      res.status(401).json({ ok: false, error: 'Unable to verify passkey cryptographic signature.' });
      return;
    }

    const sessionToken = createSessionToken(matchedUser.uid);
    const devInfo = inferDeviceFromRequest(req, sessionToken);
    upsertUserConnectedDevice(matchedUser, { ...devInfo, method: 'passkey', sessionToken });
    saveStoreSync();
    res.json({
      ok: true,
      sessionToken,
      user: { ...serializeUserResponse(matchedUser), provider: 'passkey' as const },
      profile: matchedUser.profile,
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const tok = authHeader.slice(7).trim();
      activeSessions.delete(tok);
      if (raarkkStore.sessions?.[tok]) {
        delete raarkkStore.sessions[tok];
        saveStoreSync();
      }
    }
    res.json({ ok: true });
  });

  // Connected Devices API (Auth Required, user-scoped, revokes removed device tokens)
  app.get('/api/account/devices', requireAuth, (req: Request, res: Response) => {
    const user = (req as Request & { raarkkUser: StoredUserRecord }).raarkkUser;
    const currentDeviceId =
      typeof req.headers['x-raarkk-device-id'] === 'string'
        ? req.headers['x-raarkk-device-id'].trim().slice(0, 64)
        : undefined;
    const authHeader = req.headers.authorization || '';
    const currentToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

    if (currentDeviceId && !(user.connectedDevices || []).some((d) => d.deviceId === currentDeviceId)) {
      const devInfo = inferDeviceFromRequest(req, currentToken);
      upsertUserConnectedDevice(user, { ...devInfo, method: 'session', sessionToken: currentToken });
      scheduleStoreSave();
    }

    res.json({
      ok: true,
      devices: serializeConnectedDevices(user, currentDeviceId, currentToken),
    });
  });

  app.delete('/api/account/devices/:deviceId', requireAuth, (req: Request, res: Response) => {
    const user = (req as Request & { raarkkUser: StoredUserRecord }).raarkkUser;
    const targetId = String(req.params.deviceId || '').trim().slice(0, 64);
    if (!targetId) {
      res.status(400).json({ ok: false, error: 'Missing device ID.' });
      return;
    }

    const existing = (user.connectedDevices || []).find((d) => d.deviceId === targetId);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Device not found on this account.' });
      return;
    }

    if (existing.sessionToken) {
      activeSessions.delete(existing.sessionToken);
      if (raarkkStore.sessions?.[existing.sessionToken]) {
        delete raarkkStore.sessions[existing.sessionToken];
      }
    }

    user.connectedDevices = (user.connectedDevices || []).filter((d) => d.deviceId !== targetId);
    saveStoreSync();

    const currentDeviceId =
      typeof req.headers['x-raarkk-device-id'] === 'string'
        ? req.headers['x-raarkk-device-id'].trim().slice(0, 64)
        : undefined;
    const authHeader = req.headers.authorization || '';
    const currentToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

    res.json({
      ok: true,
      removedDeviceId: targetId,
      devices: serializeConnectedDevices(user, currentDeviceId, currentToken),
    });
  });

  // Cloud Backup & Custom Lyrics Endpoints (Auth Required)
  function sanitizeAvatarDataUrl(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (trimmed === '') return '';
    if (
      trimmed.length <= 320_000 &&
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
    ) {
      return trimmed;
    }
    return undefined;
  }

  app.get('/api/cloud/profile', requireAuth, (req: Request, res: Response) => {
    const user = (req as Request & { raarkkUser: StoredUserRecord }).raarkkUser;
    const authHeader = req.headers.authorization || '';
    const currentToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    if (typeof req.headers['x-raarkk-device-id'] === 'string' && req.headers['x-raarkk-device-id'].trim()) {
      const devInfo = inferDeviceFromRequest(req, currentToken);
      upsertUserConnectedDevice(user, { ...devInfo, method: 'session', sessionToken: currentToken });
      scheduleStoreSave();
    }
    res.json({
      ok: true,
      user: serializeUserResponse(user),
      profile: {
        ...(user.profile || {}),
        ...(user.photoURL ? { avatarUrl: user.photoURL } : {}),
      },
    });
  });

  app.put('/api/cloud/profile', requireAuth, (req: Request, res: Response) => {
    const user = (req as Request & { raarkkUser: StoredUserRecord }).raarkkUser;
    const incoming = req.body && typeof req.body === 'object' ? req.body : {};
    const cleanAvatar = sanitizeAvatarDataUrl(incoming.avatarUrl);
    if (cleanAvatar !== undefined) {
      user.photoURL = cleanAvatar;
    }

    const cleanLastSearch =
      incoming.lastSearch && typeof incoming.lastSearch === 'object'
        ? {
            query:
              typeof incoming.lastSearch.query === 'string'
                ? incoming.lastSearch.query.slice(0, 120)
                : '',
            source:
              typeof incoming.lastSearch.source === 'string'
                ? incoming.lastSearch.source.slice(0, 40)
                : 'idle',
            results: Array.isArray(incoming.lastSearch.results)
              ? incoming.lastSearch.results.slice(0, 24)
              : [],
            lyricMatches: Array.isArray(incoming.lastSearch.lyricMatches)
              ? incoming.lastSearch.lyricMatches.slice(0, 15)
              : [],
            artists: Array.isArray(incoming.lastSearch.artists)
              ? incoming.lastSearch.artists.slice(0, 10)
              : [],
            albums: Array.isArray(incoming.lastSearch.albums)
              ? incoming.lastSearch.albums.slice(0, 10)
              : [],
            playlists: Array.isArray(incoming.lastSearch.playlists)
              ? incoming.lastSearch.playlists.slice(0, 10)
              : [],
          }
        : undefined;

    user.profile = {
      ...(user.profile || {}),
      ...(typeof incoming.appThemeId === 'string' ? { appThemeId: incoming.appThemeId.slice(0, 40) } : {}),
      ...(typeof incoming.appFontId === 'string' ? { appFontId: incoming.appFontId.slice(0, 40) } : {}),
      ...(typeof incoming.darkMode === 'boolean' ? { darkMode: incoming.darkMode } : {}),
      ...(typeof incoming.adaptiveAlbumColor === 'boolean' ? { adaptiveAlbumColor: incoming.adaptiveAlbumColor } : {}),
      ...(typeof incoming.autoSongEffects === 'boolean' ? { autoSongEffects: incoming.autoSongEffects } : {}),
      ...(typeof incoming.showTranslatedLyrics === 'boolean' ? { showTranslatedLyrics: incoming.showTranslatedLyrics } : {}),
      ...(incoming.lyricsFormat === 'lbl' || incoming.lyricsFormat === 'wbw'
        ? { lyricsFormat: incoming.lyricsFormat }
        : {}),
      ...(typeof incoming.performanceMode === 'boolean' ? { performanceMode: incoming.performanceMode } : {}),
      ...(typeof incoming.autoplaySimilar === 'boolean' ? { autoplaySimilar: incoming.autoplaySimilar } : {}),
      ...(typeof incoming.preferredCountry === 'string' ? { preferredCountry: incoming.preferredCountry.slice(0, 12) } : {}),
      ...(typeof incoming.lyricLatencyOffset === 'number' ? { lyricLatencyOffset: incoming.lyricLatencyOffset } : {}),
      ...(typeof incoming.batteryMode === 'string' ? { batteryMode: incoming.batteryMode.slice(0, 16) } : {}),
      ...(typeof incoming.devicePairingCode === 'string' ? { devicePairingCode: incoming.devicePairingCode.slice(0, 32) } : {}),
      ...(typeof incoming.handle === 'string' ? { handle: incoming.handle.slice(0, 48) } : {}),
      ...(typeof incoming.currentTrackId === 'string' ? { currentTrackId: incoming.currentTrackId.slice(0, 128) } : {}),
      ...(incoming.currentTrackMeta && typeof incoming.currentTrackMeta === 'object'
        ? { currentTrackMeta: incoming.currentTrackMeta }
        : {}),
      ...(Array.isArray(incoming.queueOrder) ? { queueOrder: incoming.queueOrder.slice(0, 100) } : {}),
      ...(Array.isArray(incoming.queueTracksMeta) ? { queueTracksMeta: incoming.queueTracksMeta.slice(0, 60) } : {}),
      ...(typeof incoming.playbackPosition === 'number' && Number.isFinite(incoming.playbackPosition)
        ? { playbackPosition: Math.max(0, incoming.playbackPosition) }
        : {}),
      ...(typeof incoming.isPlaying === 'boolean' ? { isPlaying: incoming.isPlaying } : {}),
      ...(typeof incoming.shuffle === 'boolean' ? { shuffle: incoming.shuffle } : {}),
      ...(incoming.repeat === 'off' || incoming.repeat === 'all' || incoming.repeat === 'one'
        ? { repeat: incoming.repeat }
        : {}),
      ...(typeof incoming.originDeviceId === 'string' ? { originDeviceId: incoming.originDeviceId.slice(0, 64) } : {}),
      ...(cleanAvatar !== undefined ? { avatarUrl: cleanAvatar } : {}),
      ...(Array.isArray(incoming.customProviderNames) ? { customProviderNames: incoming.customProviderNames.slice(0, 25) } : {}),
      ...(Array.isArray(incoming.providers) ? { providers: incoming.providers.slice(0, 30) } : {}),
      ...(incoming.trackProviderOverrides && typeof incoming.trackProviderOverrides === 'object'
        ? { trackProviderOverrides: incoming.trackProviderOverrides }
        : {}),
      ...(Array.isArray(incoming.likedTrackIds) ? { likedTrackIds: incoming.likedTrackIds.slice(0, 250) } : {}),
      ...(Array.isArray(incoming.dislikedTrackIds) ? { dislikedTrackIds: incoming.dislikedTrackIds.slice(0, 250) } : {}),
      ...(Array.isArray(incoming.followedArtistIds) ? { followedArtistIds: incoming.followedArtistIds.slice(0, 150) } : {}),
      ...(Array.isArray(incoming.playlists) ? { playlists: incoming.playlists.slice(0, 40) } : {}),
      ...(Array.isArray(incoming.playHistory) ? { playHistory: incoming.playHistory.slice(0, 30) } : {}),
      ...(Array.isArray(incoming.recentSearches) ? { recentSearches: incoming.recentSearches.slice(0, 20) } : {}),
      ...(cleanLastSearch ? { lastSearch: cleanLastSearch } : {}),
      updatedAtMs: Date.now(),
    };
    saveStoreSync();
    res.json({ ok: true, user: serializeUserResponse(user), profile: user.profile });
  });

  // Allowlisted CORS-safe Artwork Proxy for Reliable Album-Cover Palette Extraction
  const ARTWORK_ALLOWED_HOSTS = [
    'mzstatic.com',
    'dzcdn.net',
    'ytimg.com',
    'scdn.co',
    'spotifycdn.com',
    'googleusercontent.com',
    'ggpht.com',
    'archive.org',
  ];

  app.get('/api/artwork-proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).end();
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).end();
      return;
    }
    if (parsed.protocol !== 'https:') {
      res.status(403).end();
      return;
    }
    const host = parsed.hostname.toLowerCase();
    const isAllowed = ARTWORK_ALLOWED_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
    if (!isAllowed) {
      res.status(403).end();
      return;
    }
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 5000);
      const upstream = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: { 'User-Agent': 'RaarkkArtworkBot/1.0' },
      });
      clearTimeout(t);
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      const ct = upstream.headers.get('content-type') || 'image/jpeg';
      if (!ct.startsWith('image/')) {
        res.status(415).end();
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', ct);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  app.post('/api/cloud/lyrics/:trackId', requireAuth, (req: Request, res: Response) => {
    const user = (req as Request & { raarkkUser: StoredUserRecord }).raarkkUser;
    const trackId = String(req.params.trackId || '').slice(0, 128);
    if (!trackId) {
      res.status(400).json({ ok: false, error: 'Missing trackId' });
      return;
    }
    const existingLyrics =
      user.profile.customLyrics && typeof user.profile.customLyrics === 'object'
        ? (user.profile.customLyrics as Record<string, unknown>)
        : {};
    existingLyrics[trackId] = {
      format: typeof req.body?.format === 'string' ? req.body.format.slice(0, 12) : 'lbl',
      providerId: typeof req.body?.providerId === 'string' ? req.body.providerId.slice(0, 40) : 'unison',
      offsetSeconds: typeof req.body?.offsetSeconds === 'number' ? req.body.offsetSeconds : -1.0,
      lines: Array.isArray(req.body?.lines) ? req.body.lines.slice(0, 300) : [],
    };
    user.profile.customLyrics = existingLyrics;
    scheduleStoreSave();
    res.json({ ok: true });
  });

  // Live Share Rooms (No Firebase)
  app.get('/api/share/rooms', requireAuth, (_req: Request, res: Response) => {
    const rooms = Object.values(raarkkStore.rooms)
      .filter((r) => r.isActive)
      .map((r) => ({
        id: r.id,
        hostId: r.hostId,
        hostName: r.hostName,
        roomName: r.roomName,
        isActive: r.isActive,
        currentTrackId: r.currentTrackId,
        playbackPosition: r.playbackPosition,
        isPlaying: r.isPlaying,
        queue: r.queue,
        reactions: r.reactions,
      }));
    res.json({ rooms });
  });

  app.post('/api/share/rooms', requireAuth, (req: Request, res: Response) => {
    const user = (req as Request & { raarkkUser: StoredUserRecord }).raarkkUser;
    const cleanName =
      typeof req.body?.roomName === 'string' && req.body.roomName.trim()
        ? req.body.roomName.trim().slice(0, 80)
        : 'Raarkk Live Session';
    const roomId = `raarkk-${crypto.randomBytes(3).toString('hex')}`;
    const room: StoredShareRoom = {
      id: roomId,
      hostId: user.uid,
      hostName: user.displayName.slice(0, 80),
      roomName: cleanName,
      isActive: true,
      currentTrackId: typeof req.body?.currentTrackId === 'string' ? req.body.currentTrackId.slice(0, 128) : '',
      playbackPosition: Number(req.body?.playbackPosition || 0),
      isPlaying: Boolean(req.body?.isPlaying),
      queue: [],
      reactions: { fire: 0, heart: 0, headphones: 0, sparkles: 0 },
      messages: [],
      updatedAtMs: Date.now(),
    };
    raarkkStore.rooms[roomId] = room;
    scheduleStoreSave();
    res.json({ ok: true, room });
  });

  app.get('/api/share/rooms/:roomId', requireAuth, (req: Request, res: Response) => {
    const room = raarkkStore.rooms[String(req.params.roomId || '')];
    if (!room) {
      res.status(404).json({ ok: false, error: 'Room not found' });
      return;
    }
    res.json({ ok: true, room });
  });

  app.post('/api/share/rooms/:roomId/update', requireAuth, (req: Request, res: Response) => {
    const user = (req as Request & { raarkkUser: StoredUserRecord }).raarkkUser;
    const room = raarkkStore.rooms[String(req.params.roomId || '')];
    if (!room) {
      res.status(404).json({ ok: false, error: 'Room not found' });
      return;
    }
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    if (action === 'playback') {
      if (room.hostId !== user.uid) {
        res.status(403).json({ ok: false, error: 'Only host can control room playback' });
        return;
      }
      if (typeof req.body.isPlaying === 'boolean') room.isPlaying = req.body.isPlaying;
      if (typeof req.body.playbackPosition === 'number') room.playbackPosition = req.body.playbackPosition;
      if (typeof req.body.currentTrackId === 'string') room.currentTrackId = req.body.currentTrackId.slice(0, 128);
    } else if (action === 'queue' && Array.isArray(req.body.queue)) {
      room.queue = req.body.queue.slice(0, 50);
    } else if (action === 'reaction') {
      const key = req.body?.type as 'fire' | 'heart' | 'headphones' | 'sparkles';
      if (key && key in room.reactions) {
        room.reactions[key] = (room.reactions[key] || 0) + 1;
      }
    }
    room.updatedAtMs = Date.now();
    scheduleStoreSave();
    res.json({ ok: true, room });
  });

  app.post('/api/share/rooms/:roomId/message', requireAuth, (req: Request, res: Response) => {
    const user = (req as Request & { raarkkUser: StoredUserRecord }).raarkkUser;
    const room = raarkkStore.rooms[String(req.params.roomId || '')];
    if (!room) {
      res.status(404).json({ ok: false, error: 'Room not found' });
      return;
    }
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 300) : '';
    if (!text) {
      res.status(400).json({ ok: false, error: 'Empty message' });
      return;
    }
    const msg = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      roomId: room.id,
      senderId: user.uid,
      senderName: user.displayName.slice(0, 80),
      text,
      createdAtLabel: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    room.messages = [...room.messages, msg].slice(-80);
    room.updatedAtMs = Date.now();
    scheduleStoreSave();
    res.json({ ok: true, message: msg });
  });

  // 1. Live Discovery Feed: Regional Country Top Songs + Top Albums + Recommendations
  interface DiscoverPayloadCacheEntry {
    expiresAtMs: number;
    payload: {
      country: string;
      trendingTracks: LiveTrackDto[];
      topAlbums: Array<Record<string, unknown>>;
      liveMixes: Array<Record<string, unknown>>;
    };
  }
  const discoverCache = new Map<string, DiscoverPayloadCacheEntry>();

  const COUNTRY_FALLBACK_TERMS: Record<string, string> = {
    PH: 'OPM Philippines hits',
    KR: 'K-Pop Korea hits',
    JP: 'J-Pop Japan hits',
    US: 'Billboard Hot 100',
    GB: 'UK Official Charts',
    AU: 'Australia ARIA hits',
    DE: 'Deutschland Top Hits',
    BR: 'Brasil Top Funk Sertanejo',
    GLOBAL: 'Top Hits Global',
  };

  interface ITunesRssFeedEntry {
    id?: { attributes?: { 'im:id'?: string } };
    'im:name'?: { label?: string };
    'im:artist'?: { label?: string; attributes?: { href?: string } };
    'im:image'?: Array<{ label?: string }>;
    'im:releaseDate'?: { label?: string };
    'im:itemCount'?: { label?: string };
    'im:collection'?: { 'im:name'?: { label?: string } };
    category?: { attributes?: { label?: string } };
  }

  app.get('/api/discover', async (req: Request, res: Response) => {
    const rawCountry = typeof req.query.country === 'string' ? req.query.country.toUpperCase() : 'PH';
    const storefront = COUNTRY_STOREFRONT_MAP[rawCountry] || 'us';
    const cachedDiscover = discoverCache.get(rawCountry);
    if (cachedDiscover && cachedDiscover.expiresAtMs > Date.now()) {
      res.json(cachedDiscover.payload);
      return;
    }

    const isGlobal = rawCountry === 'GLOBAL';
    const [appleSongsRes, appleAlbumsRes, itunesRssSongs, itunesRssAlbums, deezerChart] = await Promise.all([
      fetchJsonSafe<{ feed?: { results?: AppleRssEntry[] } }>(
        `https://rss.applemarketingtools.com/api/v2/${storefront}/music/most-played/18/songs.json`,
        undefined,
        7500
      ),
      fetchJsonSafe<{ feed?: { results?: AppleRssEntry[] } }>(
        `https://rss.applemarketingtools.com/api/v2/${storefront}/music/most-played/14/albums.json`,
        undefined,
        7500
      ),
      fetchJsonSafe<{ feed?: { entry?: ITunesRssFeedEntry[] } }>(
        `https://itunes.apple.com/${storefront}/rss/topsongs/limit=18/json`,
        undefined,
        7500
      ),
      fetchJsonSafe<{ feed?: { entry?: ITunesRssFeedEntry[] } }>(
        `https://itunes.apple.com/${storefront}/rss/topalbums/limit=14/json`,
        undefined,
        7500
      ),
      isGlobal
        ? fetchJsonSafe<{
            tracks?: { data?: DeezerTrackRaw[] };
            albums?: { data?: DeezerAlbumRaw[] };
          }>('https://api.deezer.com/chart/0?limit=18', undefined, 5500)
        : Promise.resolve(null),
    ]);

    const appleSongs = appleSongsRes?.feed?.results || [];
    const appleAlbums = appleAlbumsRes?.feed?.results || [];
    const itSongsEntries = itunesRssSongs?.feed?.entry || [];
    const itAlbumsEntries = itunesRssAlbums?.feed?.entry || [];
    const dzChartTracks = deezerChart?.tracks?.data || [];

    let trendingTracks: LiveTrackDto[] = [];

    if (appleSongs.length > 0) {
      trendingTracks = appleSongs.map((item, idx) => {
        const title = item.name || 'Track';
        const artist = item.artistName || 'Artist';
        const colors = pickSeededColor(`${storefront}-${item.id || idx}-${title}`);
        const artwork = (item.artworkUrl100 || '').replace('100x100bb', '600x600bb');
        return {
          id: `am-${storefront}-${item.id || idx}`,
          source: 'apple_music',
          title,
          artist,
          artistId: item.artistId ? `it-artist-${item.artistId}` : `am-artist-${encodeURIComponent(artist.toLowerCase())}`,
          album: 'Apple Music Charts',
          genre: item.genres?.[0]?.name || 'Pop',
          duration: 195,
          durationFormatted: '3:15',
          artworkUrl: artwork,
          artworkAlt: `${title} by ${artist}`,
          bpm: null,
          chartRank: idx + 1,
          releaseYear: item.releaseDate ? item.releaseDate.slice(0, 4) : undefined,
          dominantColor: colors.dominant,
          secondaryColor: colors.secondary,
        };
      });
    } else if (itSongsEntries.length > 0) {
      trendingTracks = itSongsEntries.map((entry, idx) => {
        const entryId = entry.id?.attributes?.['im:id'] || String(idx + 1);
        const title = entry['im:name']?.label || 'Track';
        const artist = entry['im:artist']?.label || 'Artist';
        const imgs = entry['im:image'] || [];
        const rawArt = imgs[imgs.length - 1]?.label || imgs[0]?.label || '';
        const artwork = rawArt.replace(/\d+x\d+bb/, '600x600bb');
        const colors = pickSeededColor(`${storefront}-itrss-${entryId}-${title}`);
        return {
          id: `it-rss-${storefront}-${entryId}`,
          source: 'itunes',
          title,
          artist,
          artistId: `am-artist-${encodeURIComponent(artist.toLowerCase())}`,
          album: entry['im:collection']?.['im:name']?.label || `${rawCountry} Top Songs`,
          genre: entry.category?.attributes?.label || 'Pop',
          duration: 195,
          durationFormatted: '3:15',
          artworkUrl: artwork,
          artworkAlt: `${title} by ${artist}`,
          bpm: null,
          chartRank: idx + 1,
          releaseYear: entry['im:releaseDate']?.label ? entry['im:releaseDate'].label.slice(0, 4) : undefined,
          dominantColor: colors.dominant,
          secondaryColor: colors.secondary,
        };
      });
    } else if (isGlobal && dzChartTracks.length > 0) {
      const bpmMap = await enrichDeezerTrackBpms(dzChartTracks, 10);
      trendingTracks = dzChartTracks.map((t, i) => ({
        ...mapDeezerTrack(t, bpmMap.get(t.id) ?? null),
        chartRank: t.position || i + 1,
      }));
    }

    // Country-scoped iTunes & Deezer regional search fallback (never switches to Global chart when a region is active)
    if (trendingTracks.length === 0) {
      const regionalTerm = COUNTRY_FALLBACK_TERMS[rawCountry] || 'top hits';
      const itunesRes = await fetchJsonSafe<{ results?: ITunesResultRaw[] }>(
        `https://itunes.apple.com/search?term=${encodeURIComponent(regionalTerm)}&country=${storefront}&media=music&entity=song&limit=18`,
        undefined,
        5500
      );
      trendingTracks = (itunesRes?.results || [])
        .map(mapITunesTrack)
        .filter((x): x is LiveTrackDto => Boolean(x))
        .map((t, idx) => ({ ...t, chartRank: idx + 1 }));

      if (trendingTracks.length === 0) {
        const dzRegional = await fetchJsonSafe<{ data?: DeezerTrackRaw[] }>(
          `https://api.deezer.com/search?q=${encodeURIComponent(regionalTerm)}&limit=18`,
          undefined,
          5000
        );
        const dzItems = dzRegional?.data || [];
        if (dzItems.length > 0) {
          trendingTracks = dzItems.map((t, idx) => ({
            ...mapDeezerTrack(t, null),
            chartRank: idx + 1,
          }));
        }
      }
    }

    // Resolve full-length YouTube Video IDs in parallel for top chart songs (3.5s cap)
    await Promise.race([
      Promise.allSettled(
        trendingTracks.slice(0, 10).map(async (track) => {
          const yt = await resolveFullYouTubeMatch(track.title, track.artist, track.duration);
          if (yt) {
            track.youtubeVideoId = yt.videoId;
            if (yt.duration >= 55) {
              track.duration = yt.duration;
              track.durationFormatted = formatDuration(yt.duration);
            }
          }
        })
      ),
      new Promise((resolve) => setTimeout(resolve, 3500)),
    ]);

    let topAlbums: Array<Record<string, unknown>> = [];
    if (appleAlbums.length > 0) {
      topAlbums = appleAlbums.slice(0, 12).map((alb, idx) => ({
        id: `am-album-${storefront}-${alb.id || idx}`,
        title: alb.name || 'Album',
        artist: alb.artistName || 'Various Artists',
        artistId: alb.artistId
          ? `it-artist-${alb.artistId}`
          : `am-artist-${encodeURIComponent((alb.artistName || 'artist').toLowerCase())}`,
        artworkUrl: (alb.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
        releaseDate: alb.releaseDate,
        releaseYear: alb.releaseDate ? alb.releaseDate.slice(0, 4) : undefined,
        genre: alb.genres?.[0]?.name,
        firstTrack:
          trendingTracks.find((t) =>
            t.artist.toLowerCase().includes((alb.artistName || '').toLowerCase())
          ) || trendingTracks[idx % Math.max(1, trendingTracks.length)],
      }));
    } else if (itAlbumsEntries.length > 0) {
      topAlbums = itAlbumsEntries.slice(0, 12).map((entry, idx) => {
        const entryId = entry.id?.attributes?.['im:id'] || String(idx + 1);
        const title = entry['im:name']?.label || 'Album';
        const artist = entry['im:artist']?.label || 'Various Artists';
        const imgs = entry['im:image'] || [];
        const rawArt = imgs[imgs.length - 1]?.label || imgs[0]?.label || '';
        return {
          id: `it-album-${storefront}-${entryId}`,
          title,
          artist,
          artistId: `am-artist-${encodeURIComponent(artist.toLowerCase())}`,
          artworkUrl: rawArt.replace(/\d+x\d+bb/, '600x600bb'),
          releaseDate: entry['im:releaseDate']?.label,
          releaseYear: entry['im:releaseDate']?.label ? entry['im:releaseDate'].label.slice(0, 4) : undefined,
          genre: entry.category?.attributes?.label,
          firstTrack:
            trendingTracks.find((t) => t.artist.toLowerCase().includes(artist.toLowerCase())) ||
            trendingTracks[idx % Math.max(1, trendingTracks.length)],
        };
      });
    } else if (isGlobal && (deezerChart?.albums?.data || []).length > 0) {
      topAlbums = (deezerChart?.albums?.data || []).slice(0, 12).map((alb) => ({
        id: `dz-album-${alb.id}`,
        title: alb.title,
        artist: alb.artist?.name || 'Various Artists',
        artistId: alb.artist?.id ? `dz-artist-${alb.artist.id}` : 'unknown-artist',
        artworkUrl: alb.cover_xl || alb.cover_big || alb.cover_medium || '',
        releaseYear: alb.release_date ? alb.release_date.slice(0, 4) : undefined,
        firstTrack: trendingTracks.find((t) => t.artistId === `dz-artist-${alb.artist?.id}`),
      }));
    } else {
      const regionalAlbumTerm = COUNTRY_FALLBACK_TERMS[rawCountry] || 'top album';
      const itAlbumSearch = await fetchJsonSafe<{ results?: ITunesResultRaw[] }>(
        `https://itunes.apple.com/search?term=${encodeURIComponent(regionalAlbumTerm)}&country=${storefront}&media=music&entity=album&limit=12`,
        undefined,
        5000
      );
      topAlbums = (itAlbumSearch?.results || []).slice(0, 12).map((alb, idx) => ({
        id: `it-album-${storefront}-${alb.collectionId || idx}`,
        title: alb.collectionName || 'Album',
        artist: alb.artistName || 'Various Artists',
        artistId: alb.artistId
          ? `it-artist-${alb.artistId}`
          : `am-artist-${encodeURIComponent((alb.artistName || 'artist').toLowerCase())}`,
        artworkUrl: (alb.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
        releaseDate: alb.releaseDate,
        releaseYear: alb.releaseDate ? alb.releaseDate.slice(0, 4) : undefined,
        genre: alb.primaryGenreName,
        firstTrack:
          trendingTracks.find((t) =>
            t.artist.toLowerCase().includes((alb.artistName || '').toLowerCase())
          ) || trendingTracks[idx % Math.max(1, trendingTracks.length)],
      }));

      if (topAlbums.length === 0) {
        const dzAlbumSearch = await fetchJsonSafe<{ data?: DeezerAlbumRaw[] }>(
          `https://api.deezer.com/search/album?q=${encodeURIComponent(regionalAlbumTerm)}&limit=12`,
          undefined,
          5000
        );
        topAlbums = (dzAlbumSearch?.data || []).slice(0, 12).map((alb, idx) => ({
          id: `dz-album-${alb.id}`,
          title: alb.title,
          artist: alb.artist?.name || 'Various Artists',
          artistId: alb.artist?.id ? `dz-artist-${alb.artist.id}` : 'unknown-artist',
          artworkUrl: alb.cover_xl || alb.cover_big || alb.cover_medium || '',
          releaseYear: alb.release_date ? alb.release_date.slice(0, 4) : undefined,
          firstTrack:
            trendingTracks.find((t) => t.artistId === `dz-artist-${alb.artist?.id}`) ||
            trendingTracks[idx % Math.max(1, trendingTracks.length)],
        }));
      }

      if (topAlbums.length === 0 && trendingTracks.length > 0) {
        topAlbums = trendingTracks.slice(0, 12).map((tr, idx) => ({
          id: tr.albumId || `chart-album-${rawCountry}-${idx}`,
          title: tr.album && tr.album !== 'Apple Music Charts' ? tr.album : `${tr.title} - Single`,
          artist: tr.artist,
          artistId: tr.artistId,
          artworkUrl: tr.artworkUrl,
          releaseYear: tr.releaseYear,
          genre: tr.genre,
          firstTrack: tr,
        }));
      }
    }

    const liveMixes = [
      {
        id: `mix-${rawCountry}-top`,
        mixNumber: 1,
        title: `${rawCountry === 'GLOBAL' ? 'Global' : rawCountry} Recommended`,
        artistsSubtitle: trendingTracks
          .slice(0, 3)
          .map((t) => t.artist)
          .join(', '),
        artworkUrl: trendingTracks[0]?.artworkUrl || '',
        tracks: trendingTracks.slice(0, 6),
        accentColor: '#e2e8f0',
      },
      {
        id: `mix-${rawCountry}-spotlight`,
        mixNumber: 2,
        title: `${rawCountry === 'GLOBAL' ? 'World' : rawCountry} Spotlight`,
        artistsSubtitle: trendingTracks
          .slice(3, 6)
          .map((t) => t.artist)
          .join(', '),
        artworkUrl: trendingTracks[3]?.artworkUrl || trendingTracks[0]?.artworkUrl || '',
        tracks: trendingTracks.slice(3, 9),
        accentColor: '#cbd5e1',
      },
      {
        id: `mix-${rawCountry}-midnight`,
        mixNumber: 3,
        title: 'Midnight Silver Rotation',
        artistsSubtitle: trendingTracks
          .slice(6, 9)
          .map((t) => t.artist)
          .join(', '),
        artworkUrl: trendingTracks[6]?.artworkUrl || trendingTracks[1]?.artworkUrl || '',
        tracks: trendingTracks.slice(6, 12),
        accentColor: '#94a3b8',
      },
      {
        id: `mix-${rawCountry}-discovery`,
        mixNumber: 4,
        title: 'Rising Hits Queue',
        artistsSubtitle: trendingTracks
          .slice(9, 12)
          .map((t) => t.artist)
          .join(', '),
        artworkUrl: trendingTracks[9]?.artworkUrl || trendingTracks[2]?.artworkUrl || '',
        tracks: trendingTracks.slice(9, 15),
        accentColor: '#e2e8f0',
      },
    ].filter((m) => m.tracks.length > 0);

    const payload = {
      country: rawCountry,
      trendingTracks,
      topAlbums,
      liveMixes,
    };
    if (trendingTracks.length > 0 && topAlbums.length > 0) {
      discoverCache.set(rawCountry, {
        expiresAtMs: Date.now() + 5 * 60 * 1000,
        payload,
      });
    }
    res.json(payload);
  });

  // 2. Smart Fitting Similar Track Suggestions (for Intelligent Random Queue & Autoplay)
  app.get('/api/similar', async (req: Request, res: Response) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 100) : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 100) : '';
    const genre = typeof req.query.genre === 'string' ? req.query.genre.trim().slice(0, 60) : '';

    if (!title && !artist) {
      res.json({ tracks: [] });
      return;
    }

    const searchQuery = [artist, genre || 'music'].filter(Boolean).join(' ');
    const [ytRelated, dzArtistSearch] = await Promise.all([
      searchYouTubeUnified(`${title} ${artist} mix radio`.trim(), 8),
      artist
        ? fetchJsonSafe<{ data?: DeezerTrackRaw[] }>(
            `https://api.deezer.com/search/track?q=${encodeURIComponent(searchQuery)}&limit=8`
          )
        : Promise.resolve(null),
    ]);

    const dzMapped = (dzArtistSearch?.data || [])
      .filter((t) => t.title.toLowerCase() !== title.toLowerCase())
      .map((t) => mapDeezerTrack(t));

    const ytMapped = ytRelated
      .filter((v) => !v.title.toLowerCase().includes(title.toLowerCase()))
      .map(mapYouTubeVideoToDto);

    const combined = [...ytMapped, ...dzMapped].slice(0, 10);
    res.json({ tracks: combined });
  });

  // 3. Live Full-Length YouTube Resolver (for Apple Music / Deezer / iTunes tracks + embed fallback)
  app.get('/api/youtube/resolve', async (req: Request, res: Response) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 100) : '';
    const durationHint = Number(req.query.duration) || 0;
    const excludeRaw = typeof req.query.exclude === 'string' ? req.query.exclude : '';
    const excludeIds = excludeRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);

    if (!title) {
      res.status(400).json({ ok: false, error: 'Missing track title' });
      return;
    }

    const yt = await resolveFullYouTubeMatch(title, artist, durationHint, excludeIds);
    if (!yt) {
      res.json({ ok: false });
      return;
    }

    res.json({
      ok: true,
      youtubeVideoId: yt.videoId,
      duration: yt.duration,
      durationFormatted: formatDuration(yt.duration),
      title: yt.title,
      artworkUrl: yt.artworkUrl,
    });
  });

  // Helper: normalize artist names for exact disambiguation
  const normalizeArtistName = (raw: string) =>
    raw
      .toLowerCase()
      .replace(/\s*-\s*topic$/i, '')
      .replace(/\(feat\..*?\)|\[feat\..*?\]|feat\..*$|ft\..*$/gi, '')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const artistSimilarityScore = (a: string, b: string) => {
    const na = normalizeArtistName(a);
    const nb = normalizeArtistName(b);
    if (!na || !nb) return 0;
    if (na === nb) return 100;
    if (na.includes(nb) || nb.includes(na)) return 82;
    const tokensA = new Set(na.split(' ').filter((w) => w.length > 1));
    const tokensB = new Set(nb.split(' ').filter((w) => w.length > 1));
    if (tokensA.size === 0 || tokensB.size === 0) return 0;
    let overlap = 0;
    for (const t of tokensA) if (tokensB.has(t)) overlap++;
    return overlap > 0 ? Math.round((overlap / Math.max(tokensA.size, tokensB.size)) * 75) : 0;
  };

  // 4. Live Multi-Source Search (Songs + Lyric Matches + Artists + Albums + Playlists)
  app.get('/api/youtube/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    if (!rawQuery) {
      res.json({ source: 'empty', results: [], lyricMatches: [], artists: [], albums: [], playlists: [] });
      return;
    }

    const searchPayload = await coalesceServerTask(
      `search:${rawQuery.toLowerCase()}`,
      async () => {
        type LrcSearchRow = {
          id: number;
          trackName?: string;
          artistName?: string;
          albumName?: string;
          duration?: number;
          syncedLyrics?: string | null;
          plainLyrics?: string | null;
        };

        const [ytVideosAll, dzTracksRes, dzArtistsRes, dzAlbumsRes, dzPlaylistsRes, lrcLyricSearch] =
          await Promise.all([
            searchYouTubeUnified(`${rawQuery} official audio`, 12),
            fetchJsonSafe<{ data?: DeezerTrackRaw[] }>(
              `https://api.deezer.com/search/track?q=${encodeURIComponent(rawQuery)}&limit=8`
            ),
            fetchJsonSafe<{
              data?: Array<{ id: number; name: string; nb_fan?: number; picture_xl?: string; picture_big?: string; picture_medium?: string }>;
            }>(`https://api.deezer.com/search/artist?q=${encodeURIComponent(rawQuery)}&limit=5`),
            fetchJsonSafe<{
              data?: Array<{
                id: number;
                title: string;
                cover_xl?: string;
                cover_big?: string;
                cover_medium?: string;
                nb_tracks?: number;
                artist?: { id: number; name: string };
              }>;
            }>(`https://api.deezer.com/search/album?q=${encodeURIComponent(rawQuery)}&limit=6`),
            fetchJsonSafe<{
              data?: Array<{
                id: number;
                title: string;
                nb_tracks?: number;
                picture_xl?: string;
                picture_big?: string;
                user?: { name?: string };
              }>;
            }>(`https://api.deezer.com/search/playlist?q=${encodeURIComponent(rawQuery)}&limit=5`),
            fetchJsonSafe<LrcSearchRow[]>(
              `https://lrclib.net/api/search?q=${encodeURIComponent(rawQuery)}`,
              { 'User-Agent': 'RaarkkMusic/2.0 (https://raarkk.app)' },
              3800
            ),
          ]);

        const strictYt = ytVideosAll.filter((v) => !isDisallowedYouTubeVariant(v.title, rawQuery));
        const ytVideosRaw = strictYt.length > 0 ? strictYt : ytVideosAll;

        const ytVideos = [...ytVideosRaw].sort(
          (a, b) => scoreYouTubeCandidate(b, rawQuery, '') - scoreYouTubeCandidate(a, rawQuery, '')
        );

        const dzList = dzTracksRes?.data || [];
        const bpmMap = dzList.length > 0 ? await enrichDeezerTrackBpms(dzList, 5) : new Map();
        const dzTracks = dzList.map((t) => mapDeezerTrack(t, bpmMap.get(t.id) ?? null));
        const ytResults = ytVideos.map(mapYouTubeVideoToDto);

    const enrichedYt = ytResults.map((yt) => {
      // Infer cleaner artist from "Artist - Song" YouTube title when available
      const dashParts = yt.title.split(' - ');
      const inferredArtist =
        dashParts.length >= 2 && dashParts[0].trim().length >= 2 && dashParts[0].trim().length <= 45
          ? dashParts[0].trim()
          : yt.artist;

      const match = dzTracks.find((dz) => {
        const titleHit =
          yt.title.toLowerCase().includes(dz.title.toLowerCase()) ||
          dz.title.toLowerCase().includes(yt.title.toLowerCase().split('(')[0].trim());
        const artistHit =
          artistSimilarityScore(yt.artist, dz.artist) >= 45 ||
          artistSimilarityScore(inferredArtist, dz.artist) >= 45;
        return titleHit && artistHit;
      });

      const resolvedArtist = match?.artist || yt.artist;
      const resolvedArtistId =
        match?.artistId || `yt-artist-${encodeURIComponent(resolvedArtist.toLowerCase())}`;

      return {
        ...yt,
        artist: resolvedArtist,
        artistId: resolvedArtistId,
        bpm: match?.bpm ?? null,
        streamUrl: match?.streamUrl,
        artworkUrl: match?.artworkUrl || yt.artworkUrl,
      };
    });

    const enrichedDz = dzTracks.map((dz) => {
      const ytMatch = ytVideos.find(
        (y) =>
          (y.title.toLowerCase().includes(dz.title.toLowerCase().split('(')[0].trim()) ||
            dz.title.toLowerCase().includes(y.title.toLowerCase().split('-').pop()?.trim() || '')) &&
          artistSimilarityScore(y.artist, dz.artist) >= 40
      );
      return ytMatch
        ? {
            ...dz,
            youtubeVideoId: ytMatch.videoId,
            duration: ytMatch.duration || dz.duration,
            durationFormatted: formatDuration(ytMatch.duration || dz.duration),
            ...(ytMatch.viewCount
              ? { viewCount: ytMatch.viewCount, viewCountFormatted: ytMatch.viewCountFormatted }
              : {}),
          }
        : dz;
    });

    // Build Lyric Matches from LRCLIB plain/synced lyrics lines
    const queryWords = rawQuery
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    const seenLyricKeys = new Set<string>();
    const lyricMatches: LiveTrackDto[] = [];

    for (const rec of lrcLyricSearch || []) {
      const trackName = (rec.trackName || '').trim();
      const artistName = (rec.artistName || '').trim();
      if (!trackName || !artistName) continue;
      const dedupeKey = `${trackName.toLowerCase()}::${artistName.toLowerCase()}`;
      if (seenLyricKeys.has(dedupeKey)) continue;

      const rawText = (rec.plainLyrics || rec.syncedLyrics || '')
        .replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, '')
        .replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, '')
        .replace(/\{\d{1,3}:\d{2}(?:[.:]\d{1,3})?\}/g, '');
      const textLines = rawText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 2);

      const matchedLine =
        textLines.find((line) => {
          const lower = line.toLowerCase();
          return queryWords.length > 0 && queryWords.some((qw) => lower.includes(qw));
        }) || textLines[0];

      if (!matchedLine) continue;
      seenLyricKeys.add(dedupeKey);

      const existingDz = [...enrichedDz, ...enrichedYt].find(
        (t) =>
          t.title.toLowerCase().includes(trackName.toLowerCase()) &&
          artistSimilarityScore(t.artist, artistName) >= 50
      );

      if (existingDz) {
        existingDz.lyricSnippet = matchedLine;
        lyricMatches.push({ ...existingDz, lyricSnippet: matchedLine });
      } else {
        const colors = pickSeededColor(`lrc-${rec.id}-${trackName}`);
        const dur = Math.round(rec.duration || 195);
        lyricMatches.push({
          id: `lrc-${rec.id}`,
          source: 'youtube',
          title: trackName,
          artist: artistName,
          artistId: `am-artist-${encodeURIComponent(artistName.toLowerCase())}`,
          album: rec.albumName || 'Lyrics Match',
          duration: dur,
          durationFormatted: formatDuration(dur),
          artworkUrl: enrichedDz[0]?.artworkUrl || enrichedYt[0]?.artworkUrl || '',
          artworkAlt: `${trackName} by ${artistName}`,
          bpm: null,
          dominantColor: colors.dominant,
          secondaryColor: colors.secondary,
          lyricSnippet: matchedLine,
        });
      }
      if (lyricMatches.length >= 6) break;
    }

    // Resolve artwork, YouTube ID & viewCount for top 3 standalone lyricMatches
    await Promise.race([
      Promise.allSettled(
        lyricMatches
          .filter((m) => !m.youtubeVideoId)
          .slice(0, 3)
          .map(async (m) => {
            const yt = await resolveFullYouTubeMatch(m.title, m.artist, m.duration);
            if (yt) {
              m.youtubeVideoId = yt.videoId;
              m.artworkUrl = yt.artworkUrl || m.artworkUrl;
              if (yt.viewCount) {
                m.viewCount = yt.viewCount;
                m.viewCountFormatted = yt.viewCountFormatted;
              }
            }
          })
      ),
      new Promise((resolve) => setTimeout(resolve, 2200)),
    ]);

    const artists = (dzArtistsRes?.data || []).map((a) => ({
      id: `dz-artist-${a.id}`,
      name: a.name,
      artworkUrl: a.picture_xl || a.picture_big || a.picture_medium || '',
      followers: a.nb_fan || 0,
      verified: (a.nb_fan || 0) >= 25000,
    }));

    const albums = (dzAlbumsRes?.data || []).map((alb) => ({
      id: `dz-album-${alb.id}`,
      title: alb.title,
      artist: alb.artist?.name || rawQuery,
      artistId: alb.artist?.id ? `dz-artist-${alb.artist.id}` : artists[0]?.id || 'unknown-artist',
      artworkUrl: alb.cover_xl || alb.cover_big || alb.cover_medium || '',
      trackCount: alb.nb_tracks || 0,
      firstTrack: enrichedYt[0] || enrichedDz[0],
    }));

    const playlists = (dzPlaylistsRes?.data || []).map((pl) => ({
      id: `dz-pl-${pl.id}`,
      title: pl.title,
      ownerName: pl.user?.name || 'Community',
      artworkUrl: pl.picture_xl || pl.picture_big || '',
      trackCount: pl.nb_tracks || 0,
      firstTrack: enrichedYt[0] || enrichedDz[0],
    }));

    // Deduplicate & sort song results descending from Most Views -> Least Views within query relevance tier
    const seenTrackKeys = new Set<string>();
    const combinedRaw: LiveTrackDto[] = [];
    for (const item of [...enrichedYt, ...enrichedDz]) {
      const vidKey = item.youtubeVideoId ? `vid:${item.youtubeVideoId}` : '';
      const nameKey = `na:${item.title.toLowerCase().split('(')[0].trim()}::${normalizeArtistName(item.artist)}`;
      if ((vidKey && seenTrackKeys.has(vidKey)) || seenTrackKeys.has(nameKey)) continue;
      if (vidKey) seenTrackKeys.add(vidKey);
      seenTrackKeys.add(nameKey);
      combinedRaw.push(item);
    }

    const qTokens = rawQuery.toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
    const relevanceTier = (t: LiveTrackDto) => {
      if (qTokens.length === 0) return 1;
      const hay = `${t.title} ${t.artist}`.toLowerCase();
      const hits = qTokens.filter((tok) => hay.includes(tok)).length;
      if (hits === qTokens.length) return 2;
      if (hits > 0) return 1;
      return 0;
    };

    const combined = [...combinedRaw].sort((a, b) => {
      const ta = relevanceTier(a);
      const tb = relevanceTier(b);
      if (ta !== tb) return tb - ta;
      const va = a.viewCount || 0;
      const vb = b.viewCount || 0;
      if (va !== vb) return vb - va;
      return (b.youtubeVideoId ? 1 : 0) - (a.youtubeVideoId ? 1 : 0);
    });

    const sourceLabel =
      enrichedYt.length > 0 || lyricMatches.length > 0
        ? 'youtube_api'
        : enrichedDz.length > 0
        ? 'deezer_live'
        : 'empty';

        return {
          source: sourceLabel,
          results: combined.slice(0, 18),
          lyricMatches,
          artists,
          albums,
          playlists,
        };
      },
      5 * 60 * 1000
    );

    res.json(searchPayload);
  });

  // 5. Real YouTube Data API v3 Details (Exact Video ID, snippet + statistics + contentDetails, Quota Protection & Single-Flight Dedup)
  interface CachedYtDetails {
    videoTitle?: string;
    channelTitle?: string;
    description: string;
    thumbnailUrl?: string;
    publishedAt?: string;
    youtubeViews?: number;
    youtubeViewsFormatted?: string;
    youtubeLikes?: number;
    youtubeLikesFormatted?: string;
    youtubeDurationSec?: number;
    youtubeDurationFormatted?: string;
    fetchedAt: string;
    cachedAtMs: number;
  }
  const ytDetailsCache = new Map<string, CachedYtDetails>();
  const YT_DETAILS_TTL_MS = 15 * 60 * 1000;
  let ytQuotaBackoffUntilMs = 0;

  async function fetchYouTubeVideoDetailsCached(
    videoId: string,
    forceRefresh = false
  ): Promise<{
    details: CachedYtDetails | null;
    ytApiStatus: 'ok' | 'missing_key' | 'quota_exceeded' | 'not_found' | 'error';
    ytErrorMessage?: string;
  }> {
    const cached = ytDetailsCache.get(videoId);
    const now = Date.now();
    if (cached && !forceRefresh && now - cached.cachedAtMs < YT_DETAILS_TTL_MS) {
      return { details: cached, ytApiStatus: 'ok' };
    }

    const apiKey = process.env.YOUTUBE_DATA_API_KEY;
    const hasYouTubeKey = Boolean(apiKey && apiKey !== 'MY_YOUTUBE_DATA_API_KEY');
    if (!hasYouTubeKey || !apiKey) {
      return {
        details: cached || null,
        ytApiStatus: 'missing_key',
        ytErrorMessage: 'YouTube Data API v3 key is not configured on the server.',
      };
    }

    if (now < ytQuotaBackoffUntilMs) {
      return {
        details: cached || null,
        ytApiStatus: 'quota_exceeded',
        ytErrorMessage: 'YouTube Data API v3 quota limit reached. Showing last cached statistics.',
      };
    }

    return coalesceServerTask(`yt-video-v3:${videoId}`, async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5500);
        const apiUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${encodeURIComponent(
          videoId
        )}&key=${encodeURIComponent(apiKey)}`;
        const apiResp = await fetch(apiUrl, { signal: controller.signal });
        clearTimeout(timer);

        const apiJson = (await apiResp.json().catch(() => ({}))) as {
          error?: {
            code?: number;
            message?: string;
            errors?: Array<{ reason?: string; message?: string }>;
          };
          items?: Array<{
            id?: string;
            snippet?: {
              title?: string;
              description?: string;
              channelTitle?: string;
              publishedAt?: string;
              thumbnails?: {
                maxres?: { url?: string };
                standard?: { url?: string };
                high?: { url?: string };
                medium?: { url?: string };
                default?: { url?: string };
              };
            };
            statistics?: {
              viewCount?: string;
              likeCount?: string;
            };
            contentDetails?: {
              duration?: string;
            };
          }>;
        };

        if (!apiResp.ok) {
          const reason = apiJson?.error?.errors?.[0]?.reason || '';
          const isQuota =
            apiResp.status === 403 ||
            apiResp.status === 429 ||
            /quotaExceeded|dailyLimitExceeded|rateLimitExceeded/i.test(reason);
          if (isQuota) {
            ytQuotaBackoffUntilMs = Date.now() + 5 * 60 * 1000;
          }
          return {
            details: cached || null,
            ytApiStatus: isQuota ? ('quota_exceeded' as const) : ('error' as const),
            ytErrorMessage: isQuota
              ? 'YouTube Data API v3 quota exceeded. Using last available details.'
              : apiJson?.error?.message || `YouTube API returned HTTP ${apiResp.status}`,
          };
        }

        const item = apiJson?.items?.[0];
        if (!item) {
          return {
            details: null,
            ytApiStatus: 'not_found' as const,
            ytErrorMessage: `No YouTube video details returned for ID "${videoId}".`,
          };
        }

        const videoTitle = (item.snippet?.title || '').trim() || undefined;
        const channelTitle = item.snippet?.channelTitle?.replace(/ - Topic$/i, '').trim() || undefined;
        const description = (item.snippet?.description || '').slice(0, 4000);
        const thumbs = item.snippet?.thumbnails;
        const thumbnailUrl =
          thumbs?.maxres?.url ||
          thumbs?.standard?.url ||
          thumbs?.high?.url ||
          thumbs?.medium?.url ||
          thumbs?.default?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
        const publishedAt = item.snippet?.publishedAt ? item.snippet.publishedAt.slice(0, 10) : undefined;

        const vc = Number(item.statistics?.viewCount);
        const youtubeViews = Number.isFinite(vc) && vc >= 0 ? vc : undefined;
        const lc = Number(item.statistics?.likeCount);
        const youtubeLikes = Number.isFinite(lc) && lc >= 0 ? lc : undefined;

        const durSec = item.contentDetails?.duration ? parseIsoDuration(item.contentDetails.duration) : 0;
        const youtubeDurationSec = durSec > 0 ? durSec : undefined;
        const youtubeDurationFormatted = youtubeDurationSec ? formatDuration(youtubeDurationSec) : undefined;
        const fetchedAt = new Date().toISOString();

        const freshDetails: CachedYtDetails = {
          videoTitle,
          channelTitle,
          description,
          thumbnailUrl,
          publishedAt,
          youtubeViews,
          youtubeViewsFormatted:
            typeof youtubeViews === 'number' ? formatCompactCount(youtubeViews) || String(youtubeViews) : undefined,
          youtubeLikes,
          youtubeLikesFormatted:
            typeof youtubeLikes === 'number' ? formatCompactCount(youtubeLikes) || String(youtubeLikes) : undefined,
          youtubeDurationSec,
          youtubeDurationFormatted,
          fetchedAt,
          cachedAtMs: Date.now(),
        };

        if (ytDetailsCache.size >= 300) {
          const oldest = ytDetailsCache.keys().next().value;
          if (oldest) ytDetailsCache.delete(oldest);
        }
        ytDetailsCache.set(videoId, freshDetails);

        return { details: freshDetails, ytApiStatus: 'ok' as const };
      } catch {
        return {
          details: cached || null,
          ytApiStatus: 'error' as const,
          ytErrorMessage: 'Network error contacting YouTube Data API v3.',
        };
      }
    });
  }

  // Exact YouTube Video endpoint for /music/:videoId
  app.get('/api/youtube/video/:videoId', async (req: Request, res: Response) => {
    const rawParam = String(req.params.videoId || '').trim();
    const cleanedId = rawParam.startsWith('yt-') ? rawParam.slice(3) : rawParam;
    if (!/^[a-zA-Z0-9_-]{6,20}$/.test(cleanedId)) {
      res.status(400).json({ ok: false, error: 'Invalid YouTube Video ID format.' });
      return;
    }

    const forceRefresh = req.query.refresh === '1';
    const { details, ytApiStatus, ytErrorMessage } = await fetchYouTubeVideoDetailsCached(cleanedId, forceRefresh);

    // OEmbed fallback only for display title/author when API key is unavailable/throttled
    let fallbackTitle = details?.videoTitle || '';
    let fallbackArtist = details?.channelTitle || '';
    let fallbackThumb = details?.thumbnailUrl || `https://i.ytimg.com/vi/${cleanedId}/hqdefault.jpg`;

    if (!fallbackTitle) {
      const oembed = await fetchJsonSafe<{ title?: string; author_name?: string; thumbnail_url?: string }>(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${cleanedId}`)}&format=json`,
        undefined,
        4000
      );
      if (oembed?.title) fallbackTitle = oembed.title;
      if (oembed?.author_name) fallbackArtist = oembed.author_name.replace(/ - Topic$/i, '').trim();
      if (oembed?.thumbnail_url) fallbackThumb = oembed.thumbnail_url;
    }

    if (!fallbackTitle && ytApiStatus === 'not_found') {
      res.status(404).json({ ok: false, error: ytErrorMessage || 'YouTube video not found.' });
      return;
    }

    const rawTitle = (fallbackTitle || `YouTube Track (${cleanedId})`)
      .replace(/\s*\(official.*?\)|\[official.*?\]/gi, '')
      .trim();
    const dashIdx = rawTitle.indexOf(' - ');
    const inferredArtist =
      fallbackArtist ||
      (dashIdx > 1 && dashIdx < 42 ? rawTitle.slice(0, dashIdx).trim() : 'YouTube Music');
    const inferredTitle =
      !fallbackArtist && dashIdx > 1 && dashIdx < 42
        ? rawTitle.slice(dashIdx + 3).trim()
        : fallbackTitle || rawTitle;

    const dur = details?.youtubeDurationSec || 210;
    const colors = pickSeededColor(`yt-${cleanedId}-${inferredTitle}`);
    const trackId = `yt-${cleanedId}`;
    const reactions = raarkkStore.trackReactions[trackId] || { likes: 0, dislikes: 0 };

    const track: LiveTrackDto = {
      id: trackId,
      source: 'youtube',
      youtubeVideoId: cleanedId,
      title: inferredTitle,
      artist: inferredArtist,
      artistId: `yt-artist-${encodeURIComponent(inferredArtist.toLowerCase())}`,
      album: 'YouTube Music',
      duration: dur,
      durationFormatted: details?.youtubeDurationFormatted || formatDuration(dur),
      artworkUrl: fallbackThumb,
      artworkAlt: `${inferredTitle} by ${inferredArtist}`,
      bpm: null,
      dominantColor: colors.dominant,
      secondaryColor: colors.secondary,
      releaseYear: details?.publishedAt ? details.publishedAt.slice(0, 4) : undefined,
      description: details?.description || '',
      likesCount: reactions.likes,
      dislikesCount: reactions.dislikes,
      viewCount: details?.youtubeViews,
      viewCountFormatted: details?.youtubeViewsFormatted,
      youtubeViews: details?.youtubeViews,
      youtubeViewsFormatted: details?.youtubeViewsFormatted,
      youtubeLikes: details?.youtubeLikes,
      youtubeLikesFormatted: details?.youtubeLikesFormatted,
      channelTitle: details?.channelTitle,
      publishedAt: details?.publishedAt,
    };

    res.json({
      ok: true,
      ytApiStatus,
      ytErrorMessage,
      track,
    });
  });

  app.get('/api/track/details', async (req: Request, res: Response) => {
    const trackId = typeof req.query.id === 'string' ? req.query.id.trim().slice(0, 128) : '';
    const rawVideoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim().slice(0, 32) : '';
    const derivedYtId = !rawVideoId && trackId.startsWith('yt-') ? trackId.slice(3).trim() : '';
    const candidateVideoId = rawVideoId || derivedYtId;
    const videoId = /^[a-zA-Z0-9_-]{6,20}$/.test(candidateVideoId) ? candidateVideoId : '';
    const forceRefresh = req.query.refresh === '1';

    const reactions = (trackId && raarkkStore.trackReactions[trackId]) || { likes: 0, dislikes: 0 };

    if (!videoId) {
      res.json({
        trackId,
        youtubeVideoId: undefined,
        likesCount: reactions.likes,
        dislikesCount: reactions.dislikes,
        description: '',
        ytApiStatus: 'no_video_id',
        ytErrorMessage: 'This track does not have an associated YouTube Video ID.',
        fetchedAt: new Date().toISOString(),
      });
      return;
    }

    const { details, ytApiStatus, ytErrorMessage } = await fetchYouTubeVideoDetailsCached(videoId, forceRefresh);

    res.json({
      trackId,
      youtubeVideoId: videoId,
      likesCount: reactions.likes,
      dislikesCount: reactions.dislikes,
      ...(details
        ? {
            videoTitle: details.videoTitle,
            channelTitle: details.channelTitle,
            description: details.description,
            thumbnailUrl: details.thumbnailUrl,
            publishedAt: details.publishedAt,
            youtubeViews: details.youtubeViews,
            youtubeViewsFormatted: details.youtubeViewsFormatted,
            youtubeLikes: details.youtubeLikes,
            youtubeLikesFormatted: details.youtubeLikesFormatted,
            youtubeDurationSec: details.youtubeDurationSec,
            youtubeDurationFormatted: details.youtubeDurationFormatted,
            fetchedAt: details.fetchedAt,
          }
        : { description: '', fetchedAt: new Date().toISOString() }),
      ytApiStatus,
      ...(ytErrorMessage ? { ytErrorMessage } : {}),
    });
  });

  app.post('/api/track/reaction', (req: Request, res: Response) => {
    const trackId = typeof req.body?.trackId === 'string' ? req.body.trackId.slice(0, 128) : '';
    const prevAction = req.body?.prevAction === 'like' || req.body?.prevAction === 'dislike' ? req.body.prevAction : null;
    const nextAction = req.body?.nextAction === 'like' || req.body?.nextAction === 'dislike' ? req.body.nextAction : null;

    if (!trackId) {
      res.status(400).json({ ok: false, error: 'Missing trackId' });
      return;
    }

    const current = raarkkStore.trackReactions[trackId] || { likes: 0, dislikes: 0 };
    if (prevAction === 'like') current.likes = Math.max(0, current.likes - 1);
    if (prevAction === 'dislike') current.dislikes = Math.max(0, current.dislikes - 1);
    if (nextAction === 'like') current.likes += 1;
    if (nextAction === 'dislike') current.dislikes += 1;

    raarkkStore.trackReactions[trackId] = current;
    scheduleStoreSave();
    res.json({ ok: true, likesCount: current.likes, dislikesCount: current.dislikes });
  });

  app.get('/api/track/:id', async (req: Request, res: Response) => {
    const rawId = typeof req.params.id === 'string' ? req.params.id.slice(0, 80) : '';
    const dzMatch = rawId.match(/^dz-(\d+)$/);
    if (!dzMatch) {
      res.json({ bpm: null });
      return;
    }
    const detail = await fetchJsonSafe<DeezerTrackRaw>(`https://api.deezer.com/track/${dzMatch[1]}`);
    if (!detail) {
      res.json({ bpm: null });
      return;
    }
    res.json({
      bpm: typeof detail.bpm === 'number' && detail.bpm > 0 ? Math.round(detail.bpm) : null,
      preview: detail.preview || null,
      duration: detail.duration || null,
    });
  });

  // 6. Live Artist Profile (Verified Name Disambiguation, Slug Support, Bio, Monthly Audience, Albums + Singles)
  app.get('/api/artist/:id', async (req: Request, res: Response) => {
    const rawParam = decodeURIComponent(typeof req.params.id === 'string' ? req.params.id.slice(0, 120) : '').trim();
    const embeddedSplit = rawParam.lastIndexOf('--');
    const rawId = embeddedSplit > 0 ? rawParam.slice(embeddedSplit + 2) : rawParam;
    const rawSlugPart = embeddedSplit > 0 ? rawParam.slice(0, embeddedSplit) : rawParam;

    const explicitNameQuery =
      typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 80) : '';

    // Derive fallback search name when navigated directly via /artist/:artistSlug
    let derivedNameFromParam = '';
    if (rawId.startsWith('yt-artist-') || rawId.startsWith('am-artist-')) {
      derivedNameFromParam = decodeURIComponent(rawId.replace(/^(yt-artist-|am-artist-)/i, ''));
    } else if (!/^(dz-artist-|it-artist-)\d+$/i.test(rawId)) {
      derivedNameFromParam = rawSlugPart.replace(/-/g, ' ').trim();
    }
    const artistNameQuery = explicitNameQuery || derivedNameFromParam;

    const cacheKey = `artist:${rawId.toLowerCase()}::${artistNameQuery.toLowerCase()}`;
    const artistPayload = await coalesceServerTask(
      cacheKey,
      async () => {
        let deezerArtistId: string | null = null;
        const dzMatch = rawId.match(/^dz-artist-(\d+)$/);
        if (dzMatch) {
          const candidateInfo = await fetchJsonSafe<{ id: number; name: string }>(
            `https://api.deezer.com/artist/${dzMatch[1]}`
          );
          if (candidateInfo) {
            if (!explicitNameQuery || artistSimilarityScore(candidateInfo.name, explicitNameQuery) >= 42) {
              deezerArtistId = String(candidateInfo.id);
            }
          }
        }

        if (!deezerArtistId && artistNameQuery) {
          const cleanName = artistNameQuery.replace(/\s*-\s*topic$/i, '').trim();
          const searchRes = await fetchJsonSafe<{
            data?: Array<{ id: number; name: string; nb_fan?: number }>;
          }>(`https://api.deezer.com/search/artist?q=${encodeURIComponent(cleanName)}&limit=8`);

          const bestArtist = (searchRes?.data || [])
            .map((cand) => ({
              cand,
              score: artistSimilarityScore(cand.name, cleanName),
            }))
            .filter((x) => x.score >= 42)
            .sort((a, b) => {
              if (b.score !== a.score) return b.score - a.score;
              return (b.cand.nb_fan || 0) - (a.cand.nb_fan || 0);
            })[0]?.cand;

          if (bestArtist?.id) {
            deezerArtistId = String(bestArtist.id);
          }
        }

        if (deezerArtistId) {
          const [artistInfo, topRes, albumsRes] = await Promise.all([
            fetchJsonSafe<{
              id: number;
              name: string;
              nb_fan?: number;
              nb_album?: number;
              picture_xl?: string;
              picture_big?: string;
              picture_medium?: string;
            }>(`https://api.deezer.com/artist/${deezerArtistId}`),
            fetchJsonSafe<{ data?: DeezerTrackRaw[] }>(
              `https://api.deezer.com/artist/${deezerArtistId}/top?limit=15`
            ),
            fetchJsonSafe<{ data?: DeezerAlbumRaw[] }>(
              `https://api.deezer.com/artist/${deezerArtistId}/albums?limit=24`
            ),
          ]);

          if (artistInfo) {
            const wikiSummary = await fetchJsonSafe<{ extract?: string }>(
              `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(artistInfo.name)}`,
              { 'User-Agent': 'RaarkkMusic/1.0' },
              2400
            );

            const rawTop = topRes?.data || [];
            const bpmMap = rawTop.length > 0 ? await enrichDeezerTrackBpms(rawTop, 8) : new Map();
            const topTracks = rawTop.map((t) => mapDeezerTrack(t, bpmMap.get(t.id) ?? null));

            await Promise.race([
              Promise.allSettled(
                topTracks.slice(0, 5).map(async (t) => {
                  const yt = await resolveFullYouTubeMatch(t.title, t.artist, t.duration);
                  if (yt) {
                    t.youtubeVideoId = yt.videoId;
                    if (yt.duration >= 55) {
                      t.duration = yt.duration;
                      t.durationFormatted = formatDuration(yt.duration);
                    }
                  }
                })
              ),
              new Promise((resolve) => setTimeout(resolve, 2500)),
            ]);

            const allReleases = (albumsRes?.data || []).map((a) => {
              const year = a.release_date ? a.release_date.slice(0, 4) : '';
              const isSingle = a.record_type === 'single' || (a.nb_tracks !== undefined && a.nb_tracks <= 3);
              return {
                id: `dz-album-${a.id}`,
                slug: `${toServerSlug(a.title)}--dz-album-${a.id}`,
                title: a.title,
                artist: artistInfo.name,
                artistId: `dz-artist-${artistInfo.id}`,
                artworkUrl: a.cover_xl || a.cover_big || a.cover_medium || '',
                releaseDate: a.release_date,
                releaseYear: year || undefined,
                isSingle,
                trackCount: a.nb_tracks,
                firstTrack: topTracks[0],
              };
            });

            const albums = allReleases.filter((r) => !r.isSingle);
            const singles = allReleases.filter((r) => r.isSingle);

            const followers = Number(artistInfo.nb_fan || 0);
            const audienceNum =
              followers >= 1000000
                ? `${(followers / 1000000).toFixed(1)}M monthly audience`
                : followers >= 1000
                ? `${(followers / 1000).toFixed(1)}K monthly audience`
                : `${followers.toLocaleString()} listeners`;

            const bioText =
              wikiSummary?.extract ||
              `${artistInfo.name} — Verified catalog featuring ${albums.length || artistInfo.nb_album || 0} albums and ${topTracks.length} trending live tracks on Raarkk.`;

            return {
              id: `dz-artist-${artistInfo.id}`,
              slug: `${toServerSlug(artistInfo.name)}--dz-artist-${artistInfo.id}`,
              name: artistInfo.name,
              verified: followers >= 25000,
              followers,
              followersFormatted: followers.toLocaleString(),
              monthlyAudience: audienceNum,
              bio: bioText,
              albumCount: artistInfo.nb_album || allReleases.length,
              avatarUrl: artistInfo.picture_xl || artistInfo.picture_big || artistInfo.picture_medium || '',
              heroImage: topTracks[0]?.artworkUrl || artistInfo.picture_xl || artistInfo.picture_big || '',
              source: 'deezer',
              topTracks,
              albums: albums.length > 0 ? albums : allReleases,
              singles,
            };
          }
        }

        if (artistNameQuery) {
          const itRes = await fetchJsonSafe<{ results?: ITunesResultRaw[] }>(
            `https://itunes.apple.com/search?term=${encodeURIComponent(artistNameQuery)}&media=music&entity=song&limit=12`
          );
          const tracks = (itRes?.results || [])
            .map(mapITunesTrack)
            .filter((x): x is LiveTrackDto => Boolean(x));
          if (tracks.length > 0) {
            return {
              id: rawId || `it-artist-${encodeURIComponent(artistNameQuery)}`,
              slug: toServerSlug(tracks[0].artist),
              name: tracks[0].artist,
              verified: true,
              followers: 0,
              followersFormatted: 'Live Catalog',
              monthlyAudience: 'Live Catalog',
              bio: `${tracks[0].artist} catalog streamed live on Raarkk.`,
              albumCount: tracks.length,
              avatarUrl: tracks[0].artworkUrl,
              heroImage: tracks[0].artworkUrl,
              source: 'itunes',
              topTracks: tracks,
              albums: [],
              singles: [],
            };
          }
        }
        return null;
      },
      10 * 60 * 1000
    );

    if (!artistPayload) {
      res.status(404).json({ error: 'Artist not found' });
      return;
    }
    res.json(artistPayload);
  });

  // 6b. Dynamic Album Page Endpoint (/api/album/:slugOrId)
  app.get('/api/album/:slugOrId', async (req: Request, res: Response) => {
    const rawParam = decodeURIComponent(String(req.params.slugOrId || '')).trim().slice(0, 140);
    if (!rawParam) {
      res.status(400).json({ error: 'Missing album slug or ID' });
      return;
    }

    const sepIdx = rawParam.lastIndexOf('--');
    const embeddedId = sepIdx > 0 ? rawParam.slice(sepIdx + 2) : rawParam;
    const slugText = (sepIdx > 0 ? rawParam.slice(0, sepIdx) : rawParam).replace(/-/g, ' ').trim();
    const hintTitle = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 100) : '';
    const hintArtist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 80) : '';

    const cacheKey = `album:${embeddedId.toLowerCase()}::${slugText.toLowerCase()}`;
    const payload = await coalesceServerTask(
      cacheKey,
      async () => {
        let dzAlbumId: string | null = null;
        const dzMatch = embeddedId.match(/^dz-album-(\d+)$/i);
        if (dzMatch) dzAlbumId = dzMatch[1];

        // If it-album-storefront-12345 or am-album-storefront-12345, check iTunes Lookup API
        const itOrAmMatch = embeddedId.match(/^(?:it|am)-album-(?:[a-z]{2}-)?(\d+)$/i);
        if (!dzAlbumId && itOrAmMatch) {
          const itAlbumLookup = await fetchJsonSafe<{
            results?: Array<ITunesResultRaw & { wrapperType?: string; collectionType?: string; trackCount?: number; copyright?: string }>;
          }>(`https://itunes.apple.com/lookup?id=${itOrAmMatch[1]}&entity=song&limit=40`);
          const colMeta = (itAlbumLookup?.results || []).find((r) => r.wrapperType === 'collection');
          const songRows = (itAlbumLookup?.results || []).filter((r) => r.wrapperType === 'track');
          if (colMeta && songRows.length > 0) {
            const tracks = songRows.map(mapITunesTrack).filter((x): x is LiveTrackDto => Boolean(x));
            await Promise.race([
              Promise.allSettled(
                tracks.slice(0, 6).map(async (t) => {
                  const yt = await resolveFullYouTubeMatch(t.title, t.artist, t.duration);
                  if (yt) {
                    t.youtubeVideoId = yt.videoId;
                    if (yt.duration >= 55) {
                      t.duration = yt.duration;
                      t.durationFormatted = formatDuration(yt.duration);
                    }
                  }
                })
              ),
              new Promise((resolve) => setTimeout(resolve, 2600)),
            ]);
            return {
              id: embeddedId,
              slug: `${toServerSlug(colMeta.collectionName || slugText)}--${embeddedId}`,
              title: colMeta.collectionName || hintTitle || slugText,
              artist: colMeta.artistName || hintArtist || tracks[0]?.artist || 'Artist',
              artistId: colMeta.artistId ? `it-artist-${colMeta.artistId}` : tracks[0]?.artistId || 'unknown-artist',
              artworkUrl: (colMeta.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
              releaseDate: colMeta.releaseDate ? colMeta.releaseDate.slice(0, 10) : undefined,
              releaseYear: colMeta.releaseDate ? colMeta.releaseDate.slice(0, 4) : undefined,
              genre: colMeta.primaryGenreName || tracks[0]?.genre,
              description: `${colMeta.collectionName || 'Album'} by ${colMeta.artistName || 'Artist'} — ${tracks.length} full-length tracks.`,
              trackCount: tracks.length,
              tracks,
            };
          }
        }

        if (!dzAlbumId) {
          const searchTerm = [hintTitle || slugText, hintArtist].filter(Boolean).join(' ').trim();
          if (searchTerm) {
            const dzSearch = await fetchJsonSafe<{ data?: DeezerAlbumRaw[] }>(
              `https://api.deezer.com/search/album?q=${encodeURIComponent(searchTerm)}&limit=5`
            );
            const firstAlb = dzSearch?.data?.[0];
            if (firstAlb?.id) dzAlbumId = String(firstAlb.id);
          }
        }

        if (dzAlbumId) {
          const dzAlbum = await fetchJsonSafe<{
            id: number;
            title: string;
            cover_xl?: string;
            cover_big?: string;
            cover_medium?: string;
            release_date?: string;
            nb_tracks?: number;
            label?: string;
            genres?: { data?: Array<{ name?: string }> };
            artist?: { id: number; name: string };
            tracks?: { data?: DeezerTrackRaw[] };
          }>(`https://api.deezer.com/album/${dzAlbumId}`);

          if (dzAlbum?.title) {
            const albArt = dzAlbum.cover_xl || dzAlbum.cover_big || dzAlbum.cover_medium || '';
            const rawTracks = (dzAlbum.tracks?.data || []).map((t) => ({
              ...t,
              album: t.album || {
                id: dzAlbum.id,
                title: dzAlbum.title,
                cover_xl: dzAlbum.cover_xl,
                cover_big: dzAlbum.cover_big,
                cover_medium: dzAlbum.cover_medium,
              },
              artist: t.artist || dzAlbum.artist,
            }));
            const bpmMap = rawTracks.length > 0 ? await enrichDeezerTrackBpms(rawTracks, 6) : new Map();
            const tracks = rawTracks.map((t) => ({
              ...mapDeezerTrack(t, bpmMap.get(t.id) ?? null),
              artworkUrl: albArt || mapDeezerTrack(t).artworkUrl,
            }));

            await Promise.race([
              Promise.allSettled(
                tracks.slice(0, 6).map(async (t) => {
                  const yt = await resolveFullYouTubeMatch(t.title, t.artist, t.duration);
                  if (yt) {
                    t.youtubeVideoId = yt.videoId;
                    if (yt.duration >= 55) {
                      t.duration = yt.duration;
                      t.durationFormatted = formatDuration(yt.duration);
                    }
                  }
                })
              ),
              new Promise((resolve) => setTimeout(resolve, 2600)),
            ]);

            const genreName = dzAlbum.genres?.data?.[0]?.name || undefined;
            return {
              id: `dz-album-${dzAlbum.id}`,
              slug: `${toServerSlug(dzAlbum.title)}--dz-album-${dzAlbum.id}`,
              title: dzAlbum.title,
              artist: dzAlbum.artist?.name || hintArtist || 'Artist',
              artistId: dzAlbum.artist?.id ? `dz-artist-${dzAlbum.artist.id}` : 'unknown-artist',
              artworkUrl: albArt,
              releaseDate: dzAlbum.release_date,
              releaseYear: dzAlbum.release_date ? dzAlbum.release_date.slice(0, 4) : undefined,
              genre: genreName,
              description: [
                `${dzAlbum.title} by ${dzAlbum.artist?.name || 'Artist'}`,
                dzAlbum.release_date ? `Released ${dzAlbum.release_date}` : '',
                dzAlbum.label ? `Label: ${dzAlbum.label}` : '',
                `${tracks.length} tracks`,
              ]
                .filter(Boolean)
                .join(' · '),
              trackCount: tracks.length,
              tracks,
            };
          }
        }
        return null;
      },
      10 * 60 * 1000
    );

    if (!payload) {
      res.status(404).json({ error: 'Album not found' });
      return;
    }
    res.json(payload);
  });

  // 6c. Dynamic Playlist Page Endpoint (/api/playlist/:slugOrId)
  app.get('/api/playlist/:slugOrId', async (req: Request, res: Response) => {
    const rawParam = decodeURIComponent(String(req.params.slugOrId || '')).trim().slice(0, 140);
    if (!rawParam) {
      res.status(400).json({ error: 'Missing playlist slug or ID' });
      return;
    }

    const sepIdx = rawParam.lastIndexOf('--');
    const embeddedId = sepIdx > 0 ? rawParam.slice(sepIdx + 2) : rawParam;
    const slugText = (sepIdx > 0 ? rawParam.slice(0, sepIdx) : rawParam).replace(/-/g, ' ').trim();
    const hintTitle = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 100) : '';

    const cacheKey = `playlist:${embeddedId.toLowerCase()}::${slugText.toLowerCase()}`;
    const payload = await coalesceServerTask(
      cacheKey,
      async () => {
        let dzPlId: string | null = null;
        const dzMatch = embeddedId.match(/^dz-pl-(\d+)$/i);
        if (dzMatch) dzPlId = dzMatch[1];

        if (!dzPlId) {
          const searchTerm = (hintTitle || slugText).trim();
          if (searchTerm) {
            const dzSearch = await fetchJsonSafe<{ data?: Array<{ id: number; title: string }> }>(
              `https://api.deezer.com/search/playlist?q=${encodeURIComponent(searchTerm)}&limit=5`
            );
            const firstPl = dzSearch?.data?.[0];
            if (firstPl?.id) dzPlId = String(firstPl.id);
          }
        }

        if (dzPlId) {
          const dzPl = await fetchJsonSafe<{
            id: number;
            title: string;
            description?: string;
            nb_tracks?: number;
            picture_xl?: string;
            picture_big?: string;
            creator?: { name?: string };
            tracks?: { data?: DeezerTrackRaw[] };
          }>(`https://api.deezer.com/playlist/${dzPlId}`);

          if (dzPl?.title) {
            const rawTracks = (dzPl.tracks?.data || []).slice(0, 35);
            const bpmMap = rawTracks.length > 0 ? await enrichDeezerTrackBpms(rawTracks, 6) : new Map();
            const tracks = rawTracks.map((t) => mapDeezerTrack(t, bpmMap.get(t.id) ?? null));

            await Promise.race([
              Promise.allSettled(
                tracks.slice(0, 6).map(async (t) => {
                  const yt = await resolveFullYouTubeMatch(t.title, t.artist, t.duration);
                  if (yt) {
                    t.youtubeVideoId = yt.videoId;
                    if (yt.duration >= 55) {
                      t.duration = yt.duration;
                      t.durationFormatted = formatDuration(yt.duration);
                    }
                  }
                })
              ),
              new Promise((resolve) => setTimeout(resolve, 2600)),
            ]);

            return {
              id: `dz-pl-${dzPl.id}`,
              slug: `${toServerSlug(dzPl.title)}--dz-pl-${dzPl.id}`,
              title: dzPl.title,
              ownerName: dzPl.creator?.name || 'Community',
              description: dzPl.description || `${dzPl.title} curated by ${dzPl.creator?.name || 'Raarkk'} · ${tracks.length} tracks.`,
              artworkUrl: dzPl.picture_xl || dzPl.picture_big || tracks[0]?.artworkUrl || '',
              trackCount: tracks.length,
              tracks,
            };
          }
        }
        return null;
      },
      10 * 60 * 1000
    );

    if (!payload) {
      res.status(404).json({ error: 'Playlist not found' });
      return;
    }
    res.json(payload);
  });

  // 7. Multi-Provider Live Lyrics (LRCLIB + Lyrica NetEase + MusicBrainz/lyrics.ovh) with per-result provider filters
  app.get('/api/lyrics/fetch', async (req: Request, res: Response) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 100) : '';
    const duration = Number(req.query.duration) || 0;
    const providerNickname =
      typeof req.query.provider === 'string' ? req.query.provider.slice(0, 48) : 'Unison';
    const rawAllowedProviders =
      typeof req.query.allowedProviders === 'string' ? req.query.allowedProviders.trim() : '';
    const rawAllowedNicknames =
      typeof req.query.allowedNicknames === 'string' ? req.query.allowedNicknames.trim() : '';

    if (!title) {
      res.json({ status: 'empty', matches: [], lines: [] });
      return;
    }

    const DEFAULT_LRC_PROVIDER_MAP: Record<string, string> = {
      unison: 'Unison - Haimiya',
      lyricdisplay: 'LyricDisplay - Guardz',
      airlyrics: 'AirLyrics - Ya-hoo~',
      'lyrics-finder': 'Lyrics-Finder - Mio',
      'lyric-api-go': 'lyric-api-go - Leonora',
      echovault: 'EchoVault',
    };

    const hasExplicitFilter = rawAllowedProviders.length > 0;
    const allowedSet = new Set(
      hasExplicitFilter && rawAllowedProviders !== 'none'
        ? rawAllowedProviders
            .split(',')
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean)
        : Object.keys(DEFAULT_LRC_PROVIDER_MAP).concat(['lyrica', 'lyrics-ovh-mb'])
    );

    if (hasExplicitFilter && (rawAllowedProviders === 'none' || allowedSet.size === 0)) {
      res.json({
        status: 'empty',
        provider: providerNickname,
        matches: [],
        lines: [],
      });
      return;
    }

    const allowLyrica = allowedSet.has('lyrica');
    const allowOvhMb = allowedSet.has('lyrics-ovh-mb');

    const customNicknameMap = new Map<string, string>();
    if (rawAllowedNicknames) {
      for (const pair of rawAllowedNicknames.split('|')) {
        const eqIdx = pair.indexOf(':');
        if (eqIdx > 0) {
          const pid = pair.slice(0, eqIdx).trim().toLowerCase();
          const pnick = pair.slice(eqIdx + 1).trim().slice(0, 64);
          if (pid && pnick) customNicknameMap.set(pid, pnick);
        }
      }
    }

    const enabledLrcEntries: Array<{ id: string; nickname: string }> = [];
    for (const id of allowedSet) {
      if (id === 'lyrica' || id === 'lyrics-ovh-mb') continue;
      const nick = customNicknameMap.get(id) || DEFAULT_LRC_PROVIDER_MAP[id];
      if (nick) enabledLrcEntries.push({ id, nickname: nick });
    }
    const allowLrclib = enabledLrcEntries.length > 0;

    const cleanTitle = title
      .replace(/\(official.*?\)|\[official.*?\]|\(lyric.*?\)|\[lyric.*?\]|\(feat\..*?\)|\(with.*?\)|\[.*?audio.*?\]/gi, '')
      .replace(/\s+-\s+official.*$/i, '')
      .trim();

    const dashParts = cleanTitle.split(' - ');
    const queryTrack =
      dashParts.length >= 2 && artist && dashParts[0].toLowerCase().includes(artist.toLowerCase().split(' ')[0])
        ? dashParts.slice(1).join(' - ').trim()
        : cleanTitle || title;

    const lyricsCacheKey = `lyrics:${queryTrack.toLowerCase()}::${artist.toLowerCase()}::${Math.round(
      duration
    )}::${Array.from(allowedSet).sort().join(',')}::${providerNickname.toLowerCase()}`;

    const lyricPayload = await coalesceServerTask(
      lyricsCacheKey,
      async () => {
        const searchParams = new URLSearchParams({
          track_name: queryTrack,
          ...(artist ? { artist_name: artist } : {}),
        });

        type LrcRecord = {
          id: number;
          trackName?: string;
          artistName?: string;
          duration?: number;
          instrumental?: boolean;
          syncedLyrics?: string | null;
          plainLyrics?: string | null;
        };

        const [lrclibPrimary, lyricaHit, ovhHit] = await Promise.all([
          allowLrclib
            ? fetchJsonSafe<LrcRecord[]>(
                `https://lrclib.net/api/search?${searchParams.toString()}`,
                { 'User-Agent': 'RaarkkMusic/2.0 (https://raarkk.app)' },
                4500
              )
            : Promise.resolve(null),
          allowLyrica ? fetchLyricaNetEase(queryTrack, artist) : Promise.resolve(null),
          allowOvhMb ? fetchMusicBrainzAndLyricsOvh(queryTrack, artist) : Promise.resolve(null),
        ]);

        let lrcRecords = lrclibPrimary;
        if (allowLrclib && (!lrcRecords || lrcRecords.length === 0) && artist) {
          lrcRecords = await fetchJsonSafe<LrcRecord[]>(
            `https://lrclib.net/api/search?q=${encodeURIComponent(`${queryTrack} ${artist}`)}`,
            { 'User-Agent': 'RaarkkMusic/2.0 (https://raarkk.app)' },
            4000
          );
        }

        const preferredLrcEntry = enabledLrcEntries.find(
          (e) =>
            e.nickname.toLowerCase().includes(providerNickname.toLowerCase()) ||
            providerNickname.toLowerCase().includes(e.nickname.split(' - ')[0].toLowerCase())
        );
        const orderedLrcEntries = preferredLrcEntry
          ? [preferredLrcEntry, ...enabledLrcEntries.filter((e) => e.id !== preferredLrcEntry.id)]
          : enabledLrcEntries;

        const matches: Array<{
          id: string;
          providerId: string;
          providerNickname: string;
          format: 'wbw' | 'lbl';
          status: 'synced' | 'plain';
          hasWordTimings: boolean;
          lines: ServerLyricLine[];
        }> = [];

        if (allowLrclib) {
          const scoredRecords = (lrcRecords || [])
            .filter((rec) => !rec.instrumental && (rec.syncedLyrics || rec.plainLyrics))
            .map((rec) => {
              let score = 0;
              if (rec.syncedLyrics) score += 120;
              if (rec.syncedLyrics && /<\d{1,3}:\d{2}(?:\.\d{1,3})?>/.test(rec.syncedLyrics)) score += 40;
              if (duration > 30 && rec.duration && rec.duration > 30) {
                score -= Math.min(60, Math.abs(rec.duration - duration) * 1.5);
              }
              if ((rec.trackName || '').toLowerCase() === queryTrack.toLowerCase()) score += 18;
              return { rec, score };
            })
            .sort((a, b) => b.score - a.score)
            .slice(0, Math.max(1, Math.min(6, orderedLrcEntries.length)));

          scoredRecords.forEach(({ rec }, idx) => {
            const parsed = parseLrcLyrics(rec.syncedLyrics, rec.plainLyrics, rec.duration || duration);
            const assignedEntry = orderedLrcEntries[idx % orderedLrcEntries.length];
            if (parsed.lines.length > 0 && assignedEntry) {
              matches.push({
                id: `lrc-${rec.id}`,
                providerId: assignedEntry.id,
                providerNickname: assignedEntry.nickname,
                format: parsed.hasWordTags ? 'wbw' : 'lbl',
                status: parsed.status,
                hasWordTimings: parsed.hasWordTags,
                lines: parsed.lines,
              });
            }
          });
        }

        if (allowLyrica && lyricaHit?.syncedLyrics) {
          const parsedLyrica = parseLrcLyrics(lyricaHit.syncedLyrics, null, lyricaHit.duration || duration);
          if (parsedLyrica.lines.length > 0) {
            const lyricaMatch = {
              id: `lyrica-${Date.now()}`,
              providerId: 'lyrica',
              providerNickname: 'Lyrica - Kurose',
              format: parsedLyrica.hasWordTags ? ('wbw' as const) : ('lbl' as const),
              status: parsedLyrica.status,
              hasWordTimings: parsedLyrica.hasWordTags,
              lines: parsedLyrica.lines,
            };
            if (providerNickname.toLowerCase().includes('lyrica')) {
              matches.unshift(lyricaMatch);
            } else {
              matches.push(lyricaMatch);
            }
          }
        }

        if (allowOvhMb && ovhHit?.plainLyrics) {
          const parsedOvh = parseLrcLyrics(null, ovhHit.plainLyrics, duration);
          if (parsedOvh.lines.length > 0) {
            const ovhMatch = {
              id: `ovh-${Date.now()}`,
              providerId: 'lyrics-ovh-mb',
              providerNickname: 'lyrics.ovh + MusicBrainz',
              format: 'lbl' as const,
              status: 'plain' as const,
              hasWordTimings: false,
              lines: parsedOvh.lines,
            };
            if (
              providerNickname.toLowerCase().includes('lyrics.ovh') ||
              providerNickname.toLowerCase().includes('musicbrainz')
            ) {
              matches.unshift(ovhMatch);
            } else {
              matches.push(ovhMatch);
            }
          }
        }

        if (matches.length === 0) {
          return {
            status: 'empty' as const,
            provider: providerNickname,
            hasWordTimings: false,
            matches: [],
            lines: [],
          };
        }

        return {
          status: matches[0].status,
          provider: matches[0].providerNickname,
          format: matches[0].format,
          hasWordTimings: matches[0].hasWordTimings,
          matches,
          lines: matches[0].lines,
        };
      },
      15 * 60 * 1000
    );

    res.json(lyricPayload);
  });

  // 7b. Custom LRCLIB Search (Sync Studio manual query)
  app.get('/api/lyrics/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const trackName = typeof req.query.track_name === 'string' ? req.query.track_name.trim().slice(0, 100) : '';
    const artistName = typeof req.query.artist_name === 'string' ? req.query.artist_name.trim().slice(0, 80) : '';

    if (!q && !trackName) {
      res.json({ matches: [] });
      return;
    }

    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (trackName) params.set('track_name', trackName);
    if (artistName) params.set('artist_name', artistName);

    type LrcRow = {
      id: number;
      trackName?: string;
      artistName?: string;
      albumName?: string;
      duration?: number;
      instrumental?: boolean;
      syncedLyrics?: string | null;
      plainLyrics?: string | null;
    };

    const records = await fetchJsonSafe<LrcRow[]>(
      `https://lrclib.net/api/search?${params.toString()}`,
      { 'User-Agent': 'RaarkkMusic/2.0 (https://raarkk.app)' },
      4500
    );

    const matches = (records || [])
      .filter((r) => !r.instrumental && (r.syncedLyrics || r.plainLyrics))
      .slice(0, 12)
      .map((r) => {
        const parsed = parseLrcLyrics(r.syncedLyrics, r.plainLyrics, r.duration || 180);
        return {
          id: `lrclib-${r.id}`,
          providerId: 'unison',
          providerNickname: 'LRCLIB Custom',
          format: parsed.hasWordTags ? ('wbw' as const) : ('lbl' as const),
          status: parsed.status,
          hasWordTimings: parsed.hasWordTags,
          trackName: r.trackName || 'Track',
          artistName: r.artistName || 'Artist',
          albumName: r.albumName || '',
          duration: r.duration || 180,
          lines: parsed.lines,
        };
      })
      .filter((m) => m.lines.length > 0);

    res.json({ matches });
  });

  // 7c. Full-Song Multi-Pass Lyric Translation (track-wide dominant language hint + unique dedup + zero 48-line cap)
  const lyricTranslationCache = new Map<string, string[]>();
  const lyricRomanizeCache = new Map<string, string[]>();

  function isMeaningfulTranslation(orig: string, tr: string, detectedLang = ''): boolean {
    if (!orig || !tr) return false;
    const sameNormalized =
      orig.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') ===
      tr.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (sameNormalized) return false;
    return detectedLang !== 'en' || /[^\x00-\x7F]/.test(orig) || orig.toLowerCase() !== tr.toLowerCase();
  }

  function detectTrackDominantLang(lines: string[]): { gtxLang: string; mmLang: string } {
    const joined = lines.join(' ');
    if (/[\u3040-\u30FF]/.test(joined)) return { gtxLang: 'ja', mmLang: 'ja' };
    if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(joined)) return { gtxLang: 'ko', mmLang: 'ko' };
    if (/[\u4E00-\u9FFF]/.test(joined)) return { gtxLang: 'zh-CN', mmLang: 'zh-CN' };
    if (/[\u0400-\u04FF]/.test(joined)) return { gtxLang: 'ru', mmLang: 'ru' };
    if (/[\u0600-\u06FF]/.test(joined)) return { gtxLang: 'ar', mmLang: 'ar' };
    if (/[\u0E00-\u0E7F]/.test(joined)) return { gtxLang: 'th', mmLang: 'th' };
    if (/[\u0900-\u097F]/.test(joined)) return { gtxLang: 'hi', mmLang: 'hi' };
    return { gtxLang: 'auto', mmLang: 'autodetect' };
  }

  function detectLineScriptLang(text: string, fallbackMm: string): string {
    if (/[\u3040-\u30FF]/.test(text)) return 'ja';
    if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) return 'ko';
    if (/[\u4E00-\u9FFF]/.test(text)) return fallbackMm === 'ja' ? 'ja' : 'zh-CN';
    if (/[\u0400-\u04FF]/.test(text)) return 'ru';
    if (/[\u0600-\u06FF]/.test(text)) return 'ar';
    if (/[\u0E00-\u0E7F]/.test(text)) return 'th';
    if (/[\u0900-\u097F]/.test(text)) return 'hi';
    return fallbackMm || 'autodetect';
  }

  app.post('/api/lyrics/translate', async (req: Request, res: Response) => {
    const trackId = typeof req.body?.trackId === 'string' ? req.body.trackId.slice(0, 128) : 'global';
    const rawLines: string[] = Array.isArray(req.body?.lines)
      ? req.body.lines.map((l: unknown) => String(l || '').trim().slice(0, 240)).slice(0, 240)
      : [];
    const targetLang = typeof req.body?.targetLang === 'string' ? req.body.targetLang.slice(0, 10) : 'en';

    if (rawLines.length === 0) {
      res.json({ ok: true, translations: [] });
      return;
    }

    const linesSig = crypto.createHash('md5').update(rawLines.join('\n')).digest('hex').slice(0, 12);
    const cacheKey = `${targetLang}:${trackId}:${linesSig}`;
    const cached = lyricTranslationCache.get(cacheKey);
    if (cached && cached.some(Boolean)) {
      res.json({ ok: true, translations: cached });
      return;
    }

    const { gtxLang: trackGtxLang, mmLang: trackMmLang } = detectTrackDominantLang(rawLines);
    const output = new Array<string>(rawLines.length).fill('');

    // Deduplicate identical non-empty lines (choruses repeat 3-4x) for speed & consistency
    const uniqueLines: string[] = [];
    const uniqueToIndices = new Map<string, number[]>();
    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      if (!line) continue;
      let list = uniqueToIndices.get(line);
      if (!list) {
        list = [];
        uniqueToIndices.set(line, list);
        uniqueLines.push(line);
      }
      list.push(i);
    }

    const uniqueOut = new Map<string, string>();
    let detectedSourceLang = trackGtxLang !== 'auto' ? trackGtxLang : '';

    const runGtxBatch = async (batchLines: string[], srcLangHint: string) => {
      if (batchLines.length === 0) return;
      const taggedInput = batchLines.map((s, idx) => `[[L${idx}]] ${s}`).join('\n');
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
        srcLangHint
      )}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(taggedInput)}`;
      const rawRes = await fetchJsonSafe<unknown[]>(url, { 'User-Agent': 'RaarkkMusic/2.0' }, 5500);
      if (!Array.isArray(rawRes)) return;

      const detectedLang = typeof rawRes[2] === 'string' ? rawRes[2] : '';
      if (detectedLang && !detectedSourceLang) detectedSourceLang = detectedLang;
      const segments = Array.isArray(rawRes[0]) ? rawRes[0] : [];
      const translatedJoined = segments
        .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
        .join('');

      const markerRe = /\[\[\s*L(\d+)\s*\]\]/gi;
      const markers: Array<{ idx: number; contentStart: number; matchStart: number }> = [];
      let m: RegExpExecArray | null;
      while ((m = markerRe.exec(translatedJoined)) !== null) {
        markers.push({
          idx: Number(m[1]),
          matchStart: m.index,
          contentStart: m.index + m[0].length,
        });
      }

      if (markers.length > 0) {
        for (let mi = 0; mi < markers.length; mi++) {
          const cur = markers[mi];
          const nextStart = mi + 1 < markers.length ? markers[mi + 1].matchStart : translatedJoined.length;
          const tr = translatedJoined.slice(cur.contentStart, nextStart).trim();
          const orig = batchLines[cur.idx] || '';
          if (orig && isMeaningfulTranslation(orig, tr, detectedLang || srcLangHint)) {
            uniqueOut.set(orig, tr);
          }
        }
      } else {
        const splitLines = translatedJoined.split(/\r?\n/).map((s) => s.trim());
        batchLines.forEach((orig, pos) => {
          const tr = splitLines[pos] || '';
          if (isMeaningfulTranslation(orig, tr, detectedLang || srcLangHint)) {
            uniqueOut.set(orig, tr);
          }
        });
      }
    };

    // Pass 1: Google GTX in large polite batches of 25 unique lines (2-3 calls for an entire song)
    for (let start = 0; start < uniqueLines.length; start += 25) {
      try {
        await runGtxBatch(uniqueLines.slice(start, start + 25), trackGtxLang);
      } catch {
        // retry in Pass 2
      }
    }

    // Pass 2: Retry any still-missing unique lines in GTX chunks of 10
    const afterPass1Missing = uniqueLines.filter(
      (line) => !uniqueOut.has(line) && (/[^\x00-\x7F]/.test(line) || detectedSourceLang !== 'en')
    );
    for (let start = 0; start < afterPass1Missing.length; start += 10) {
      try {
        await runGtxBatch(afterPass1Missing.slice(start, start + 10), trackGtxLang);
      } catch {
        // fallback in Pass 3
      }
    }

    // Pass 3: MyMemory fallback for ALL remaining missing unique lines (no 48-line cutoff)
    const remainingMissing = uniqueLines.filter(
      (line) => !uniqueOut.has(line) && (/[^\x00-\x7F]/.test(line) || detectedSourceLang !== 'en')
    );
    if (remainingMissing.length > 0) {
      for (let b = 0; b < remainingMissing.length; b += 4) {
        const batch = remainingMissing.slice(b, b + 4);
        await Promise.allSettled(
          batch.map(async (orig) => {
            const srcLang = detectLineScriptLang(orig, trackMmLang);
            const mm = await fetchJsonSafe<{
              responseStatus?: number;
              responseData?: { translatedText?: string };
            }>(
              `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
                orig
              )}&langpair=${encodeURIComponent(`${srcLang}|${targetLang}`)}`,
              undefined,
              4800
            );
            if (mm?.responseStatus && mm.responseStatus !== 200) return;
            const tr = (mm?.responseData?.translatedText || '').trim();
            if (
              tr &&
              !/MYMEMORY WARNING|IS AN INVALID SOURCE LANGUAGE|INVALID LANGUAGE PAIR/i.test(tr) &&
              isMeaningfulTranslation(orig, tr, srcLang)
            ) {
              uniqueOut.set(orig, tr);
            }
          })
        );
      }
    }

    for (const [orig, indices] of uniqueToIndices.entries()) {
      const tr = uniqueOut.get(orig) || '';
      if (!tr) continue;
      for (const idx of indices) {
        output[idx] = tr;
      }
    }

    const nonAsciiOrForeign = uniqueLines.filter((l) => /[^\x00-\x7F]/.test(l)).length;
    const translatedUnique = uniqueOut.size;
    // Only cache when coverage is strong (>=75% of foreign lines) so partial network hiccups can retry
    if (
      translatedUnique > 0 &&
      (nonAsciiOrForeign === 0 || translatedUnique / Math.max(1, nonAsciiOrForeign) >= 0.75)
    ) {
      if (lyricTranslationCache.size > 200) lyricTranslationCache.clear();
      lyricTranslationCache.set(cacheKey, output);
    }
    res.json({ ok: true, translations: output, sourceLang: detectedSourceLang || trackGtxLang });
  });

  // Lazy singleton kuromoji morphological tokenizer for studio-grade Japanese Kanji -> Romaji
  let kuromojiPromise: Promise<kuromoji.Tokenizer<kuromoji.IpadicFeatures> | null> | null = null;
  function getKuromojiTokenizer(): Promise<kuromoji.Tokenizer<kuromoji.IpadicFeatures> | null> {
    if (!kuromojiPromise) {
      kuromojiPromise = new Promise((resolve) => {
        try {
          const dicPath = path.join(__dirname, 'node_modules', 'kuromoji', 'dict');
          kuromoji.builder({ dicPath }).build((err, tokenizer) => {
            if (err || !tokenizer) {
              resolve(null);
            } else {
              resolve(tokenizer);
            }
          });
        } catch {
          resolve(null);
        }
      });
    }
    return kuromojiPromise;
  }

  function romanizeJapaneseWithKuromoji(
    line: string,
    tokenizer: kuromoji.Tokenizer<kuromoji.IpadicFeatures>
  ): { full: string; words: Array<{ text: string; romanized: string }> } {
    const rawTokens = tokenizer.tokenize(line);
    const merged: Array<{ text: string; reading: string }> = [];

    for (const tok of rawTokens) {
      const surface = tok.surface_form || '';
      if (!surface.trim()) {
        if (merged.length > 0 && merged[merged.length - 1].text !== ' ') {
          merged.push({ text: ' ', reading: ' ' });
        }
        continue;
      }

      const rawReading = tok.reading || tok.pronunciation || surface;
      const isAuxSuffix =
        (tok.pos === '助動詞' ||
          (tok.pos === '動詞' && tok.pos_detail_1 === '非自立') ||
          (tok.pos === '名詞' && tok.pos_detail_1 === '接尾')) &&
        merged.length > 0 &&
        merged[merged.length - 1].text !== ' ';

      const isPunct = tok.pos === '記号' && /^[、。・！？!?,.]+$/.test(surface);
      if (isPunct) {
        if (merged.length > 0 && merged[merged.length - 1].text !== ' ') {
          merged[merged.length - 1].text += surface;
        }
        continue;
      }

      if (surface === "'" || surface === '’') {
        if (merged.length > 0 && merged[merged.length - 1].text !== ' ') {
          merged[merged.length - 1].text += "'";
          merged[merged.length - 1].reading += "'";
        }
        continue;
      }

      if (
        merged.length > 0 &&
        merged[merged.length - 1].text.endsWith("'") &&
        /^[a-zA-Z]+$/.test(surface)
      ) {
        merged[merged.length - 1].text += surface;
        merged[merged.length - 1].reading += rawReading;
        continue;
      }

      if (isAuxSuffix) {
        merged[merged.length - 1].text += surface;
        merged[merged.length - 1].reading += rawReading;
      } else {
        merged.push({ text: surface, reading: rawReading });
      }
    }

    const words = merged
      .filter((m) => m.text.trim().length > 0)
      .map((m) => {
        const rom = /[^\x00-\x7F]/.test(m.reading)
          ? romanizeKanaText(romanizeHangulText(m.reading)).trim()
          : m.reading.trim();
        return {
          text: m.text,
          romanized: rom && !/[\u3040-\u30FF\u4E00-\u9FFF]/.test(rom) ? rom : m.text,
        };
      });

    return {
      full: words.map((w) => w.romanized).join(' ').replace(/\s+/g, ' ').trim(),
      words,
    };
  }

  // 7c-ii. Studio-Grade Line & Token Romanization (Kuromoji JA + Pinyin ZH + Hangul KO + Fallback)
  const lyricSegmentedWordsCache = new Map<
    string,
    Array<Array<{ text: string; romanized: string }> | null>
  >();

  app.post('/api/lyrics/romanize', async (req: Request, res: Response) => {
    const trackId = typeof req.body?.trackId === 'string' ? req.body.trackId.slice(0, 128) : 'global';
    const rawLines: string[] = Array.isArray(req.body?.lines)
      ? req.body.lines.map((l: unknown) => String(l || '').trim().slice(0, 240)).slice(0, 240)
      : [];

    if (rawLines.length === 0) {
      res.json({ ok: true, romanized: [], segmentedWords: [] });
      return;
    }

    const sig = crypto.createHash('md5').update(rawLines.join('\n')).digest('hex').slice(0, 12);
    const cacheKey = `${trackId}:${sig}`;
    const cached = lyricRomanizeCache.get(cacheKey);
    if (cached) {
      res.json({
        ok: true,
        romanized: cached,
        segmentedWords: lyricSegmentedWordsCache.get(cacheKey) || [],
      });
      return;
    }

    const { gtxLang } = detectTrackDominantLang(rawLines);
    const out = new Array<string>(rawLines.length).fill('');
    const segmentedOut = new Array<Array<{ text: string; romanized: string }> | null>(
      rawLines.length
    ).fill(null);

    const uniqueNeed = Array.from(
      new Set(rawLines.filter((l) => Boolean(l) && /[^\x00-\x7F]/.test(l)))
    );
    const romMap = new Map<string, string>();
    const segMap = new Map<string, Array<{ text: string; romanized: string }>>();

    const needsJa = uniqueNeed.some(
      (l) => /[\u3040-\u30FF]/.test(l) || (gtxLang === 'ja' && /[\u4E00-\u9FFF]/.test(l))
    );
    const jaTokenizer = needsJa ? await getKuromojiTokenizer() : null;

    const remainingForRemote: string[] = [];

    for (const line of uniqueNeed) {
      const hasKana = /[\u3040-\u30FF]/.test(line);
      const hasKanji = /[\u4E00-\u9FFF]/.test(line);
      const hasHangul = /[\uAC00-\uD7AF]/.test(line);

      if ((hasKana || (gtxLang === 'ja' && hasKanji)) && jaTokenizer) {
        const resJa = romanizeJapaneseWithKuromoji(line, jaTokenizer);
        if (resJa.full) {
          romMap.set(line, resJa.full);
          if (resJa.words.length > 0) {
            segMap.set(line, resJa.words);
          }
          continue;
        }
      }

      if (hasHangul && !hasKanji) {
        const koRom = romanizeHangulText(line).replace(/\s+/g, ' ').trim();
        if (koRom) {
          romMap.set(line, koRom);
          continue;
        }
      }

      if (hasKanji && !hasKana) {
        const zhRom = String(pinyin(line, { toneType: 'none', nonZh: 'consecutive' }) || '')
          .replace(/\s+/g, ' ')
          .trim();
        if (zhRom) {
          romMap.set(line, zhRom);
          continue;
        }
      }

      remainingForRemote.push(line);
    }

    if (remainingForRemote.length > 0) {
      for (let i = 0; i < remainingForRemote.length; i += 3) {
        const batch = remainingForRemote.slice(i, i + 3);
        await Promise.allSettled(
          batch.map(async (line) => {
            const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
              gtxLang
            )}&tl=en&dt=t&dt=rm&q=${encodeURIComponent(line)}`;
            const rawRes = await fetchJsonSafe<unknown[]>(url, { 'User-Agent': 'RaarkkMusic/2.0' }, 4000);
            if (!Array.isArray(rawRes) || !Array.isArray(rawRes[0])) return;
            const parts: string[] = [];
            for (const seg of rawRes[0]) {
              if (Array.isArray(seg)) {
                const rm = typeof seg[3] === 'string' ? seg[3] : typeof seg[2] === 'string' ? seg[2] : '';
                if (rm.trim()) parts.push(rm.trim());
              }
            }
            const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
            if (joined) {
              romMap.set(line, joined);
            }
          })
        );
      }
    }

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      if (!line) continue;
      out[i] = romMap.get(line) || '';
      segmentedOut[i] = segMap.get(line) || null;
    }

    if (romMap.size > 0) {
      if (lyricRomanizeCache.size > 200) {
        lyricRomanizeCache.clear();
        lyricSegmentedWordsCache.clear();
      }
      lyricRomanizeCache.set(cacheKey, out);
      lyricSegmentedWordsCache.set(cacheKey, segmentedOut);
    }
    res.json({ ok: true, romanized: out, segmentedWords: segmentedOut });
  });

  // 7d. Spotify & YouTube Playlist URL Importer
  function parseClockDurationSec(raw?: string): number {
    if (!raw) return 200;
    const parts = raw
      .trim()
      .split(':')
      .map((n) => Number(n));
    if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 200;
    if (parts.length === 2) return Math.max(10, parts[0] * 60 + parts[1]);
    if (parts.length === 3) return Math.max(10, parts[0] * 3600 + parts[1] * 60 + parts[2]);
    return 200;
  }

  function collectYouTubePlaylistEntries(node: unknown, out: LiveTrackDto[], seenVids: Set<string>, albumTitle: string) {
    if (!node || typeof node !== 'object' || out.length >= 45) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (out.length >= 45) break;
        collectYouTubePlaylistEntries(item, out, seenVids, albumTitle);
      }
      return;
    }

    const rec = node as Record<string, unknown>;

    // Modern YouTube lockupViewModel (2025/2026 playlist & music DOM)
    if (rec.lockupViewModel && typeof rec.lockupViewModel === 'object') {
      const lvm = rec.lockupViewModel as {
        contentId?: string;
        contentType?: string;
        contentImage?: {
          thumbnailViewModel?: {
            image?: { sources?: Array<{ url?: string }> };
            overlays?: Array<{
              thumbnailBottomOverlayViewModel?: {
                badges?: Array<{ thumbnailBadgeViewModel?: { text?: string } }>;
              };
            }>;
          };
        };
        metadata?: {
          lockupMetadataViewModel?: {
            title?: { content?: string };
            metadata?: {
              contentMetadataViewModel?: {
                metadataRows?: Array<{
                  metadataParts?: Array<{ text?: { content?: string } }>;
                }>;
              };
            };
          };
        };
      };
      const vid = typeof lvm.contentId === 'string' ? lvm.contentId.trim() : '';
      const vTitle = lvm.metadata?.lockupMetadataViewModel?.title?.content?.trim() || '';
      if (
        vid &&
        /^[a-zA-Z0-9_-]{8,16}$/.test(vid) &&
        vTitle &&
        vTitle !== 'Deleted video' &&
        vTitle !== 'Private video' &&
        !seenVids.has(vid)
      ) {
        seenVids.add(vid);
        const firstRow =
          lvm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows?.[0];
        const rawArtist = (firstRow?.metadataParts || [])
          .map((p) => p.text?.content?.trim() || '')
          .filter(Boolean)
          .join(' ')
          .replace(/ - Topic$/i, '')
          .trim();
        const artist = rawArtist || 'YouTube Music';
        const badges =
          lvm.contentImage?.thumbnailViewModel?.overlays?.[0]?.thumbnailBottomOverlayViewModel?.badges || [];
        const durBadge = badges
          .map((b) => b.thumbnailBadgeViewModel?.text?.trim() || '')
          .find((t) => /^\d+:\d{2}(:\d{2})?$/.test(t));
        const dur = parseClockDurationSec(durBadge);
        const imgSources = lvm.contentImage?.thumbnailViewModel?.image?.sources || [];
        const art = imgSources[imgSources.length - 1]?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
        const colors = pickSeededColor(`ytpl-${vid}`);
        out.push({
          id: `yt-${vid}`,
          source: 'youtube',
          youtubeVideoId: vid,
          title: vTitle,
          artist,
          artistId: `yt-artist-${encodeURIComponent(artist.toLowerCase())}`,
          album: albumTitle,
          duration: dur,
          durationFormatted: formatDuration(dur),
          artworkUrl: art,
          artworkAlt: vTitle,
          bpm: null,
          dominantColor: colors.dominant,
          secondaryColor: colors.secondary,
        });
      }
      return;
    }

    // Legacy playlistVideoRenderer / playlistPanelVideoRenderer / compactVideoRenderer
    const legacy =
      (rec.playlistVideoRenderer as Record<string, unknown> | undefined) ||
      (rec.playlistPanelVideoRenderer as Record<string, unknown> | undefined);
    if (legacy && typeof legacy === 'object') {
      const vid = typeof legacy.videoId === 'string' ? legacy.videoId.trim() : '';
      const titleObj = legacy.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
      const vTitle = (
        titleObj?.simpleText ||
        (titleObj?.runs || []).map((r) => r.text || '').join('')
      ).trim();
      if (
        vid &&
        vTitle &&
        vTitle !== 'Deleted video' &&
        vTitle !== 'Private video' &&
        !seenVids.has(vid)
      ) {
        seenVids.add(vid);
        const bylineObj = (legacy.shortBylineText || legacy.longBylineText) as
          | { runs?: Array<{ text?: string }> }
          | undefined;
        const artist = (bylineObj?.runs?.[0]?.text || 'YouTube Music')
          .replace(/ - Topic$/i, '')
          .trim();
        const lenTextObj = legacy.lengthText as { simpleText?: string } | undefined;
        const dur =
          Number(legacy.lengthSeconds) ||
          parseClockDurationSec(lenTextObj?.simpleText) ||
          200;
        const thumbs = ((legacy.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined)?.thumbnails) || [];
        const art = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
        const colors = pickSeededColor(`ytpl-${vid}`);
        out.push({
          id: `yt-${vid}`,
          source: 'youtube',
          youtubeVideoId: vid,
          title: vTitle,
          artist,
          artistId: `yt-artist-${encodeURIComponent(artist.toLowerCase())}`,
          album: albumTitle,
          duration: dur,
          durationFormatted: formatDuration(dur),
          artworkUrl: art,
          artworkAlt: vTitle,
          bpm: null,
          dominantColor: colors.dominant,
          secondaryColor: colors.secondary,
        });
      }
      return;
    }

    for (const val of Object.values(rec)) {
      if (out.length >= 45) break;
      if (val && typeof val === 'object') {
        collectYouTubePlaylistEntries(val, out, seenVids, albumTitle);
      }
    }
  }

  app.post('/api/playlist/import', async (req: Request, res: Response) => {
    const rawInput = typeof req.body?.url === 'string' ? req.body.url.trim().slice(0, 500) : '';
    if (!rawInput) {
      res.status(400).json({ ok: false, error: 'Please paste a Spotify or YouTube playlist URL.' });
      return;
    }

    // Resolve mobile Spotify share shortlinks safely (strict hostname allowlist + manual redirect)
    let resolvedInput = rawInput;
    if (/^(?:https?:\/\/)?(?:spotify\.link|spoti\.fi)\/[a-zA-Z0-9_-]+/i.test(resolvedInput)) {
      try {
        const parsedShort = new URL(
          resolvedInput.startsWith('http') ? resolvedInput : `https://${resolvedInput}`
        );
        if (parsedShort.hostname === 'spotify.link' || parsedShort.hostname === 'spoti.fi') {
          const redirRes = await fetch(parsedShort.toString(), {
            method: 'GET',
            redirect: 'manual',
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            },
            signal: AbortSignal.timeout(4500),
          });
          const loc = redirRes.headers.get('location');
          if (loc) {
            const locUrl = new URL(loc, 'https://open.spotify.com');
            if (locUrl.hostname === 'open.spotify.com') {
              resolvedInput = locUrl.toString();
            }
          }
        }
      } catch {
        // ignore shortlink resolution failure and continue to regex check
      }
    }

    const spotifyMatch =
      resolvedInput.match(
        /open\.spotify\.com\/(?:embed\/)?(?:intl-[a-z0-9-]+\/)?(playlist|album)\/([a-zA-Z0-9]+)/i
      ) || resolvedInput.match(/^spotify:(playlist|album):([a-zA-Z0-9]+)$/i);

    const ytMatch =
      resolvedInput.match(/[?&]list=([a-zA-Z0-9_-]+)/i) ||
      resolvedInput.match(/youtube\.com\/playlist\/([a-zA-Z0-9_-]+)/i);

    if (spotifyMatch) {
      const entityType = spotifyMatch[1].toLowerCase() === 'album' ? 'album' : 'playlist';
      const playlistId = spotifyMatch[2];
      const embedHtml = await fetchTextSafe(
        `https://open.spotify.com/embed/${entityType}/${playlistId}`,
        {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        7000
      );

      let title = entityType === 'album' ? 'Imported Spotify Album' : 'Imported Spotify Playlist';
      let artworkUrl = '';
      const rawTracks: Array<{ title: string; artist: string; duration: number }> = [];

      if (embedHtml) {
        const nextMatch = embedHtml.match(
          /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
        );
        if (nextMatch?.[1]) {
          try {
            const nextJson = JSON.parse(nextMatch[1]) as {
              props?: {
                pageProps?: {
                  state?: {
                    data?: {
                      entity?: {
                        name?: string;
                        title?: string;
                        subtitle?: string;
                        coverArt?: { sources?: Array<{ url?: string }> };
                        trackList?: Array<{ title?: string; subtitle?: string; duration?: number }>;
                        tracks?: {
                          items?: Array<{
                            track?: {
                              name?: string;
                              duration_ms?: number;
                              artists?: Array<{ name?: string }>;
                            };
                          }>;
                        };
                      };
                    };
                  };
                };
              };
            };
            const entity = nextJson?.props?.pageProps?.state?.data?.entity;
            if (entity?.name || entity?.title) {
              title = (entity.name || entity.title || title).slice(0, 100);
            }
            artworkUrl = entity?.coverArt?.sources?.[0]?.url || '';
            const fallbackAlbumArtist = entity?.subtitle || 'Artist';
            for (const item of (entity?.trackList || []).slice(0, 45)) {
              if (item.title) {
                rawTracks.push({
                  title: item.title,
                  artist: item.subtitle || fallbackAlbumArtist,
                  duration: item.duration ? Math.round(item.duration / 1000) : 195,
                });
              }
            }
            if (rawTracks.length === 0 && Array.isArray(entity?.tracks?.items)) {
              for (const entry of entity.tracks.items.slice(0, 45)) {
                const tr = entry?.track;
                if (tr?.name) {
                  rawTracks.push({
                    title: tr.name,
                    artist:
                      (tr.artists || [])
                        .map((a) => a.name || '')
                        .filter(Boolean)
                        .join(', ') || fallbackAlbumArtist,
                    duration: tr.duration_ms ? Math.round(tr.duration_ms / 1000) : 195,
                  });
                }
              }
            }
          } catch {
            // fallback below
          }
        }
      }

      if (rawTracks.length === 0) {
        res.status(404).json({
          ok: false,
          error:
            'Could not read tracks from this Spotify link. Make sure it is a public Spotify playlist or album URL.',
        });
        return;
      }

      const tracks: LiveTrackDto[] = rawTracks.map((rt, idx) => {
        const colors = pickSeededColor(`sp-${playlistId}-${idx}-${rt.title}`);
        return {
          id: `sp-${playlistId}-${idx}-${rt.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10)}`,
          source: 'youtube',
          title: rt.title,
          artist: rt.artist,
          artistId: `am-artist-${encodeURIComponent(rt.artist.toLowerCase())}`,
          album: title,
          duration: rt.duration,
          durationFormatted: formatDuration(rt.duration),
          artworkUrl: artworkUrl || '',
          artworkAlt: `${rt.title} by ${rt.artist}`,
          bpm: null,
          dominantColor: colors.dominant,
          secondaryColor: colors.secondary,
        };
      });

      await Promise.race([
        Promise.allSettled(
          tracks.slice(0, 10).map(async (t) => {
            const yt = await resolveFullYouTubeMatch(t.title, t.artist, t.duration);
            if (yt) {
              t.youtubeVideoId = yt.videoId;
              if (!t.artworkUrl) t.artworkUrl = yt.artworkUrl;
            }
          })
        ),
        new Promise((resolve) => setTimeout(resolve, 4200)),
      ]);

      res.json({
        ok: true,
        source: 'spotify',
        title,
        artworkUrl: artworkUrl || tracks[0]?.artworkUrl || '',
        tracks,
      });
      return;
    }

    if (ytMatch) {
      const listId = ytMatch[1];
      let title = 'Imported YouTube Playlist';
      const tracks: LiveTrackDto[] = [];

      const apiKey = process.env.YOUTUBE_DATA_API_KEY;
      const hasApiKey = Boolean(apiKey && apiKey !== 'MY_YOUTUBE_DATA_API_KEY');

      if (hasApiKey && apiKey) {
        const metaRes = await fetchJsonSafe<{
          items?: Array<{ snippet?: { title?: string } }>;
        }>(
          `https://www.googleapis.com/youtube/v3/playlists?part=snippet&id=${encodeURIComponent(listId)}&key=${apiKey}`
        );
        if (metaRes?.items?.[0]?.snippet?.title) {
          title = metaRes.items[0].snippet.title.slice(0, 100);
        }
        const itemsRes = await fetchJsonSafe<{
          items?: Array<{
            snippet?: {
              title?: string;
              videoOwnerChannelTitle?: string;
              resourceId?: { videoId?: string };
              thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
            };
          }>;
        }>(
          `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=35&playlistId=${encodeURIComponent(
            listId
          )}&key=${apiKey}`
        );
        for (const item of itemsRes?.items || []) {
          const vid = item.snippet?.resourceId?.videoId;
          const rawTitle = item.snippet?.title;
          if (!vid || !rawTitle || rawTitle === 'Deleted video' || rawTitle === 'Private video') continue;
          const artist = (item.snippet?.videoOwnerChannelTitle || 'YouTube Music')
            .replace(/ - Topic$/i, '')
            .trim();
          const colors = pickSeededColor(`ytpl-${vid}`);
          tracks.push({
            id: `yt-${vid}`,
            source: 'youtube',
            youtubeVideoId: vid,
            title: rawTitle,
            artist,
            artistId: `yt-artist-${encodeURIComponent(artist.toLowerCase())}`,
            album: title,
            duration: 210,
            durationFormatted: '3:30',
            artworkUrl:
              item.snippet?.thumbnails?.high?.url ||
              item.snippet?.thumbnails?.medium?.url ||
              `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            artworkAlt: rawTitle,
            bpm: null,
            dominantColor: colors.dominant,
            secondaryColor: colors.secondary,
          });
        }
      }

      if (tracks.length === 0) {
        const html = await fetchTextSafe(
          `https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`,
          {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          },
          7000
        );
        const dataMatch =
          html?.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/) ||
          html?.match(/window\["ytInitialData"\] = (\{[\s\S]*?\});/);
        if (dataMatch?.[1]) {
          try {
            const parsed = JSON.parse(dataMatch[1]) as {
              header?: { pageHeaderRenderer?: { pageTitle?: string } };
              metadata?: { playlistMetadataRenderer?: { title?: string } };
              contents?: unknown;
            };
            const headerTitle =
              parsed.header?.pageHeaderRenderer?.pageTitle ||
              parsed.metadata?.playlistMetadataRenderer?.title;
            if (headerTitle) {
              title = headerTitle.slice(0, 100);
            }
            const seenVids = new Set<string>();
            collectYouTubePlaylistEntries(parsed.contents || parsed, tracks, seenVids, title);
          } catch {
            // ignore scrape parse failure
          }
        }
      }

      if (tracks.length === 0) {
        res.status(404).json({
          ok: false,
          error:
            'Could not load public tracks from this YouTube playlist URL. Make sure the playlist is Public or Unlisted.',
        });
        return;
      }

      res.json({
        ok: true,
        source: 'youtube',
        title,
        artworkUrl: tracks[0]?.artworkUrl || '',
        tracks,
      });
      return;
    }

    res.status(400).json({
      ok: false,
      error:
        'Unrecognized playlist URL. Paste a public Spotify playlist/album link or YouTube playlist link.',
    });
  });

  // 8. Sign In Easy with HO / Connect with HO Relay (5-min TTL, no OAuth tokens transmitted)
  app.post('/api/ho/create', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const code = `HO-${generateCode(4)}`;
    const pollSecret = crypto.randomBytes(16).toString('hex');
    const now = Date.now();
    const targetDevice = inferDeviceFromRequest(req, pollSecret);
    hoSessions.set(code, {
      code,
      pollSecret,
      createdAtMs: now,
      expiresAtMs: now + 5 * 60 * 1000,
      authorized: false,
      targetDevice,
    });
    res.json({ code, pollSecret, expiresInSeconds: 300 });
  });

  app.post('/api/ho/authorize', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const record = hoSessions.get(rawCode);
    if (!record) {
      res.status(404).json({ ok: false, error: 'HO pairing code expired or not found' });
      return;
    }
    const payload = req.body?.profile;
    if (!payload || typeof payload.displayName !== 'string') {
      res.status(400).json({ ok: false, error: 'Invalid account profile payload' });
      return;
    }
    const authUserRec = getAuthenticatedUser(req);
    const customDeviceLabel =
      typeof req.body?.deviceName === 'string' && req.body.deviceName.trim()
        ? req.body.deviceName.trim().slice(0, 64)
        : undefined;

    record.authorized = true;
    let updatedDevices: ReturnType<typeof serializeConnectedDevices> | undefined;
    if (authUserRec) {
      record.sessionToken = createSessionToken(authUserRec.uid);
      record.user = serializeUserResponse(authUserRec);
      record.cloudProfile = {
        ...(authUserRec.profile || {}),
        ...(authUserRec.photoURL ? { avatarUrl: authUserRec.photoURL } : {}),
      };
      const targetMeta = record.targetDevice || {
        deviceId: `ho-${record.code.toLowerCase()}`,
        name: 'HO Connected Device',
        deviceType: 'tv' as const,
      };
      upsertUserConnectedDevice(authUserRec, {
        deviceId: targetMeta.deviceId,
        name: customDeviceLabel || targetMeta.name || `Device (${record.code})`,
        deviceType: targetMeta.deviceType,
        method: 'ho',
        sessionToken: record.sessionToken,
      });
      saveStoreSync();
      const currentDeviceId =
        typeof req.headers['x-raarkk-device-id'] === 'string'
          ? req.headers['x-raarkk-device-id'].trim().slice(0, 64)
          : undefined;
      const authHeader = req.headers.authorization || '';
      const currentToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
      updatedDevices = serializeConnectedDevices(authUserRec, currentDeviceId, currentToken);
    }
    record.payload = {
      displayName: String(payload.displayName).slice(0, 80),
      username:
        typeof payload.username === 'string'
          ? payload.username.slice(0, 48)
          : String(payload.displayName).toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32),
      handle: typeof payload.handle === 'string' ? payload.handle.slice(0, 40) : '@raarkk',
      themeId: typeof payload.themeId === 'string' ? payload.themeId.slice(0, 40) : 'raarkk-silver',
      preferredCountry: typeof payload.preferredCountry === 'string' ? payload.preferredCountry.slice(0, 10) : 'PH',
      likedTrackIds: Array.isArray(payload.likedTrackIds) ? payload.likedTrackIds.slice(0, 100) : [],
      ...(payload.cloudProfile && typeof payload.cloudProfile === 'object'
        ? { cloudProfile: payload.cloudProfile }
        : {}),
    };
    res.json({
      ok: true,
      code: record.code,
      ...(updatedDevices ? { devices: updatedDevices } : {}),
    });
  });

  app.get('/api/ho/poll/:code', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const rawCode = String(req.params.code || '').trim().toUpperCase();
    const secret = typeof req.query.secret === 'string' ? req.query.secret : '';
    const record = hoSessions.get(rawCode);
    if (!record || record.pollSecret !== secret) {
      res.status(404).json({ ok: false, expired: true });
      return;
    }
    if (!record.authorized || !record.payload) {
      res.json({ ok: true, authorized: false });
      return;
    }
    const payload = record.payload;
    const sessionToken = record.sessionToken;
    const user = record.user;
    const cloudProfile = record.cloudProfile;
    hoSessions.delete(rawCode);
    res.json({
      ok: true,
      authorized: true,
      profile: payload,
      ...(sessionToken && user ? { sessionToken, user, cloudProfile } : {}),
    });
  });

  // 9. Nearby Device Mirroring (TV & PC discovery + On-Demand randomized 4-digit PIN + Same-WiFi sorting)
  app.post('/api/nearby/register', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const incomingId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.slice(0, 64) : '';
    const deviceId = incomingId || `dev-${crypto.randomBytes(6).toString('hex')}`;
    const existing = nearbyDevices.get(deviceId);
    const clientIp = getClientWifiKey(req);

    const deviceType =
      req.body?.deviceType === 'tv' || req.body?.deviceType === 'pc' || req.body?.deviceType === 'phone'
        ? req.body.deviceType
        : 'pc';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 50) : 'Raarkk Display';
    const isPlaying = Boolean(req.body?.isPlaying);
    const currentTrackTitle =
      typeof req.body?.currentTrackTitle === 'string'
        ? req.body.currentTrackTitle.slice(0, 100)
        : undefined;

    if (existing) {
      if (req.body?.deviceSecret !== existing.deviceSecret) {
        res.status(403).json({ ok: false, error: 'Device secret mismatch' });
        return;
      }
      existing.name = name;
      existing.deviceType = deviceType;
      existing.clientIp = clientIp || existing.clientIp;
      existing.isPlaying = isPlaying;
      existing.currentTrackTitle = currentTrackTitle;
      if (req.body?.remoteState && typeof req.body.remoteState === 'object') {
        existing.remoteState = {
          ...(req.body.remoteState as Record<string, unknown>),
          updatedAtMs: Date.now(),
        };
      }
      existing.lastSeenMs = Date.now();
      res.json({
        ok: true,
        deviceId: existing.deviceId,
        deviceSecret: existing.deviceSecret,
        verificationCode: existing.verificationCode,
      });
      return;
    }

    const deviceSecret = crypto.randomBytes(16).toString('hex');
    nearbyDevices.set(deviceId, {
      deviceId,
      deviceSecret,
      name,
      deviceType,
      clientIp,
      verificationCode: '',
      verificationCodeExpiresAtMs: undefined,
      isPlaying,
      currentTrackTitle,
      lastSeenMs: Date.now(),
      pendingConnectPrompt: null,
      connectedPhone: null,
      pairedTokens: new Map(),
      pendingCommands: [],
      pendingEvents: [],
      remoteState:
        req.body?.remoteState && typeof req.body.remoteState === 'object'
          ? { ...(req.body.remoteState as Record<string, unknown>), updatedAtMs: Date.now() }
          : null,
    });

    res.json({
      ok: true,
      deviceId,
      deviceSecret,
      verificationCode: '',
    });
  });

  app.post('/api/nearby/state', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim() : '';
    const deviceSecret = typeof req.body?.deviceSecret === 'string' ? req.body.deviceSecret : '';
    const dev = nearbyDevices.get(deviceId);
    if (!dev || dev.deviceSecret !== deviceSecret) {
      res.status(403).json({ ok: false, error: 'Device authentication mismatch' });
      return;
    }
    if (req.body?.remoteState && typeof req.body.remoteState === 'object') {
      const stateObj = req.body.remoteState as Record<string, unknown>;
      dev.remoteState = { ...stateObj, updatedAtMs: Date.now() };
      if (typeof stateObj.isPlaying === 'boolean') {
        dev.isPlaying = stateObj.isPlaying;
      }
      const tr = stateObj.currentTrack as { title?: unknown } | null | undefined;
      if (tr && typeof tr.title === 'string') {
        dev.currentTrackTitle = tr.title.slice(0, 100);
      }
    }
    dev.lastSeenMs = Date.now();
    res.json({ ok: true });
  });

  app.post('/api/nearby/code', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim() : '';
    const deviceSecret = typeof req.body?.deviceSecret === 'string' ? req.body.deviceSecret : '';
    const action = req.body?.action === 'clear' ? 'clear' : 'generate';
    const dev = nearbyDevices.get(deviceId);
    if (!dev || dev.deviceSecret !== deviceSecret) {
      res.status(403).json({ ok: false, error: 'Device authentication mismatch' });
      return;
    }
    if (action === 'clear') {
      dev.verificationCode = '';
      dev.verificationCodeExpiresAtMs = undefined;
      dev.pendingConnectPrompt = null;
      res.json({ ok: true, verificationCode: '' });
      return;
    }
    const freshCode = generateDigitsCode(4);
    dev.verificationCode = freshCode;
    dev.verificationCodeExpiresAtMs = Date.now() + 3 * 60 * 1000;
    res.json({ ok: true, verificationCode: freshCode, expiresInSeconds: 180 });
  });

  app.get('/api/nearby/list', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const now = Date.now();
    const reqIp = getClientWifiKey(req);
    const excludeDeviceId =
      typeof req.query.excludeDeviceId === 'string' ? req.query.excludeDeviceId.trim().slice(0, 64) : '';
    const devices = Array.from(nearbyDevices.values())
      .filter(
        (d) =>
          (d.deviceType === 'tv' || d.deviceType === 'pc') &&
          d.deviceId !== excludeDeviceId &&
          now - d.lastSeenMs < 5 * 60 * 1000
      )
      .map((d) => ({
        deviceId: d.deviceId,
        name: d.name,
        deviceType: d.deviceType,
        isPlaying: d.isPlaying,
        currentTrackTitle: d.currentTrackTitle,
        lastSeenMs: d.lastSeenMs,
        sameWifi: Boolean(reqIp && d.clientIp && reqIp === d.clientIp),
      }))
      .sort((a, b) => {
        if (a.sameWifi !== b.sameWifi) return a.sameWifi ? -1 : 1;
        return b.lastSeenMs - a.lastSeenMs;
      });
    res.json({ devices });
  });

  app.post('/api/nearby/request', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId : '';
    const phoneLabel =
      typeof req.body?.phoneLabel === 'string' && req.body.phoneLabel.trim()
        ? req.body.phoneLabel.trim().slice(0, 40)
        : 'Device';
    const dev = nearbyDevices.get(deviceId);
    if (!dev) {
      res.status(404).json({ ok: false, error: 'Target device is no longer nearby' });
      return;
    }
    const freshCode = generateDigitsCode(4);
    const expiresAtMs = Date.now() + 3 * 60 * 1000;
    dev.verificationCode = freshCode;
    dev.verificationCodeExpiresAtMs = expiresAtMs;
    dev.pendingConnectPrompt = {
      phoneLabel,
      code: freshCode,
      expiresAtMs,
    };
    dev.pendingEvents.push({
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'connect_request',
      message: `${phoneLabel} Wants to Connect To Device?`,
      code: freshCode,
      createdAtMs: Date.now(),
    });
    if (dev.pendingEvents.length > 20) dev.pendingEvents.shift();
    res.json({ ok: true, deviceId: dev.deviceId });
  });

  app.post('/api/nearby/pair', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const excludeDeviceId =
      typeof req.body?.excludeDeviceId === 'string' ? req.body.excludeDeviceId.trim() : '';

    let dev = deviceId ? nearbyDevices.get(deviceId) : undefined;
    if (!dev && !deviceId && code) {
      const candidates = Array.from(nearbyDevices.values())
        .filter((d) => d.deviceId !== excludeDeviceId && d.verificationCode && d.verificationCode === code)
        .sort((a, b) => b.lastSeenMs - a.lastSeenMs);
      dev = candidates[0];
    }

    if (!dev) {
      res.status(404).json({
        ok: false,
        error: deviceId
          ? 'Target device is no longer nearby'
          : 'No open TV or PC matched that 4-digit code',
      });
      return;
    }
    if (
      !dev.verificationCode ||
      dev.verificationCode !== code ||
      (dev.verificationCodeExpiresAtMs && dev.verificationCodeExpiresAtMs < Date.now())
    ) {
      res.status(403).json({ ok: false, error: 'Incorrect or expired 4-digit verification code' });
      return;
    }
    const controlToken = crypto.randomBytes(16).toString('hex');
    dev.pairedTokens.set(controlToken, Date.now() + 30 * 60 * 1000);
    dev.verificationCode = '';
    dev.verificationCodeExpiresAtMs = undefined;
    dev.pendingConnectPrompt = null;
    dev.connectedPhone = {
      label: 'Phone',
      connectedAtMs: Date.now(),
    };
    dev.pendingEvents.push({
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'phone_connected',
      message: 'Phone Connected',
      createdAtMs: Date.now(),
    });
    if (dev.pendingEvents.length > 20) dev.pendingEvents.shift();
    res.json({
      ok: true,
      controlToken,
      device: {
        deviceId: dev.deviceId,
        name: dev.name,
        deviceType: dev.deviceType,
        isPlaying: dev.isPlaying,
        currentTrackTitle: dev.currentTrackTitle,
        lastSeenMs: dev.lastSeenMs,
      },
      remoteState: dev.remoteState,
    });
  });

  app.post('/api/nearby/disconnect', (req: Request, res: Response) => {
    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId : '';
    const controlToken = typeof req.body?.controlToken === 'string' ? req.body.controlToken : '';
    const dev = nearbyDevices.get(deviceId);
    if (dev && dev.pairedTokens.has(controlToken)) {
      dev.pairedTokens.delete(controlToken);
      if (dev.pairedTokens.size === 0) {
        dev.connectedPhone = null;
        dev.verificationCode = '';
        dev.verificationCodeExpiresAtMs = undefined;
        dev.pendingConnectPrompt = null;
      }
      dev.pendingEvents.push({
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'phone_disconnected',
        message: 'Phone Disconnected',
        createdAtMs: Date.now(),
      });
    }
    res.json({ ok: true });
  });

  const ALLOWED_NEARBY_COMMANDS = new Set([
    'playTrack',
    'togglePlay',
    'setPlaying',
    'seek',
    'nextTrack',
    'prevTrack',
    'setShuffle',
    'setRepeat',
    'volume',
    'setMuted',
    'setAudioProfile',
    'setLyricsFormat',
    'setLyricOffset',
    'adjustLyricOffset',
    'setShowTranslatedLyrics',
    'setShowRomanizedLyrics',
    'cycleLyricProvider',
    'refetchLyrics',
    'toggleTrackProvider',
    'resetTrackProviderOverrides',
    'reorderQueuePlayNext',
    'toggleLike',
    'setAutoSongEffects',
    'setAdaptiveAlbumColor',
    'setPlaybackRate',
  ]);

  app.post('/api/nearby/command', (req: Request, res: Response) => {
    const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId : '';
    const controlToken = typeof req.body?.controlToken === 'string' ? req.body.controlToken : '';
    const dev = nearbyDevices.get(deviceId);
    if (!dev) {
      res.status(404).json({ ok: false, error: 'Connected device offline' });
      return;
    }
    const exp = dev.pairedTokens.get(controlToken);
    if (!exp || exp < Date.now()) {
      res.status(403).json({ ok: false, error: 'Session verification expired — reconnect with 4-digit code' });
      return;
    }
    // Refresh paired token TTL on active remote usage
    dev.pairedTokens.set(controlToken, Date.now() + 30 * 60 * 1000);
    const cmdType = typeof req.body?.type === 'string' ? req.body.type : '';
    if (!ALLOWED_NEARBY_COMMANDS.has(cmdType)) {
      res.status(400).json({ ok: false, error: 'Unsupported command' });
      return;
    }
    dev.pendingCommands.push({
      id: `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: cmdType,
      track: req.body?.track,
      time: typeof req.body?.time === 'number' ? req.body.time : undefined,
      volume: typeof req.body?.volume === 'number' ? req.body.volume : undefined,
      muted: typeof req.body?.muted === 'boolean' ? req.body.muted : undefined,
      playing: typeof req.body?.playing === 'boolean' ? req.body.playing : undefined,
      shuffle: typeof req.body?.shuffle === 'boolean' ? req.body.shuffle : undefined,
      repeat: typeof req.body?.repeat === 'string' ? req.body.repeat.slice(0, 12) : undefined,
      audioProfile:
        typeof req.body?.audioProfile === 'string' ? req.body.audioProfile.slice(0, 24) : undefined,
      lyricsFormat:
        typeof req.body?.lyricsFormat === 'string' ? req.body.lyricsFormat.slice(0, 12) : undefined,
      lyricOffset: typeof req.body?.lyricOffset === 'number' ? req.body.lyricOffset : undefined,
      playbackRate:
        typeof req.body?.playbackRate === 'number' && Number.isFinite(req.body.playbackRate)
          ? Math.max(0.5, Math.min(2.0, req.body.playbackRate))
          : undefined,
      delta: typeof req.body?.delta === 'number' ? req.body.delta : undefined,
      enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
      dir: req.body?.dir === 1 || req.body?.dir === -1 ? req.body.dir : undefined,
      providerId:
        typeof req.body?.providerId === 'string' ? req.body.providerId.slice(0, 64) : undefined,
      trackId: typeof req.body?.trackId === 'string' ? req.body.trackId.slice(0, 80) : undefined,
      createdAtMs: Date.now(),
    });
    if (cmdType === 'playTrack' && req.body?.track?.title) {
      const musicTitle = String(req.body.track.title).slice(0, 120);
      const musicArtist = String(req.body.track.artist || 'Unknown Artist').slice(0, 80);
      dev.pendingEvents.push({
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'played',
        message: `Played - ${musicTitle} by ${musicArtist}`,
        trackTitle: musicTitle,
        trackArtist: musicArtist,
        artworkUrl: typeof req.body.track.artworkUrl === 'string' ? req.body.track.artworkUrl : undefined,
        createdAtMs: Date.now(),
      });
    } else if (cmdType === 'setAudioProfile' && typeof req.body?.audioProfile === 'string') {
      const eqLabel = String(req.body.audioProfile).toUpperCase();
      dev.pendingEvents.push({
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'remote_action',
        message: `Studio EQ · ${eqLabel}`,
        createdAtMs: Date.now(),
      });
    }
    if (dev.pendingCommands.length > 40) dev.pendingCommands.shift();
    if (dev.pendingEvents.length > 20) dev.pendingEvents.shift();
    res.json({ ok: true });
  });

  app.get('/api/nearby/remote-state/:deviceId', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const deviceId = String(req.params.deviceId || '');
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const dev = nearbyDevices.get(deviceId);
    if (!dev) {
      res.status(404).json({ ok: false, error: 'Connected device went offline' });
      return;
    }
    const exp = dev.pairedTokens.get(token);
    if (!exp || exp < Date.now()) {
      res.status(403).json({ ok: false, error: 'Remote control session expired' });
      return;
    }
    res.json({
      ok: true,
      device: {
        deviceId: dev.deviceId,
        name: dev.name,
        deviceType: dev.deviceType,
        isPlaying: dev.isPlaying,
        currentTrackTitle: dev.currentTrackTitle,
        lastSeenMs: dev.lastSeenMs,
      },
      remoteState: dev.remoteState,
    });
  });

  app.get('/api/nearby/poll/:deviceId', (req: Request, res: Response) => {
    pruneExpiredSessions();
    const deviceId = String(req.params.deviceId || '');
    const secret = typeof req.query.secret === 'string' ? req.query.secret : '';
    const dev = nearbyDevices.get(deviceId);
    if (!dev || dev.deviceSecret !== secret) {
      res.status(404).json({ ok: false, commands: [], events: [] });
      return;
    }
    dev.lastSeenMs = Date.now();
    const commands = [...dev.pendingCommands];
    const events = [...dev.pendingEvents];
    dev.pendingCommands = [];
    dev.pendingEvents = [];
    res.json({
      ok: true,
      verificationCode: dev.verificationCode,
      pendingConnectPrompt: dev.pendingConnectPrompt,
      connectedPhone: dev.connectedPhone,
      commands,
      events,
    });
  });

  // 10. Strict Authorized Offline Audio Downloader & Exact-Track Binding (Never Substitutes Another Recording)
  function isAllowlistedAudioCdnUrl(rawUrl: string): URL | null {
    if (!rawUrl || rawUrl.length > 1000) return null;
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase();
      const isAllowedHost =
        host === 'dzcdn.net' ||
        host.endsWith('.dzcdn.net') ||
        host === 'audio-ssl.itunes.apple.com' ||
        host.endsWith('.mzstatic.com') ||
        host === 'archive.org' ||
        host.endsWith('.archive.org') ||
        host.endsWith('.audius.co');
      if (parsed.protocol !== 'https:' || !isAllowedHost) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function normalizeAudioMimeType(rawMime: string | null | undefined, fallback = 'audio/mp4'): string {
    const base = (rawMime || '').split(';')[0].trim().toLowerCase();
    if (!base) return fallback;
    if (base === 'audio/x-m4p' || base === 'audio/m4a' || base === 'audio/x-m4a') return 'audio/mp4';
    return base;
  }

  function isAudioResponseContentType(rawMime: string | null | undefined): boolean {
    const base = (rawMime || '').split(';')[0].trim().toLowerCase();
    if (!base) return false;
    if (base.startsWith('text/') || base === 'application/json' || base === 'application/xml') return false;
    return base.startsWith('audio/') || base === 'video/mp4' || base === 'application/octet-stream';
  }

  function classifyAudioKind(sourceTag: string, url: string): 'full' | 'preview_30s' {
    if (sourceTag === 'deezer-id' || sourceTag === 'itunes-id' || sourceTag === 'apple-id') {
      return 'preview_30s';
    }
    const lower = url.toLowerCase();
    if (
      lower.includes('cdns-preview-') ||
      lower.includes('dzcdn.net/stream/c-') ||
      lower.includes('audio-ssl.itunes.apple.com') ||
      lower.includes('mzstatic.com/itunes/assets/audio') ||
      /[/_-]preview[/_.-]/i.test(lower)
    ) {
      return 'preview_30s';
    }
    return 'full';
  }

  async function resolveExactAuthorizedAudioCandidates(
    trackId: string,
    rawStreamUrl: string
  ): Promise<Array<{ url: string; mimeHint: string; sourceTag: string; audioKind: 'full' | 'preview_30s' }>> {
    const candidates: Array<{ url: string; mimeHint: string; sourceTag: string; audioKind: 'full' | 'preview_30s' }> = [];
    const seen = new Set<string>();
    const addCandidate = (url: string | undefined, mimeHint: string, sourceTag: string) => {
      if (!url) return;
      const parsed = isAllowlistedAudioCdnUrl(url);
      if (!parsed) return;
      const clean = parsed.toString();
      if (seen.has(clean)) return;
      seen.add(clean);
      candidates.push({
        url: clean,
        mimeHint,
        sourceTag,
        audioKind: classifyAudioKind(sourceTag, clean),
      });
    };

    // 1. Direct authorized track CDN URL bound to the track object
    addCandidate(rawStreamUrl, 'audio/mp4', 'direct-cdn');

    // 2. Exact Deezer catalog ID lookup (never title/artist search substitution)
    if (trackId.startsWith('dz-')) {
      const dzId = trackId.slice(3).replace(/[^0-9]/g, '');
      if (dzId) {
        const dzTrack = await fetchJsonSafe<{ id?: number; preview?: string }>(
          `https://api.deezer.com/track/${dzId}`,
          undefined,
          5000
        );
        if (dzTrack && String(dzTrack.id || '') === dzId && dzTrack.preview) {
          addCandidate(dzTrack.preview, 'audio/mpeg', 'deezer-id');
        }
      }
    }

    // 3. Exact iTunes catalog ID lookup (never title/artist search substitution)
    if (trackId.startsWith('it-') && !trackId.startsWith('it-rss-')) {
      const itId = trackId.slice(3).replace(/[^0-9]/g, '');
      if (itId) {
        const itLookup = await fetchJsonSafe<{ results?: ITunesResultRaw[] }>(
          `https://itunes.apple.com/lookup?id=${itId}`,
          undefined,
          5000
        );
        const exactItem = (itLookup?.results || []).find((r) => String(r.trackId || '') === itId);
        if (exactItem?.previewUrl) {
          addCandidate(exactItem.previewUrl, 'audio/mp4', 'itunes-id');
        }
      }
    }

    // 4. Exact Apple Music / iTunes RSS catalog Adam ID lookup (strictly matches Adam ID)
    const amMatch = trackId.match(/^(?:am|it-rss)-([a-z]{2}|global)-(\d+)$/i);
    if (amMatch) {
      const storefront = amMatch[1].toLowerCase() === 'global' ? 'us' : amMatch[1].toLowerCase();
      const adamId = amMatch[2];
      const itLookup = await fetchJsonSafe<{ results?: ITunesResultRaw[] }>(
        `https://itunes.apple.com/lookup?id=${adamId}&country=${encodeURIComponent(storefront)}`,
        undefined,
        5000
      );
      const exactItem = (itLookup?.results || []).find((r) => String(r.trackId || '') === adamId);
      if (exactItem?.previewUrl) {
        addCandidate(exactItem.previewUrl, 'audio/mp4', 'apple-id');
      }
    }

    return candidates;
  }

  const authorizedAudioBufferCache = new Map<
    string,
    { buffer: Buffer; mimeType: string; audioSource: string; audioKind: 'full' | 'preview_30s'; createdAtMs: number }
  >();

  function sendBufferedAudioWithRange(
    req: Request,
    res: Response,
    entry: { buffer: Buffer; mimeType: string; audioSource?: string; audioKind?: 'full' | 'preview_30s' }
  ) {
    const total = entry.buffer.byteLength;
    const rangeHeader = req.headers.range;
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    if (entry.audioSource) {
      res.setHeader('X-Raarkk-Audio-Source', entry.audioSource);
    }
    res.setHeader('X-Raarkk-Audio-Kind', entry.audioKind || 'full');
    res.setHeader('Access-Control-Expose-Headers', 'X-Raarkk-Audio-Source, X-Raarkk-Audio-Kind');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');

    if (rangeHeader) {
      const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        const start = match[1] ? Number(match[1]) : 0;
        const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
        if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && start < total) {
          const slice = entry.buffer.subarray(start, end + 1);
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(slice.byteLength));
          res.end(slice);
          return;
        }
      }
    }

    res.status(200);
    res.setHeader('Content-Length', String(total));
    res.end(entry.buffer);
  }

  app.get('/api/audio/download', async (req: Request, res: Response) => {
    const trackId = typeof req.query.trackId === 'string' ? req.query.trackId.trim().slice(0, 128) : '';
    const rawStreamUrl = typeof req.query.streamUrl === 'string' ? req.query.streamUrl.trim() : '';

    if (!trackId) {
      res.status(400).json({ ok: false, error: 'Missing trackId for offline audio download.' });
      return;
    }

    const parsedDirect = isAllowlistedAudioCdnUrl(rawStreamUrl);
    const cacheKey = `v3:${trackId}:${parsedDirect ? parsedDirect.hostname + parsedDirect.pathname : 'catalog'}`;
    const cachedAudio = authorizedAudioBufferCache.get(cacheKey);
    if (cachedAudio && Date.now() - cachedAudio.createdAtMs < 10 * 60 * 1000) {
      sendBufferedAudioWithRange(req, res, cachedAudio);
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120000);
    res.on('close', () => {
      if (!res.writableEnded) {
        clearTimeout(timeout);
        controller.abort();
      }
    });

    try {
      const cdnCandidates = await resolveExactAuthorizedAudioCandidates(trackId, rawStreamUrl);
      if (cdnCandidates.length === 0) {
        clearTimeout(timeout);
        res.status(422).json({
          ok: false,
          error:
            'This track only supports live streaming playback and does not provide an authorized downloadable audio file.',
        });
        return;
      }

      let downloaded: { buffer: Buffer; mimeType: string; audioSource: string; audioKind: 'full' | 'preview_30s' } | null = null;
      for (const cand of cdnCandidates) {
        if (controller.signal.aborted) break;
        try {
          const upstream = await fetch(cand.url, { signal: controller.signal });
          if (!upstream.ok) {
            await upstream.body?.cancel().catch(() => {});
            continue;
          }
          const rawCt = upstream.headers.get('content-type');
          if (rawCt && !isAudioResponseContentType(rawCt)) {
            await upstream.body?.cancel().catch(() => {});
            continue;
          }
          const buf = Buffer.from(await upstream.arrayBuffer());
          if (buf.byteLength < 1024) continue;
          downloaded = {
            buffer: buf,
            mimeType: normalizeAudioMimeType(rawCt, cand.mimeHint),
            audioSource: cand.sourceTag,
            audioKind: cand.audioKind,
          };
          break;
        } catch {
          // try next exact catalog candidate
        }
      }

      clearTimeout(timeout);
      if (!downloaded) {
        res.status(404).json({
          ok: false,
          error: 'No authorized downloadable audio stream is currently reachable for this exact track.',
        });
        return;
      }

      if (authorizedAudioBufferCache.size >= 16) {
        const oldestKey = authorizedAudioBufferCache.keys().next().value;
        if (oldestKey) authorizedAudioBufferCache.delete(oldestKey);
      }
      authorizedAudioBufferCache.set(cacheKey, {
        ...downloaded,
        createdAtMs: Date.now(),
      });

      sendBufferedAudioWithRange(req, res, downloaded);
    } catch {
      clearTimeout(timeout);
      if (!res.headersSent) {
        res.status(502).json({ ok: false, error: 'Failed while downloading authorized audio stream' });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // 11. SSRF-safe Audio Stream Proxy (allowlisted audio CDNs only; exact-ID refresh only, never substitutes another track)
  app.get('/api/audio-proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const trackId = typeof req.query.trackId === 'string' ? req.query.trackId.trim().slice(0, 128) : '';

    const parsed = isAllowlistedAudioCdnUrl(rawUrl);
    if (!parsed) {
      res.status(403).json({ error: 'Audio host not allowlisted or invalid URL' });
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      let upstream = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: req.headers.range ? { Range: String(req.headers.range) } : undefined,
      });

      if ((!upstream.ok || !upstream.body) && trackId) {
        await upstream.body?.cancel().catch(() => {});
        const refreshed = await resolveExactAuthorizedAudioCandidates(trackId, '');
        for (const cand of refreshed) {
          const retry = await fetch(cand.url, {
            signal: controller.signal,
            headers: req.headers.range ? { Range: String(req.headers.range) } : undefined,
          });
          if (retry.ok && retry.body) {
            upstream = retry;
            break;
          }
          await retry.body?.cancel().catch(() => {});
        }
      }
      clearTimeout(timer);

      if (!upstream.ok || !upstream.body) {
        res.status(upstream.status || 502).end();
        return;
      }

      const rawCt = upstream.headers.get('content-type');
      if (rawCt && !isAudioResponseContentType(rawCt)) {
        await upstream.body.cancel().catch(() => {});
        res.status(502).json({ error: 'Upstream response was not an audio stream' });
        return;
      }

      const contentType = normalizeAudioMimeType(rawCt, 'audio/mpeg');
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Access-Control-Allow-Origin', '*');
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      res.setHeader('Accept-Ranges', 'bytes');

      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.send(buffer);
    } catch {
      res.status(502).json({ error: 'Upstream audio stream unavailable' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Raarkk live server running on port ${PORT}`);
  });
}

createApp();
