// Strict Official-Master Audio Verification & Scoring Utility
// Prevents covers, instrumentals, sped-up edits, remixes, and loops from matching official songs.

const NOISE_PATTERNS: Array<{ keyword: string; re: RegExp }> = [
  { keyword: 'sped up', re: /\bsped[\s-]*up\b/i },
  { keyword: 'nightcore', re: /\bnightcore\b/i },
  { keyword: 'slowed', re: /\bslowed\b/i },
  { keyword: 'reverb', re: /\breverb\b/i },
  { keyword: 'karaoke', re: /\bkaraoke\b/i },
  { keyword: 'instrumental', re: /\binstrumental\b|\binst\b\.?|\(inst\)|\[inst\]|off[\s-]*vocal/i },
  { keyword: 'mashup', re: /\bmashup\b/i },
  { keyword: '8d', re: /\b8d\b/i },
  { keyword: 'cover', re: /\bcover\b|covered by|歌ってみた|커버/i },
  { keyword: 'remix', re: /\bremix\b/i },
  { keyword: '1 hour', re: /\b\d+\s*(hour|hr|hours|hrs)\b|\bloop\b/i },
  { keyword: 'teaser', re: /\bteaser\b|\bpreview\b|\bsnippet\b/i },
  { keyword: 'piano', re: /\bpiano\s*(ver|version|cover)\b|\bmusic\s*box\b|\b8[\s-]*bit\b/i },
  { keyword: 'live', re: /\blive\s*(at|in|from|ver|version|performance)\b/i },
];

export function stripTitleParentheticals(title: string): string {
  return (title || '')
    .replace(/\(official.*?\)|\[official.*?\]|\(audio\)|\[audio\]|\(lyric.*?\)|\[lyric.*?\]|\(mv\)|\[mv\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractMatchTokens(input: string): string[] {
  const normalized = (input || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[【】「」『』()\[\]{}・/\\|—–\-_:;,"'!?~♪♫]/g, ' ');
  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  const stopWords = new Set(['the', 'a', 'an', 'of', 'and', 'feat', 'ft', 'official', 'music', 'video', 'audio', 'ver', 'version']);
  const tokens: string[] = [];
  for (const t of rawTokens) {
    if (stopWords.has(t)) continue;
    // Keep CJK characters even if 1 char long (e.g., 踊 / 群青 / 夜)
    const hasCjk = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(t);
    if (hasCjk || t.length >= 2) {
      tokens.push(t);
    }
  }
  return Array.from(new Set(tokens));
}

export function isNoiseAudioCandidate(candTitle: string, reqTitle: string, uploaderName = ''): boolean {
  const combined = `${candTitle || ''} ${uploaderName || ''}`;
  const reqNorm = (reqTitle || '').toLowerCase();
  for (const { keyword, re } of NOISE_PATTERNS) {
    if (re.test(combined) && !reqNorm.includes(keyword)) {
      return true;
    }
  }
  return false;
}

export interface AudioCandidateInput {
  title: string;
  uploader?: string;
  durationSec: number;
}

/**
 * Scores and strictly verifies whether an external audio candidate matches the requested song.
 * Returns -1000 when rejected as a cover, instrumental, sped-up, wrong artist, or mismatched duration.
 */
export function scoreOfficialAudioCandidate(
  cand: AudioCandidateInput,
  reqTitle: string,
  reqArtist: string,
  durationHintSec = 0
): number {
  const candTitle = (cand.title || '').trim();
  const candUploader = (cand.uploader || '').trim();
  if (!candTitle) return -1000;

  if (isNoiseAudioCandidate(candTitle, reqTitle, candUploader)) {
    return -1000;
  }

  const dur = Math.round(cand.durationSec || 0);
  if (durationHintSec > 45 && dur > 0) {
    const diff = Math.abs(dur - durationHintSec);
    if (diff > Math.max(40, durationHintSec * 0.28)) {
      return -1000;
    }
  } else if (dur > 540 && durationHintSec <= 360) {
    return -1000;
  }

  const candTitleNorm = candTitle.toLowerCase().normalize('NFKC');
  const candCombinedNorm = `${candTitle} ${candUploader}`.toLowerCase().normalize('NFKC');

  const cleanReqTitle = stripTitleParentheticals(reqTitle);
  const titleTokens = extractMatchTokens(cleanReqTitle);
  if (titleTokens.length === 0) return -1000;

  let titleHitCount = 0;
  for (const tok of titleTokens) {
    if (candTitleNorm.includes(tok)) {
      titleHitCount += 1;
    }
  }
  const titleRatio = titleHitCount / titleTokens.length;
  if (titleRatio < 0.6) {
    return -1000;
  }

  const artistTokens = extractMatchTokens(reqArtist);
  let artistHits = 0;
  if (artistTokens.length > 0) {
    for (const tok of artistTokens) {
      if (candCombinedNorm.includes(tok)) {
        artistHits += 1;
      }
    }
    if (artistHits === 0) {
      return -1000;
    }
  }

  let score = titleHitCount * 22 + artistHits * 25;
  if (titleRatio === 1) score += 25;
  if (candUploader.toLowerCase().normalize('NFKC').includes(artistTokens[0] || '___')) {
    score += 20;
  }
  if (/official|topic|vevo/i.test(candUploader)) score += 18;
  if (durationHintSec > 45 && dur > 0) {
    const diff = Math.abs(dur - durationHintSec);
    if (diff <= 5) score += 35;
    else if (diff <= 15) score += 22;
    else if (diff <= 28) score += 10;
  }
  return score;
}
