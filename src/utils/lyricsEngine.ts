import {
  CompactWordLyricsDoc,
  CompactWordLyricsLine,
  LyricLine,
  WordTiming,
} from '../types/music';

/**
 * O(log N) binary search for the active lyric line given playback position in seconds.
 * Assumes `lines` is sorted ascending by `time`.
 * Returns -1 if `timeSec` is before the first line or list is empty.
 */
export function binarySearchLineIndex(lines: readonly LyricLine[], timeSec: number): number {
  const len = lines.length;
  if (len === 0) return -1;
  if (timeSec < lines[0].time) return -1;
  if (timeSec >= lines[len - 1].time) return len - 1;

  let lo = 0;
  let hi = len - 1;
  let best = 0;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const t = lines[mid].time;
    if (t <= timeSec) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

/**
 * O(log N) binary search for the active word inside a line's explicit `words` array.
 * Returns -1 when playback is before the first word, or the last started word index <= `timeSec`.
 */
export function binarySearchWordIndex(words: readonly WordTiming[], timeSec: number): number {
  const len = words.length;
  if (len === 0) return -1;
  if (timeSec < words[0].start) return -1;
  if (timeSec >= words[len - 1].start) return len - 1;

  let lo = 0;
  let hi = len - 1;
  let best = 0;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid].start <= timeSec) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

/**
 * Serializes LyricLine[] into the compact JSON word-level structure.
 * Never fabricates word timings when accurate word timestamps are unavailable.
 */
export function toCompactWordLyricsDoc(
  lines: readonly LyricLine[],
  meta?: { trackId?: string; youtubeVideoId?: string }
): CompactWordLyricsDoc {
  const sorted = [...lines].sort((a, b) => a.time - b.time);
  let hasWordTimings = false;

  const compactLines: CompactWordLyricsLine[] = sorted.map((line, order) => {
    const hasRealWords = Array.isArray(line.words) && line.words.length > 0 && !line.isPause;
    if (hasRealWords) hasWordTimings = true;

    const entry: CompactWordLyricsLine = {
      o: order,
      t: Number(line.time.toFixed(3)),
      s: line.text,
    };

    if (typeof line.stopTime === 'number' && Number.isFinite(line.stopTime)) {
      entry.e = Number(line.stopTime.toFixed(3));
    }
    if (line.isPause) {
      entry.p = true;
    }
    if (line.translation) {
      entry.tr = line.translation;
    }
    if (hasRealWords && line.words) {
      entry.w = line.words.map((w) =>
        w.romanized
          ? [w.text, Number(w.start.toFixed(3)), Number(w.end.toFixed(3)), w.romanized]
          : [w.text, Number(w.start.toFixed(3)), Number(w.end.toFixed(3))]
      );
    }

    return entry;
  });

  return {
    v: 1,
    ...(meta?.trackId ? { trackId: meta.trackId } : {}),
    ...(meta?.youtubeVideoId ? { youtubeVideoId: meta.youtubeVideoId } : {}),
    hasWordTimings,
    lines: compactLines,
  };
}

/**
 * Restores LyricLine[] from a CompactWordLyricsDoc in strict line order (`o`).
 */
export function fromCompactWordLyricsDoc(doc: CompactWordLyricsDoc): {
  lines: LyricLine[];
  hasWordTimings: boolean;
} {
  if (!doc || !Array.isArray(doc.lines)) {
    return { lines: [], hasWordTimings: false };
  }

  const ordered = [...doc.lines].sort((a, b) => {
    const oa = typeof a.o === 'number' ? a.o : 0;
    const ob = typeof b.o === 'number' ? b.o : 0;
    if (oa !== ob) return oa - ob;
    return (a.t || 0) - (b.t || 0);
  });

  let detectedWords = false;
  const lines: LyricLine[] = ordered.map((item, idx) => {
    const words: WordTiming[] | undefined =
      Array.isArray(item.w) && item.w.length > 0
        ? item.w
            .filter((tuple) => Array.isArray(tuple) && tuple.length >= 3 && typeof tuple[0] === 'string')
            .map((tuple) => {
              const start = Number(tuple[1]) || 0;
              const end = Math.max(start + 0.05, Number(tuple[2]) || start + 0.35);
              return {
                text: tuple[0],
                start: Number(start.toFixed(3)),
                end: Number(end.toFixed(3)),
                ...(typeof tuple[3] === 'string' && tuple[3] ? { romanized: tuple[3] } : {}),
              };
            })
        : undefined;

    if (words && words.length > 0) detectedWords = true;

    return {
      id: `cw-${idx}-${Math.round((item.t || 0) * 100)}`,
      time: Number((Number(item.t) || 0).toFixed(3)),
      ...(typeof item.e === 'number' && Number.isFinite(item.e)
        ? { stopTime: Number(item.e.toFixed(3)) }
        : {}),
      ...(item.p ? { isPause: true } : {}),
      text: item.s || (words ? words.map((w) => w.text).join(' ') : ''),
      ...(item.tr ? { translation: item.tr } : {}),
      ...(words && words.length > 0 ? { words } : {}),
    };
  });

  return {
    lines,
    hasWordTimings: Boolean(doc.hasWordTimings && detectedWords) || detectedWords,
  };
}

/**
 * Parses a raw compact JSON lyrics string if valid. Returns null if not compact lyrics JSON.
 */
export function parseCompactWordLyricsJson(raw: string): {
  doc: CompactWordLyricsDoc;
  lines: LyricLine[];
  hasWordTimings: boolean;
} | null {
  const trimmed = (raw || '').trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<CompactWordLyricsDoc>;
    if (!parsed || !Array.isArray(parsed.lines)) return null;
    const valid = parsed.lines.every(
      (line) =>
        line &&
        typeof line === 'object' &&
        typeof line.t === 'number' &&
        typeof line.s === 'string'
    );
    if (!valid) return null;
    const normalizedDoc: CompactWordLyricsDoc = {
      v: 1,
      trackId: typeof parsed.trackId === 'string' ? parsed.trackId : undefined,
      youtubeVideoId: typeof parsed.youtubeVideoId === 'string' ? parsed.youtubeVideoId : undefined,
      hasWordTimings: Boolean(parsed.hasWordTimings),
      lines: parsed.lines,
    };
    const { lines, hasWordTimings } = fromCompactWordLyricsDoc(normalizedDoc);
    return {
      doc: { ...normalizedDoc, hasWordTimings },
      lines,
      hasWordTimings,
    };
  } catch {
    return null;
  }
}

export function trackHasWordTimings(lines: readonly LyricLine[]): boolean {
  return lines.some((l) => !l.isPause && Array.isArray(l.words) && l.words.length > 0);
}
