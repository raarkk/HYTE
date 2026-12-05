// Pure utilities & Web Audio crackle synthesizer for the hidden /noescape glitch takeover.

const ZALGO_UP = ['\u030d', '\u030e', '\u0304', '\u0305', '\u033f', '\u0311', '\u0306', '\u0310'];
const ZALGO_MID = ['\u0334', '\u0335', '\u0336', '\u0337', '\u0338'];
const ZALGO_DOWN = ['\u0316', '\u0317', '\u0318', '\u0319', '\u031c', '\u0323', '\u0324', '\u032c'];

const GLITCH_GLYPHS = ['█', '▓', '▒', '░', '∆', 'ø', '×', '≠', '§', '¤'];
const BLOCK_SEQUENCES = ['██▓█', '▓▓▒░', '█░▓█', '████', '▒▓██'];

export const NO_ESCAPE_STATIC_PHRASES = [
  'Keep Listening',
  "Don't stop",
  'You have no escape',
  'Listen to the message of hell',
  'Last',
] as const;

export function pickNoEscapeStaticPhrase(tick: number): string {
  return NO_ESCAPE_STATIC_PHRASES[Math.abs(tick) % NO_ESCAPE_STATIC_PHRASES.length];
}

export function matchesHorrorSearchTrigger(raw: string): 'enter' | 'exit' | null {
  const clean = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!clean) return null;
  if (clean === '/noescape' || clean === 'no escape' || clean === 'noescape') {
    return 'enter';
  }
  if (clean === '/escape') {
    return 'exit';
  }
  return null;
}

const GLYPH_MAP: Record<string, string> = {
  a: '4',
  e: '3',
  i: '¡',
  o: 'ø',
  s: '§',
  t: '†',
  A: 'Λ',
  E: 'Ξ',
  O: 'Ø',
  S: '$',
};

export interface GlitchedTextSegment {
  kind: 'text' | 'blocked';
  content: string;
}

export interface GlitchedLyricResult {
  segments: GlitchedTextSegment[];
  hasBloodSplatter: boolean;
  splatterVariant: 0 | 1 | 2 | 3;
  splatterAnchorPct: number;
  skewDeg: number;
  jitterX: number;
}

export function hashGlitchSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Corrupts normal UI or lyric text into erratic "craziness text" while keeping labels readable.
 */
export function corruptCrazinessText(
  input: string,
  seed: string,
  tick: number,
  level: 'subtle' | 'medium' | 'heavy' = 'medium'
): string {
  if (!input) return input;
  const threshold = level === 'subtle' ? 14 : level === 'medium' ? 28 : 48;
  const maxMarks = level === 'subtle' ? 1 : level === 'medium' ? 2 : 3;
  let out = '';

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === ' ' || ch === '\n' || ch === '\t') {
      out += ch;
      continue;
    }

    const n = hashGlitchSeed(`${seed}:${i}:${tick}`) % 100;
    if (n < threshold) {
      let nextChar = ch;
      if (n % 5 === 0 && GLYPH_MAP[ch]) {
        nextChar = GLYPH_MAP[ch];
      } else if (n % 3 === 0) {
        nextChar = ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase();
      } else if (level === 'heavy' && n % 11 === 0) {
        nextChar = GLITCH_GLYPHS[n % GLITCH_GLYPHS.length];
      }

      out += nextChar;
      const markCount = (n % maxMarks) + 1;
      for (let m = 0; m < markCount; m += 1) {
        const pool =
          m % 3 === 0 ? ZALGO_MID : m % 3 === 1 ? ZALGO_UP : ZALGO_DOWN;
        out += pool[(n + m * 7 + i) % pool.length];
      }
    } else {
      out += ch;
    }
  }

  return out;
}

/**
 * Splits a lyric line into glitched text chunks and opaque/static redacted glitch blocks,
 * and marks lines heavily with crimson blood splatter overlays.
 */
