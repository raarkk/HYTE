import express from 'express';
import type { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface LiveTrackDto {
  id: string;
  source: 'youtube' | 'deezer' | 'itunes';
  youtubeVideoId?: string;
  streamUrl?: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  albumId?: string;
  duration: number;
  durationFormatted: string;
  artworkUrl: string;
  artworkAlt: string;
  bpm: number | null;
  chartRank?: number;
  dominantColor: string;
  secondaryColor: string;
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
}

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
    ['#38bdf8', '#c0d8e8'],
    ['#60a5fa', '#e2e8f0'],
    ['#818cf8', '#7dd3fc'],
    ['#f43f5e', '#fbbf24'],
    ['#0ea5e9', '#bae6fd'],
    ['#a855f7', '#38bdf8'],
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
  if (!raw.trackId || !raw.trackName || !raw.previewUrl) return null;
  const duration = Math.round((raw.trackTimeMillis || 30000) / 1000);
  const artwork = (raw.artworkUrl100 || '').replace('100x100bb', '600x600bb');
  const colors = pickSeededColor(`${raw.trackId}-${raw.trackName}`);
  return {
    id: `it-${raw.trackId}`,
    source: 'itunes',
    streamUrl: raw.previewUrl,
    title: raw.trackName,
    artist: raw.artistName || 'Unknown Artist',
    artistId: raw.artistId ? `it-artist-${raw.artistId}` : 'unknown-artist',
    album: raw.collectionName || 'Single',
    albumId: raw.collectionId ? `it-album-${raw.collectionId}` : undefined,
    duration,
    durationFormatted: formatDuration(duration),
    artworkUrl: artwork,
    artworkAlt: `${raw.trackName} by ${raw.artistName || 'Artist'}`,
    bpm: null,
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

interface YouTubeResolvedVideo {
  videoId: string;
  title: string;
  artist: string;
  duration: number;
  artworkUrl: string;
}

const ytResolveCache = new Map<string, YouTubeResolvedVideo>();

function setYtResolveCache(key: string, val: YouTubeResolvedVideo) {
  if (ytResolveCache.size >= 500) {
    const firstKey = ytResolveCache.keys().next().value;
    if (firstKey) ytResolveCache.delete(firstKey);
  }
  ytResolveCache.set(key, val);
}

async function fetchJsonSafe<T>(url: string, headers?: Record<string, string>): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function searchYouTubeWeb(rawQuery: string, maxResults = 8): Promise<YouTubeResolvedVideo[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(rawQuery)}`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      }
    );
    clearTimeout(timer);
    if (!res.ok) return [];
    const html = await res.text();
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
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
        ?.contents || [];
    const videos: YouTubeResolvedVideo[] = [];

    for (const sec of sections) {
      for (const item of sec?.itemSectionRenderer?.contents || []) {
        const vr = item.videoRenderer;
        if (!vr?.videoId) continue;
        const duration = parseLengthText(vr.lengthText?.simpleText);
        // Skip YouTube Shorts / tiny snippets (< 55s) and long livestreams (> 20m)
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

        videos.push({
          videoId: vr.videoId,
          title,
          artist,
          duration,
          artworkUrl,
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
      const vidParams = new URLSearchParams({
        part: 'contentDetails',
        id: videoIds.join(','),
        key: apiKey,
      });
      const vidData = await fetchJsonSafe<{
        items?: Array<{ id?: string; contentDetails?: { duration?: string } }>;
      }>(`https://www.googleapis.com/youtube/v3/videos?${vidParams.toString()}`);
      for (const v of vidData?.items || []) {
        if (v.id && v.contentDetails?.duration) {
          durations.set(v.id, parseIsoDuration(v.contentDetails.duration));
        }
      }

      const apiVideos = items
        .filter((i) => i.id?.videoId && i.snippet?.title)
        .map((i) => {
          const videoId = i.id!.videoId!;
          const duration = durations.get(videoId) || 0;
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
  };
}

async function resolveFullYouTubeMatch(
  title: string,
  artist: string,
  durationHint = 0
): Promise<YouTubeResolvedVideo | null> {
  const cleanTitle = title
    .replace(/\(official.*?\)|\[official.*?\]|\(feat\..*?\)|\(with.*?\)/gi, '')
    .trim();
  const cacheKey = `${cleanTitle.toLowerCase()}::${artist.toLowerCase()}`;
  const cached = ytResolveCache.get(cacheKey);
  if (cached) return cached;

  const query = `${cleanTitle || title} ${artist} official audio`.trim();
  const candidates = await searchYouTubeUnified(query, 6);
  if (candidates.length === 0) return null;

  const scored = candidates
    .map((c) => {
      let score = 0;
      const lower = c.title.toLowerCase();
      const artistLower = c.artist.toLowerCase();
      if (c.duration >= 60 && c.duration <= 660) score += 100;
      if (lower.includes('official audio') || lower.includes('audio')) score += 25;
      if (lower.includes('lyrics') || artistLower.includes(artist.toLowerCase().split(' ')[0])) {
        score += 15;
      }
      if (
        (lower.includes('cover') && !title.toLowerCase().includes('cover')) ||
        (lower.includes('karaoke') && !title.toLowerCase().includes('karaoke')) ||
        (lower.includes('slowed') && !title.toLowerCase().includes('slowed')) ||
        (lower.includes('sped up') && !title.toLowerCase().includes('sped up'))
      ) {
        score -= 45;
      }
      if (durationHint > 45 && c.duration > 0) {
        score -= Math.min(45, Math.abs(c.duration - durationHint) / 3);
      }
      return { candidate: c, score };
    })
    .sort((a, b) => b.score - a.score);

  const best = scored[0]?.candidate || null;
  if (best) setYtResolveCache(cacheKey, best);
  return best;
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
  // Estimate natural vocal phrase duration so instrumental breaks don't stretch the final word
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

function parseLrcLyrics(
  syncedLrc: string | null | undefined,
  plainLyrics: string | null | undefined,
  durationSec: number
): { status: 'synced' | 'plain'; lines: Array<{ id: string; time: number; text: string; words?: Array<{ text: string; start: number; end: number }> }> } {
  if (syncedLrc && syncedLrc.trim()) {
    const rawLines = syncedLrc.split(/\r?\n/);
    const parsed: Array<{ time: number; text: string; explicitWords?: Array<{ text: string; start: number; end: number }> }> = [];
    const tagRegex = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
    const wordTagRegex = /<(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?>([^<]*)/g;

    for (const raw of rawLines) {
      const timestamps: number[] = [];
      let match: RegExpExecArray | null;
      tagRegex.lastIndex = 0;
      while ((match = tagRegex.exec(raw)) !== null) {
        const min = Number(match[1]);
        const sec = Number(match[2]);
        const fracRaw = match[3] || '0';
        const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
        timestamps.push(Number((min * 60 + sec + frac).toFixed(3)));
      }
      if (timestamps.length === 0) continue;

      const body = raw.replace(tagRegex, '').trim();
      if (!body) continue;

      // Check for enhanced LRC word tags <mm:ss.xx>word
      const explicitWords: Array<{ text: string; start: number; end: number }> = [];
      wordTagRegex.lastIndex = 0;
      let wMatch: RegExpExecArray | null;
      while ((wMatch = wordTagRegex.exec(body)) !== null) {
        const wMin = Number(wMatch[1]);
        const wSec = Number(wMatch[2]);
        const wFracRaw = wMatch[3] || '0';
        const wFrac = Number(wFracRaw) / Math.pow(10, wFracRaw.length);
        const wStart = Number((wMin * 60 + wSec + wFrac).toFixed(3));
        const wordText = wMatch[4].trim();
        if (wordText) {
          explicitWords.push({ text: wordText, start: wStart, end: Number((wStart + 0.42).toFixed(3)) });
        }
      }

      const cleanText = body.replace(/<\d{1,3}:\d{2}(?:\.\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim();
      for (const ts of timestamps) {
        parsed.push({
          time: ts,
          text: cleanText,
          explicitWords: explicitWords.length > 0 ? explicitWords : undefined,
        });
      }
    }

    parsed.sort((a, b) => a.time - b.time);

    const lines = parsed.map((item, idx) => {
      const nextTime =
        idx + 1 < parsed.length
          ? parsed[idx + 1].time
          : Math.max(item.time + 4.0, durationSec || item.time + 5.0);
      const span = Math.max(0.7, Math.min(10, nextTime - item.time));

      let words = item.explicitWords;
      if (!words) {
        const tokens = item.text.split(/\s+/).filter(Boolean);
        words = buildProportionalWords(tokens, item.time, span);
      } else {
        words = words.map((w, wIdx) => ({
          ...w,
          end:
            wIdx + 1 < words!.length
              ? Math.max(w.start + 0.08, words![wIdx + 1].start)
              : Number(Math.min(item.time + span, Math.max(w.start + 0.35, w.start + 0.7)).toFixed(3)),
        }));
      }

      return {
        id: `lrc-${idx}-${Math.round(item.time * 100)}`,
        time: Number(item.time.toFixed(2)),
        text: item.text,
        words,
      };
    });

    if (lines.length > 0) {
      return { status: 'synced', lines };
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
      lines: textLines.map((text, idx) => {
        const start = Number((idx * step).toFixed(2));
        const tokens = text.split(/\s+/).filter(Boolean);
        return {
          id: `plain-${idx}`,
          time: start,
          text,
          words: buildProportionalWords(tokens, start, step),
        };
      }),
    };
  }

  return { status: 'plain', lines: [] };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      youtubeConfigured: true,
      youtubeDataApiKeyPresent: Boolean(
        process.env.YOUTUBE_DATA_API_KEY &&
          process.env.YOUTUBE_DATA_API_KEY !== 'MY_YOUTUBE_DATA_API_KEY'
      ),
    });
  });

  // 1. Live Discovery Feed (Deezer Global Charts + Full YouTube Audio + Real BPMs)
  app.get('/api/discover', async (_req: Request, res: Response) => {
    const chartData = await fetchJsonSafe<{
      tracks?: { data?: DeezerTrackRaw[] };
      albums?: { data?: DeezerAlbumRaw[] };
    }>('https://api.deezer.com/chart/0?limit=18');

    const rawTracks = chartData?.tracks?.data || [];
    const bpmMap = rawTracks.length > 0 ? await enrichDeezerTrackBpms(rawTracks, 12) : new Map();

    let trendingTracks: LiveTrackDto[] = rawTracks.map((t) =>
      mapDeezerTrack(t, bpmMap.get(t.id) ?? null)
    );

    // Fallback to live iTunes Search if Deezer chart is temporarily unreachable
    if (trendingTracks.length === 0) {
      const itunesRes = await fetchJsonSafe<{ results?: ITunesResultRaw[] }>(
        'https://itunes.apple.com/search?term=top+hits&media=music&entity=song&limit=18'
      );
      trendingTracks = (itunesRes?.results || [])
        .map(mapITunesTrack)
        .filter((x): x is LiveTrackDto => Boolean(x));
    }

    // Resolve full-length YouTube Video IDs in parallel for top chart tracks (3.5s cap)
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

    const rawAlbums = chartData?.albums?.data || [];
    const topAlbums = rawAlbums.slice(0, 12).map((alb) => ({
      id: `dz-album-${alb.id}`,
      title: alb.title,
      artist: alb.artist?.name || 'Various Artists',
      artistId: alb.artist?.id ? `dz-artist-${alb.artist.id}` : 'unknown-artist',
      artworkUrl: alb.cover_xl || alb.cover_big || alb.cover_medium || '',
      firstTrack: trendingTracks.find((t) => t.artistId === `dz-artist-${alb.artist?.id}`),
    }));

    // Build 4 live dynamic Mixes directly from live chart & genre slices
    const [popRes, electroRes] = await Promise.all([
      fetchJsonSafe<{ data?: DeezerTrackRaw[] }>('https://api.deezer.com/search/track?q=pop+hits&limit=6'),
      fetchJsonSafe<{ data?: DeezerTrackRaw[] }>('https://api.deezer.com/search/track?q=electronic+chill&limit=6'),
    ]);

    const popTracks = (popRes?.data || []).map((t) => mapDeezerTrack(t));
    const electroTracks = (electroRes?.data || []).map((t) => mapDeezerTrack(t));

    const liveMixes = [
      {
        id: 'live-chart-mix',
        mixNumber: 1,
        title: 'Global Chart Mix',
        artistsSubtitle: trendingTracks
          .slice(0, 3)
          .map((t) => t.artist)
          .join(', '),
        artworkUrl: trendingTracks[0]?.artworkUrl || '',
        tracks: trendingTracks.slice(0, 6),
        accentColor: '#38bdf8',
      },
      {
        id: 'live-pop-mix',
        mixNumber: 2,
        title: 'Pop Momentum Mix',
        artistsSubtitle: (popTracks.length > 0 ? popTracks : trendingTracks.slice(3, 6))
          .slice(0, 3)
          .map((t) => t.artist)
          .join(', '),
        artworkUrl: popTracks[0]?.artworkUrl || trendingTracks[1]?.artworkUrl || '',
        tracks: popTracks.length > 0 ? popTracks : trendingTracks.slice(3, 9),
        accentColor: '#60a5fa',
      },
      {
        id: 'live-electro-mix',
        mixNumber: 3,
        title: 'Electronic Pulse Mix',
        artistsSubtitle: (electroTracks.length > 0 ? electroTracks : trendingTracks.slice(6, 9))
          .slice(0, 3)
          .map((t) => t.artist)
          .join(', '),
        artworkUrl: electroTracks[0]?.artworkUrl || trendingTracks[2]?.artworkUrl || '',
        tracks: electroTracks.length > 0 ? electroTracks : trendingTracks.slice(6, 12),
        accentColor: '#818cf8',
      },
      {
        id: 'live-rising-mix',
        mixNumber: 4,
        title: 'Rising Hits Mix',
        artistsSubtitle: trendingTracks
          .slice(6, 9)
          .map((t) => t.artist)
          .join(', '),
        artworkUrl: trendingTracks[6]?.artworkUrl || trendingTracks[0]?.artworkUrl || '',
        tracks: trendingTracks.slice(6, 12),
        accentColor: '#c0d8e8',
      },
    ].filter((m) => m.tracks.length > 0);

    res.json({
      trendingTracks,
      topAlbums,
      liveMixes,
    });
  });

  // 2. Live Full-Length YouTube Resolver (for Deezer/iTunes tracks)
  app.get('/api/youtube/resolve', async (req: Request, res: Response) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 100) : '';
    const durationHint = Number(req.query.duration) || 0;

    if (!title) {
      res.status(400).json({ ok: false, error: 'Missing track title' });
      return;
    }

    const yt = await resolveFullYouTubeMatch(title, artist, durationHint);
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

  // 3. Live Multi-Source Search (Full YouTube Songs + Deezer BPM + iTunes)
  app.get('/api/youtube/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    if (!rawQuery) {
      res.json({ source: 'empty', results: [] });
      return;
    }

    const [ytVideos, dzRaw, itunesRaw] = await Promise.all([
      searchYouTubeUnified(`${rawQuery} official audio`, 10),
      fetchJsonSafe<{ data?: DeezerTrackRaw[] }>(
        `https://api.deezer.com/search/track?q=${encodeURIComponent(rawQuery)}&limit=8`
      ),
      fetchJsonSafe<{ results?: ITunesResultRaw[] }>(
        `https://itunes.apple.com/search?term=${encodeURIComponent(rawQuery)}&media=music&entity=song&limit=6`
      ),
    ]);

    const dzList = dzRaw?.data || [];
    const bpmMap = dzList.length > 0 ? await enrichDeezerTrackBpms(dzList, 6) : new Map();
    const dzTracks = dzList.map((t) => mapDeezerTrack(t, bpmMap.get(t.id) ?? null));
    const itTracks = (itunesRaw?.results || [])
      .map(mapITunesTrack)
      .filter((x): x is LiveTrackDto => Boolean(x));

    const ytResults = ytVideos.map(mapYouTubeVideoToDto);

    // Attach real Deezer BPM/artwork/artistId to YouTube full-length results
    const enrichedYt = ytResults.map((yt) => {
      const match = dzTracks.find(
        (dz) =>
          yt.title.toLowerCase().includes(dz.title.toLowerCase()) ||
          dz.title.toLowerCase().includes(yt.title.toLowerCase().split('(')[0].trim())
      );
      return {
        ...yt,
        bpm: match?.bpm ?? null,
        streamUrl: match?.streamUrl,
        artworkUrl: match?.artworkUrl || yt.artworkUrl,
        artistId: match?.artistId || yt.artistId,
      };
    });

    // Attach primary YouTube full-length videoId to matching Deezer tracks so even Deezer picks play full length
    const enrichedDz = dzTracks.map((dz) => {
      const ytMatch = ytVideos.find(
        (y) =>
          y.title.toLowerCase().includes(dz.title.toLowerCase().split('(')[0].trim()) ||
          dz.title.toLowerCase().includes(y.title.toLowerCase().split('-').pop()?.trim() || '')
      );
      return ytMatch
        ? {
            ...dz,
            youtubeVideoId: ytMatch.videoId,
            duration: ytMatch.duration || dz.duration,
            durationFormatted: formatDuration(ytMatch.duration || dz.duration),
          }
        : dz;
    });

    const combined = [...enrichedYt, ...enrichedDz, ...(dzTracks.length < 4 ? itTracks : [])];
    const sourceLabel =
      enrichedYt.length > 0
        ? 'youtube_api'
        : enrichedDz.length > 0
        ? 'deezer_live'
        : itTracks.length > 0
        ? 'itunes_live'
        : 'empty';

    res.json({
      source: sourceLabel,
      results: combined.slice(0, 18),
    });
  });

  // 4. Real Track Details & BPM Lookup
  app.get('/api/track/:id', async (req: Request, res: Response) => {
    const rawId = typeof req.params.id === 'string' ? req.params.id.slice(0, 80) : '';
    const dzMatch = rawId.match(/^dz-(\d+)$/);
    if (!dzMatch) {
      res.json({ bpm: null });
      return;
    }
    const detail = await fetchJsonSafe<DeezerTrackRaw>(
      `https://api.deezer.com/track/${dzMatch[1]}`
    );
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

  // 5. Live Artist Profile (Followers, Top Tracks, Albums)
  app.get('/api/artist/:id', async (req: Request, res: Response) => {
    const rawId = typeof req.params.id === 'string' ? req.params.id.slice(0, 80) : '';
    const artistNameQuery =
      typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 80) : '';

    let deezerArtistId: string | null = null;
    const dzMatch = rawId.match(/^dz-artist-(\d+)$/);
    if (dzMatch) {
      deezerArtistId = dzMatch[1];
    } else if (artistNameQuery) {
      const searchRes = await fetchJsonSafe<{
        data?: Array<{ id: number; name: string }>;
      }>(`https://api.deezer.com/search/artist?q=${encodeURIComponent(artistNameQuery)}&limit=1`);
      if (searchRes?.data?.[0]?.id) {
        deezerArtistId = String(searchRes.data[0].id);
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
          `https://api.deezer.com/artist/${deezerArtistId}/top?limit=12`
        ),
        fetchJsonSafe<{ data?: DeezerAlbumRaw[] }>(
          `https://api.deezer.com/artist/${deezerArtistId}/albums?limit=10`
        ),
      ]);

      if (artistInfo) {
        const rawTop = topRes?.data || [];
        const bpmMap = rawTop.length > 0 ? await enrichDeezerTrackBpms(rawTop, 8) : new Map();
        const topTracks = rawTop.map((t) => mapDeezerTrack(t, bpmMap.get(t.id) ?? null));
        const albums = (albumsRes?.data || []).map((a) => ({
          id: `dz-album-${a.id}`,
          title: a.title,
          artist: artistInfo.name,
          artistId: `dz-artist-${artistInfo.id}`,
          artworkUrl: a.cover_xl || a.cover_big || a.cover_medium || '',
          firstTrack: topTracks[0],
        }));
        const followers = Number(artistInfo.nb_fan || 0);

        res.json({
          id: `dz-artist-${artistInfo.id}`,
          name: artistInfo.name,
          verified: followers >= 50000,
          followers,
          followersFormatted: followers.toLocaleString(),
          albumCount: artistInfo.nb_album || albums.length,
          avatarUrl: artistInfo.picture_xl || artistInfo.picture_big || artistInfo.picture_medium || '',
          heroImage:
            topTracks[0]?.artworkUrl || artistInfo.picture_xl || artistInfo.picture_big || '',
          source: 'deezer',
          topTracks,
          albums,
        });
        return;
      }
    }

    // Fallback to live iTunes artist lookup if query name exists
    if (artistNameQuery) {
      const itRes = await fetchJsonSafe<{ results?: ITunesResultRaw[] }>(
        `https://itunes.apple.com/search?term=${encodeURIComponent(artistNameQuery)}&media=music&entity=song&limit=10`
      );
      const tracks = (itRes?.results || [])
        .map(mapITunesTrack)
        .filter((x): x is LiveTrackDto => Boolean(x));
      if (tracks.length > 0) {
        res.json({
          id: rawId || `it-artist-${encodeURIComponent(artistNameQuery)}`,
          name: tracks[0].artist,
          verified: true,
          followers: 0,
          followersFormatted: 'Live Catalog',
          albumCount: tracks.length,
          avatarUrl: tracks[0].artworkUrl,
          heroImage: tracks[0].artworkUrl,
          source: 'itunes',
          topTracks: tracks,
          albums: [],
        });
        return;
      }
    }

    res.status(404).json({ error: 'Artist not found' });
  });

  // 6. Live Timed Lyrics Search via LRCLIB (Duration-Ranked + Syllable-Weighted WBW)
  app.get('/api/lyrics/fetch', async (req: Request, res: Response) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 120) : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 100) : '';
    const duration = Number(req.query.duration) || 0;
    const providerNickname =
      typeof req.query.provider === 'string' ? req.query.provider.slice(0, 40) : 'Unison';

    if (!title) {
      res.json({ status: 'empty', matches: [], lines: [] });
      return;
    }

    // Strip YouTube/streaming suffixes like "(Official Audio)", "[Official Video]", "(feat. ...)"
    const cleanTitle = title
      .replace(/\(official.*?\)|\[official.*?\]|\(lyric.*?\)|\[lyric.*?\]|\(feat\..*?\)|\(with.*?\)|\[.*?audio.*?\]/gi, '')
      .replace(/\s+-\s+official.*$/i, '')
      .trim();

    // If title has "Artist - Song", try extracting the song portion too
    const dashParts = cleanTitle.split(' - ');
    const queryTrack =
      dashParts.length >= 2 && artist && dashParts[0].toLowerCase().includes(artist.toLowerCase().split(' ')[0])
        ? dashParts.slice(1).join(' - ').trim()
        : cleanTitle || title;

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

    let lrcRecords = await fetchJsonSafe<LrcRecord[]>(
      `https://lrclib.net/api/search?${searchParams.toString()}`,
      { 'User-Agent': 'HyteMusic/2.0 (https://hyte-music.app)' }
    );

    if ((!lrcRecords || lrcRecords.length === 0) && artist) {
      lrcRecords = await fetchJsonSafe<LrcRecord[]>(
        `https://lrclib.net/api/search?q=${encodeURIComponent(`${queryTrack} ${artist}`)}`,
        { 'User-Agent': 'HyteMusic/2.0 (https://hyte-music.app)' }
      );
    }

    const nicknames = [
      providerNickname,
      'Unison',
      'Cadence',
      'EchoVault',
      'Sonneta',
      'VelvetSync',
      'PulseLine',
      'ChromaVerse',
      'Harmonia',
    ];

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
      .slice(0, 8);

    const matches = scoredRecords
      .map(({ rec }, idx) => {
        const parsed = parseLrcLyrics(
          rec.syncedLyrics,
          rec.plainLyrics,
          rec.duration || duration
        );
        return {
          id: `match-${rec.id}`,
          providerNickname: nicknames[idx] || providerNickname,
          format: parsed.status === 'synced' ? ('wbw' as const) : ('lbl' as const),
          status: parsed.status,
          lines: parsed.lines,
        };
      })
      .filter((m) => m.lines.length > 0);

    if (matches.length === 0) {
      res.json({
        status: 'empty',
        provider: providerNickname,
        matches: [],
        lines: [],
      });
      return;
    }

    res.json({
      status: matches[0].status,
      provider: matches[0].providerNickname,
      format: matches[0].format,
      matches,
      lines: matches[0].lines,
    });
  });

  // 6. SSRF-safe Audio Stream Proxy (allowlisted audio CDNs only) for Web Audio AnalyserNode FFT
  app.get('/api/audio-proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 1000) {
      res.status(400).json({ error: 'Invalid audio url' });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'Malformed url' });
      return;
    }

    const host = parsed.hostname.toLowerCase();
    const isAllowedHost =
      host === 'dzcdn.net' ||
      host.endsWith('.dzcdn.net') ||
      host === 'audio-ssl.itunes.apple.com' ||
      host.endsWith('.mzstatic.com');

    if (parsed.protocol !== 'https:' || !isAllowedHost) {
      res.status(403).json({ error: 'Audio host not allowlisted' });
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: req.headers.range ? { Range: String(req.headers.range) } : undefined,
      });
      clearTimeout(timer);

      if (!upstream.ok || !upstream.body) {
        res.status(upstream.status || 502).end();
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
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
    console.log(`Hyte Music live server running on port ${PORT}`);
  });
}

createApp();
