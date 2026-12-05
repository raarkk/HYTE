import { LyricLine, WordTiming } from '../types/music';
import { enrichWordsWithLocalRomanization } from './romanizer';
import { parseCompactWordLyricsJson } from './lyricsEngine';

function computeWordWeights(tokens: string[]): number[] {
  return tokens.map((w) => {
    const alpha = w.replace(/[^a-zA-Z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]/g, '');
    const syllables = Math.max(1, (alpha.match(/[aeiouy]+/gi) || []).length);
    const charLen = Math.max(1, alpha.length);
    const punctPause = /[,;:]$/.test(w) ? 1.4 : /[.!?…]$/.test(w) ? 2.2 : 0;
    return Math.max(1.5, syllables * 1.35 + charLen * 0.42 + punctPause);
  });
}

export function buildProportionalWords(
  tokens: string[],
  startSec: number,
  maxLineSpan: number
): WordTiming[] {
  if (tokens.length === 0) return [];
  const weights = computeWordWeights(tokens);
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
  const naturalPhraseSec = Math.max(1.0, Math.min(6.8, totalWeight * 0.145 + 0.32));
  const vocalSpan = Math.max(0.65, Math.min(maxLineSpan * 0.94, naturalPhraseSec));

  let cursor = startSec;
  const raw = tokens.map((wordText, idx) => {
    const sliceDur = (weights[idx] / totalWeight) * vocalSpan;
    const wStart = Number(cursor.toFixed(3));
    cursor += sliceDur;
    const wEnd = Number(cursor.toFixed(3));
    return { text: wordText, start: wStart, end: wEnd };
  });
  return enrichWordsWithLocalRomanization(raw);
}

function parseTimestampParts(a: string, b: string, c?: string, d?: string): number {
  if (d !== undefined) {
    // [hh:mm:ss.frac]
    const hrs = Number(a);
    const min = Number(b);
    const sec = Number(c || '0');
    const frac = d ? Number(d) / Math.pow(10, d.length) : 0;
    return Number((hrs * 3600 + min * 60 + sec + frac).toFixed(3));
  }
  const min = Number(a);
  const sec = Number(b);
  const frac = c ? Number(c) / Math.pow(10, c.length) : 0;
  return Number((min * 60 + sec + frac).toFixed(3));
}

function parseTagSeconds(rawInner: string): number | null {
  const m = /^(?:(\d{1,2}):(\d{2}):(\d{2})\.(\d{1,3})|(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?)$/.exec(
    rawInner.trim()
  );
  if (!m) return null;
  if (m[1] !== undefined) {
    return parseTimestampParts(m[1], m[2], m[3], m[4]);
  }
  return parseTimestampParts(m[5], m[6], m[7] || '0');
}

const METADATA_TAG_RE = /^(ti|ar|al|au|by|length|offset|re|ve|tool|#):/i;
const ANY_TAG_RE = /\[([^\]]+)\]|<([^>]+)>|\{([^}]+)\}/g;

