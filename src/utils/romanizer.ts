import type { WordTiming } from '../types/music';

const KANA_DIGRAPHS: Record<string, string> = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  キャ: 'kya', キュ: 'kyu', キョ: 'kyo',
  ギャ: 'gya', ギュ: 'gyu', ギョ: 'gyo',
  シャ: 'sha', シュ: 'shu', ショ: 'sho',
  ジャ: 'ja', ジュ: 'ju', ジョ: 'jo',
  チャ: 'cha', チュ: 'chu', チョ: 'cho',
  ニャ: 'nya', ニュ: 'nyu', ニョ: 'nyo',
  ヒャ: 'hya', ヒュ: 'hyu', ヒョ: 'hyo',
  ビャ: 'bya', ビュ: 'byu', ビョ: 'byo',
  ピャ: 'pya', ピュ: 'pyu', ピョ: 'pyo',
  ミャ: 'mya', ミュ: 'myu', ミョ: 'myo',
  リャ: 'rya', リュ: 'ryu', リョ: 'ryo',
  ファ: 'fa', フィ: 'fi', フェ: 'fe', フォ: 'fo',
  ティ: 'ti', ディ: 'di', デュ: 'dyu', トゥ: 'tu',
  ウィ: 'wi', ウェ: 'we', ウォ: 'wo',
  ヴァ: 'va', ヴィ: 'vi', ヴ: 'vu', ヴェ: 've', ヴォ: 'vo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  てぃ: 'ti', でぃ: 'di', うぃ: 'wi', うぇ: 'we', うぉ: 'wo',
};

const KANA_MONOGRAPHS: Record<string, string> = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'wo', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ゃ: 'ya', ゅ: 'yu', ょ: 'yo',
  ア: 'a', イ: 'i', ウ: 'u', エ: 'e', オ: 'o',
  カ: 'ka', キ: 'ki', ク: 'ku', ケ: 'ke', コ: 'ko',
  サ: 'sa', シ: 'shi', ス: 'su', セ: 'se', ソ: 'so',
  タ: 'ta', チ: 'chi', ツ: 'tsu', テ: 'te', ト: 'to',
  ナ: 'na', ニ: 'ni', ヌ: 'nu', ネ: 'ne', ノ: 'no',
  ハ: 'ha', ヒ: 'hi', フ: 'fu', ヘ: 'he', ホ: 'ho',
  マ: 'ma', ミ: 'mi', ム: 'mu', メ: 'me', モ: 'mo',
  ヤ: 'ya', ユ: 'yu', ヨ: 'yo',
  ラ: 'ra', リ: 'ri', ル: 'ru', レ: 're', ロ: 'ro',
  ワ: 'wa', ヲ: 'wo', ン: 'n',
  ガ: 'ga', ギ: 'gi', グ: 'gu', ゲ: 'ge', ゴ: 'go',
  ザ: 'za', ジ: 'ji', ズ: 'zu', ゼ: 'ze', ゾ: 'zo',
  ダ: 'da', ヂ: 'ji', ヅ: 'zu', デ: 'de', ド: 'do',
  バ: 'ba', ビ: 'bi', ブ: 'bu', ベ: 'be', ボ: 'bo',
  パ: 'pa', ピ: 'pi', プ: 'pu', ペ: 'pe', ポ: 'po',
  ァ: 'a', ィ: 'i', ゥ: 'u', ェ: 'e', ォ: 'o',
  ャ: 'ya', ュ: 'yu', ョ: 'yo',
};

const HANGUL_INITIALS = [
  'g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's',
  'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h',
];
const HANGUL_MEDIALS = [
  'a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa',
  'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i',
];
const HANGUL_FINALS = [
  '', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'l',
  'l', 'l', 'l', 'l', 'l', 'l', 'm', 'p', 'p', 't',
  't', 'ng', 't', 't', 'k', 't', 'p', 't',
];

export function romanizeHangulText(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const idx = code - 0xac00;
      const ini = Math.floor(idx / 588);
      const med = Math.floor((idx % 588) / 28);
      const fin = idx % 28;
      out += (HANGUL_INITIALS[ini] || '') + (HANGUL_MEDIALS[med] || '') + (HANGUL_FINALS[fin] || '');
    } else {
      out += input[i];
    }
  }
  return out;
}

export function romanizeKanaText(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === 'っ' || ch === 'ッ') {
      const nextPair = input.slice(i + 1, i + 3);
      const nextOne = input[i + 1] || '';
      const nextRom = KANA_DIGRAPHS[nextPair] || KANA_MONOGRAPHS[nextOne] || '';
      if (nextRom && /^[a-z]/i.test(nextRom)) {
        out += nextRom[0] === 'c' ? 't' : nextRom[0];
      }
      continue;
    }
    if (ch === 'ー') {
      const prevVowel = out.match(/[aeiou]$/i)?.[0];
      if (prevVowel) out += prevVowel;
      continue;
    }
    const pair = input.slice(i, i + 2);
    if (KANA_DIGRAPHS[pair]) {
      out += KANA_DIGRAPHS[pair];
      i += 1;
      continue;
    }
    if (KANA_MONOGRAPHS[ch]) {
      out += KANA_MONOGRAPHS[ch];
      continue;
    }
    out += ch;
  }
  return out;
}