export function buildGlitchedLyricDisplay(
  text: string,
  lineId: string,
  tick: number,
  isActive: boolean,
  isStaticBurst: boolean
): GlitchedLyricResult {
  const baseHash = hashGlitchSeed(`${lineId}:${text}`);
  const timeHash = hashGlitchSeed(`${lineId}:${Math.floor(tick / 2)}`);

  const words = text.split(/(\s+)/);
  const wordIndices: number[] = [];
  for (let i = 0; i < words.length; i += 1) {
    if (words[i].trim().length >= 2) {
      wordIndices.push(i);
    }
  }

  const blockedSet = new Set<number>();
  if (wordIndices.length >= 2) {
    const blockRoll = timeHash % 100;
    const shouldBlock = isStaticBurst || isActive ? blockRoll < 78 : blockRoll < 55;
    if (shouldBlock) {
      const targetIdx = wordIndices[timeHash % wordIndices.length];
      blockedSet.add(targetIdx);
      if (wordIndices.length >= 5 && (timeHash % 11 === 0 || isStaticBurst)) {
        const secondIdx = wordIndices[(timeHash + 3) % wordIndices.length];
        blockedSet.add(secondIdx);
      }
    }
  } else if (words.length === 1 && text.trim().length > 4 && (timeHash % 5 === 0 || isStaticBurst)) {
    blockedSet.add(0);
  }

  const segments: GlitchedTextSegment[] = [];
  let textBuffer = '';

  const flushText = () => {
    if (textBuffer) {
      segments.push({ kind: 'text', content: textBuffer });
      textBuffer = '';
    }
  };

  for (let i = 0; i < words.length; i += 1) {
    const token = words[i];
    if (!token) continue;
    if (blockedSet.has(i)) {
      flushText();
      const pattern = BLOCK_SEQUENCES[(timeHash + i) % BLOCK_SEQUENCES.length];
      const targetLen = Math.max(3, Math.min(8, token.length));
      let blockStr = '';
      while (blockStr.length < targetLen) {
        blockStr += pattern;
      }
      segments.push({ kind: 'blocked', content: blockStr.slice(0, targetLen) });
    } else {
      const corrupted = token.trim()
        ? corruptCrazinessText(
            token,
            `${lineId}:${i}`,
            tick,
            isStaticBurst ? 'heavy' : isActive ? 'medium' : 'subtle'
          )
        : token;
      textBuffer += corrupted;
    }
  }
  flushText();

  // Heavy blood splatters across ~65% of lyric lines (always on active line)
  const hasBloodSplatter = isActive || baseHash % 10 < 7;
  const splatterVariant = (baseHash % 4) as 0 | 1 | 2 | 3;
  const splatterAnchorPct = 10 + (baseHash % 76);
  const skewDeg = isStaticBurst ? ((timeHash % 9) - 4) * 1.4 : ((timeHash % 5) - 2) * 0.45;
  const jitterX = isStaticBurst ? ((timeHash % 15) - 7) * 1.2 : ((timeHash % 5) - 2) * 0.6;

  return {
    segments,
    hasBloodSplatter,
    splatterVariant,
    splatterAnchorPct,
    skewDeg,
    jitterX,
  };
}

let sharedStaticAudioCtx: AudioContext | null = null;
let lastStaticCrackleAt = 0;

export function unlockStaticAudioContext(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedStaticAudioCtx) {
      sharedStaticAudioCtx = new AudioCtx();
    }
    if (sharedStaticAudioCtx.state === 'suspended') {
      void sharedStaticAudioCtx.resume().catch(() => {});
    }
  } catch {
    // Ignore blocked audio context in restricted environments
  }
}

export function triggerStaticCrackleBurst(
  intensity: 'micro' | 'burst' = 'burst',
  muted = false
): void {
  if (muted || typeof window === 'undefined') return;
  const now = Date.now();
  const minCooldownMs = intensity === 'micro' ? 200 : 380;
  if (now - lastStaticCrackleAt < minCooldownMs) return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedStaticAudioCtx) {
      sharedStaticAudioCtx = new AudioCtx();
    }
    const ctx = sharedStaticAudioCtx;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
      return;
    }

    lastStaticCrackleAt = now;

    const durSec = intensity === 'micro' ? 0.06 : 0.16;
    const sampleCount = Math.max(256, Math.floor(ctx.sampleRate * durSec));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = buffer.getChannelData(0);

    for (let i = 0; i < sampleCount; i += 1) {
      const env = 1 - i / sampleCount;
      const spike = Math.random() < 0.1 ? (Math.random() * 2 - 1) * 1.5 : (Math.random() * 2 - 1) * 0.45;
      channel[i] = spike * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = intensity === 'micro' ? 2400 : 1700;
    filter.Q.value = 0.85;

    const gain = ctx.createGain();
    const peakGain = intensity === 'micro' ? 0.025 : 0.05;
    gain.gain.setValueAtTime(peakGain, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0005, ctx.currentTime + durSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  } catch {
    // Non-fatal audio safeguard
  }
}