export function parseLrcTextContent(
  rawText: string,
  durationSec = 180
): { status: 'synced' | 'plain' | 'empty'; hasWordTags: boolean; lines: LyricLine[] } {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return { status: 'empty', hasWordTags: false, lines: [] };

  // Auto-detect Compact Word-Level JSON lyrics format
  if (trimmed.startsWith('{')) {
    const jsonParsed = parseCompactWordLyricsJson(trimmed);
    if (jsonParsed && jsonParsed.lines.length > 0) {
      return {
        status: 'synced',
        hasWordTags: jsonParsed.hasWordTimings,
        lines: jsonParsed.lines,
      };
    }
  }

  const rawLines = trimmed.split(/\r?\n/);
  const parsed: Array<{
    time: number;
    stopTime?: number;
    isPause?: boolean;
    text: string;
    translation?: string;
    explicitWords?: WordTiming[];
  }> = [];

  // Unbracketed timestamps like "01:23 Lyric", "01:23.45 - Lyric", "1:02:03.25 Lyric"
  const bareTimestampRegex =
    /^\s*(?:(\d{1,2}):(\d{2}):(\d{2})\.(\d{1,3})|(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?)(?:\s*[-–—|]?\s+)(.+)$/;
  let foundWordTags = false;

  for (const raw of rawLines) {
    const trimmedLine = raw.trim();
    if (!trimmedLine) continue;

    // Skip metadata headers such as [ti:...], [ar:...], [offset:...]
    if (/^\[[a-zA-Z#]{1,12}:.*\]$/.test(trimmedLine) && parseTagSeconds(trimmedLine.slice(1, -1)) === null) {
      continue;
    }

    // Collect leading line timestamps (e.g. [00:12.00][01:02.00] or {00:12.00} or <00:12.00>)
    const leadingTimestamps: number[] = [];
    let cursor = 0;
    let firstInlineTime: number | null = null;
    while (cursor < trimmedLine.length) {
      const rest = trimmedLine.slice(cursor);
      const wsMatch = /^\s+/.exec(rest);
      if (wsMatch) {
        cursor += wsMatch[0].length;
        continue;
      }
      const leadTag = /^(?:\[([^\]]+)\]|<([^>]+)>|\{([^}]+)\})/.exec(rest);
      if (!leadTag) break;
      const inner = leadTag[1] ?? leadTag[2] ?? leadTag[3] ?? '';
      const sec = parseTagSeconds(inner);
      if (sec === null) break;
      // Treat [ts] as repeating chorus line timestamps; if the line begins directly with <ts> or {ts}, keep it for inline word parsing too
      if (leadTag[1] !== undefined) {
        leadingTimestamps.push(sec);
        cursor += leadTag[0].length;
      } else {
        if (leadingTimestamps.length === 0) {
          firstInlineTime = sec;
        }
        break;
      }
    }

    let body = trimmedLine.slice(cursor).trim();

    if (leadingTimestamps.length === 0 && firstInlineTime === null) {
      const bareMatch = bareTimestampRegex.exec(trimmedLine);
      if (!bareMatch) continue;
      const ts =
        bareMatch[1] !== undefined
          ? parseTimestampParts(bareMatch[1], bareMatch[2], bareMatch[3], bareMatch[4])
          : parseTimestampParts(bareMatch[5], bareMatch[6], bareMatch[7] || '0');
      leadingTimestamps.push(ts);
      body = bareMatch[8].trim();
    }

    const startTimestamps =
      leadingTimestamps.length > 0
        ? leadingTimestamps
        : firstInlineTime !== null
        ? [firstInlineTime]
        : [];
    if (startTimestamps.length === 0) continue;

    // Empty body after timestamp tag marks a vocal pause / instrumental stop cue
    if (!body) {
      for (const ts of startTimestamps) {
        parsed.push({
          time: ts,
          stopTime: ts,
          isPause: true,
          text: '···',
        });
      }
      continue;
    }

    // Parse all tags inside body: timestamps ([], <>, {}) become word cues or trailing stopTime;
    // non-timestamp bracketed text ([...], <...>, {...}) become translations.
    const translationParts: string[] = [];
    const inlineWords: WordTiming[] = [];
    let stopTime: number | undefined;
    let activeWordStart: number | null = null;
    let textBuffer = '';
    let lastEnd = 0;

    ANY_TAG_RE.lastIndex = 0;
    let tagMatch: RegExpExecArray | null;
    while ((tagMatch = ANY_TAG_RE.exec(body)) !== null) {
      const chunkBefore = body.slice(lastEnd, tagMatch.index);
      if (activeWordStart !== null && chunkBefore.trim()) {
        const wordsInChunk = chunkBefore.trim().split(/\s+/).filter(Boolean);
        for (const w of wordsInChunk) {
          inlineWords.push({
            text: w,
            start: activeWordStart,
            end: Number((activeWordStart + 0.42).toFixed(3)),
          });
        }
      }
      textBuffer += chunkBefore;

      const inner = (tagMatch[1] ?? tagMatch[2] ?? tagMatch[3] ?? '').trim();
      const ts = parseTagSeconds(inner);
      if (ts !== null) {
        // Close previous active word end to this timestamp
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
      } else if (inner && !METADATA_TAG_RE.test(inner)) {
        translationParts.push(inner);
      }
      lastEnd = ANY_TAG_RE.lastIndex;
    }

    const tailChunk = body.slice(lastEnd);
    if (activeWordStart !== null && tailChunk.trim()) {
      const tailWords = tailChunk.trim().split(/\s+/).filter(Boolean);
      for (const w of tailWords) {
        inlineWords.push({
          text: w,
          start: activeWordStart,
          end: Number((activeWordStart + 0.45).toFixed(3)),
        });
      }
      // Since text followed the last timestamp, that timestamp was a word start, not a bare stop tag
      stopTime = undefined;
    }
    textBuffer += tailChunk;

    const cleanText = textBuffer.replace(/\s+/g, ' ').trim();
    const translation = translationParts.length > 0 ? translationParts.join(' · ') : undefined;

    if (inlineWords.length > 0) {
      foundWordTags = true;
    }

    const isInstrumentalOnly =
      !cleanText || /^[♪♫~·•—–.\s]+$/.test(cleanText);

    if (isInstrumentalOnly) {
      for (const ts of startTimestamps) {
        parsed.push({
          time: ts,
          stopTime: stopTime ?? ts,
          isPause: true,
          text: '···',
          translation,
        });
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

  if (parsed.length > 0) {
    const lines: LyricLine[] = parsed.map((item, idx) => {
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
          words: [],
        };
      }

      let words = item.explicitWords;
      if (words && words.length > 0) {
        const finalCap =
          item.stopTime !== undefined && item.stopTime > item.time
            ? item.stopTime
            : item.time + span;
        words = enrichWordsWithLocalRomanization(
          words.map((w, wIdx) => ({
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
          }))
        );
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

    return { status: 'synced', hasWordTags: foundWordTags, lines };
  }

  // Plain non-timestamped fallback (ignore [ti:], [ar:], [al:], [offset:] header lines)
  const plainLines = rawLines
    .map((l) => l.trim())
    .filter((l) => Boolean(l) && !/^\[[a-zA-Z#]{1,12}:.*\]$/.test(l));
  if (plainLines.length === 0) {
    return { status: 'empty', hasWordTags: false, lines: [] };
  }

  const totalDur = Math.max(plainLines.length * 3, durationSec || plainLines.length * 4);
  const step = totalDur / Math.max(1, plainLines.length);
  return {
    status: 'plain',
    hasWordTags: false,
    lines: plainLines.map((rawLine, idx) => {
      const start = Number((idx * step).toFixed(2));
      const parts: string[] = [];
      const cleanPlain = rawLine
        .replace(ANY_TAG_RE, (_m, a, b, c) => {
          const inner = (a ?? b ?? c ?? '').trim();
          if (inner && !METADATA_TAG_RE.test(inner)) parts.push(inner);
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