export function hasNonLatinScript(text: string): boolean {
  return /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF\u0E00-\u0E7F\u0600-\u06FF\u0900-\u097F]/.test(
    text
  );
}

export function hasKanjiOrHanzi(text: string): boolean {
  return /[\u4E00-\u9FFF]/.test(text);
}

/**
 * Deterministically romanizes pure Kana / Hangul word tokens locally.
 * Returns undefined if the word contains Kanji/Hanzi/Cyrillic/etc. that needs server reading,
 * or if the word is already pure Latin/English.
 */
export function romanizeWordLocally(rawToken: string): string | undefined {
  const token = (rawToken || '').trim();
  if (!token || !hasNonLatinScript(token)) return undefined;
  // If token contains Kanji/Hanzi/non-Kana-non-Hangul script, let server reading fill it cleanly
  if (/[\u4E00-\u9FFF\u0400-\u04FF\u0E00-\u0E7F\u0600-\u06FF\u0900-\u097F]/.test(token)) {
    return undefined;
  }
  let rom = romanizeHangulText(token);
  rom = romanizeKanaText(rom);
  const cleaned = rom.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim();
  if (!cleaned || hasNonLatinScript(cleaned)) return undefined;
  return cleaned;
}

export function enrichWordsWithLocalRomanization(words: WordTiming[]): WordTiming[] {
  return words.map((w) => {
    if (w.romanized) return w;
    const local = romanizeWordLocally(w.text);
    return local ? { ...w, romanized: local } : w;
  });
}

/**
 * Aligns a line-level romanization string returned by an external reading API
 * across an existing WordTiming[] array.
 */
export function alignRomanizedLineToWords(
  words: WordTiming[],
  romanizedLine: string
): WordTiming[] {
  const cleanLine = (romanizedLine || '').trim();
  if (!cleanLine || words.length === 0) return words;

  const romTokens = cleanLine.split(/\s+/).filter(Boolean);
  if (romTokens.length === 0) return words;

  // Exact word count match: 1-to-1 mapping
  if (romTokens.length === words.length) {
    return words.map((w, idx) => {
      if (w.romanized) return w;
      if (!hasNonLatinScript(w.text)) return w;
      const rom = romTokens[idx]?.replace(/^[^\p{L}\p{N}'-]+|[^\p{L}\p{N}'-]+$/gu, '');
      return rom ? { ...w, romanized: rom } : w;
    });
  }

  // Only non-Latin words get slots proportionally if counts differ
  const nonLatinIndices = words
    .map((w, idx) => (hasNonLatinScript(w.text) && !w.romanized ? idx : -1))
    .filter((i) => i >= 0);

  if (nonLatinIndices.length === 0) return words;

  // Single token line or single unromanized chunk gets the full remaining reading cleanly
  if (nonLatinIndices.length === 1) {
    const targetIdx = nonLatinIndices[0];
    return words.map((w, i) => (i === targetIdx ? { ...w, romanized: cleanLine } : w));
  }

  // Distribute romTokens proportionally across non-Latin word weights (by character length)
  const weights = words.map((w) => Math.max(1, w.text.replace(/\s+/g, '').length));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  let tokenCursor = 0;

  return words.map((w, idx) => {
    if (!hasNonLatinScript(w.text)) {
      // Advance cursor slightly if English word also appeared in romanized line
      if (
        tokenCursor < romTokens.length &&
        romTokens[tokenCursor].toLowerCase().replace(/[^a-z0-9]/g, '') ===
          w.text.toLowerCase().replace(/[^a-z0-9]/g, '')
      ) {
        tokenCursor += 1;
      }
      return w;
    }
    if (w.romanized) {
      const localCount = Math.max(1, w.romanized.split(/\s+/).length);
      tokenCursor = Math.min(romTokens.length, tokenCursor + localCount);
      return w;
    }

    const remainingWords = words.length - idx;
    const remainingTokens = Math.max(0, romTokens.length - tokenCursor);
    if (remainingTokens <= 0) return w;

    const share =
      idx === words.length - 1
        ? remainingTokens
        : Math.max(
            1,
            Math.min(
              remainingTokens - (remainingWords - 1) > 0
                ? remainingTokens - (remainingWords - 1)
                : 1,
              Math.round((weights[idx] / totalWeight) * romTokens.length)
            )
          );
    const slice = romTokens.slice(tokenCursor, tokenCursor + share).join(' ');
    tokenCursor += share;
    const localFallback = romanizeWordLocally(w.text);
    const chosen = slice || localFallback;
    return chosen ? { ...w, romanized: chosen } : w;
  });
}
