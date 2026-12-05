import { AppFontId, ChartCountryCode, LyricProviderConfig, ThemeId } from '../types/music';

export const DEFAULT_PROVIDERS: LyricProviderConfig[] = [
  {
    id: 'unison',
    nickname: 'Unison',
    maintainer: 'Haimiya',
    code: 'UN',
    tag: 'PRIMARY · LBL/WBW',
    description: 'High-precision live LRC & Studio word cadence index (Unison - Haimiya)',
    enabled: true,
    supportsWordByWord: true,
  },
  {
    id: 'lyrica',
    nickname: 'Lyrica',
    maintainer: 'Kurose',
    code: 'LY',
    tag: 'LIVE · MULTILINGUAL',
    description: 'Live J-Pop, K-Pop & global timed syllable feed (Lyrica - Kurose)',
    enabled: true,
    supportsWordByWord: true,
  },
  {
    id: 'lyrics-ovh-mb',
    nickname: 'lyrics.ovh + MusicBrainz',
    maintainer: 'MusicBrainz Index',
    code: 'MB',
    tag: 'CANONICAL · LBL',
    description: 'Canonical recording lookup via MusicBrainz paired with lyrics.ovh',
    enabled: true,
    supportsWordByWord: false,
  },
  {
    id: 'lyricdisplay',
    nickname: 'LyricDisplay',
    maintainer: 'Guardz',
    code: 'LD',
    tag: 'TV STAGE · LBL',
    description: 'Zero-drift large-screen display LRC matcher (LyricDisplay - Guardz)',
    enabled: true,
    supportsWordByWord: true,
  },
  {
    id: 'airlyrics',
    nickname: 'AirLyrics',
    maintainer: 'Ya-hoo~',
    code: 'AL',
    tag: 'FAST RELAY',
    description: 'Low-latency live vocal timestamp mirror (AirLyrics - Ya-hoo~)',
    enabled: true,
    supportsWordByWord: true,
  },
  {
    id: 'lyrics-finder',
    nickname: 'Lyrics-Finder',
    maintainer: 'Mio',
    code: 'LF',
    tag: 'SMART QUERY',
    description: 'Fuzzy title & artist phonetic verse resolver (Lyrics-Finder - Mio)',
    enabled: true,
    supportsWordByWord: false,
  },
  {
    id: 'lyric-api-go',
    nickname: 'lyric-api-go',
    maintainer: 'Leonora',
    code: 'LG',
    tag: 'HIGH SPEED',
    description: 'Fast clean-title lyric API resolver (lyric-api-go - Leonora)',
    enabled: true,
    supportsWordByWord: false,
  },
  {
    id: 'echovault',
    nickname: 'EchoVault',
    maintainer: 'Community',
    code: 'EV',
    tag: 'OPEN ARCHIVE',
    description: 'Community timestamped LRC fallback repository',
    enabled: true,
    supportsWordByWord: false,
  },
];

export const CHART_COUNTRIES: Array<{
  code: ChartCountryCode;
  label: string;
  appleStorefront: string;
}> = [
  { code: 'PH', label: 'Philippines', appleStorefront: 'ph' },
  { code: 'US', label: 'United States', appleStorefront: 'us' },
  { code: 'JP', label: 'Japan', appleStorefront: 'jp' },
  { code: 'KR', label: 'South Korea', appleStorefront: 'kr' },
  { code: 'GB', label: 'United Kingdom', appleStorefront: 'gb' },
  { code: 'AU', label: 'Australia', appleStorefront: 'au' },
  { code: 'DE', label: 'Germany', appleStorefront: 'de' },
  { code: 'BR', label: 'Brazil', appleStorefront: 'br' },
  { code: 'GLOBAL', label: 'Global', appleStorefront: 'us' },
];

export const APP_THEMES: Array<{
  id: ThemeId;
  name: string;
  subtitle: string;
  swatch: [string, string, string];
  isLight?: boolean;
}> = [
  { id: 'raarkk-silver', name: 'Black & Silver', subtitle: 'Raarkk Glass Default', swatch: ['#060608', '#e2e8f0', '#94a3b8'] },
  { id: 'glacier', name: 'Glacier Blue & Silver', subtitle: 'Frosted Ice Accent', swatch: ['#0a0e1a', '#7dd3fc', '#c0d8e8'] },
  { id: 'obsidian', name: 'Obsidian Void', subtitle: 'Deep OLED Night', swatch: ['#05070d', '#38bdf8', '#94a3b8'] },
  { id: 'daylight', name: 'Silver Daylight', subtitle: 'Crisp Light Mode', swatch: ['#f1f5f9', '#1e293b', '#64748b'], isLight: true },
  { id: 'neon-aurora', name: 'Neon Aurora', subtitle: 'Electric Cyan & Violet', swatch: ['#090b1a', '#22d3ee', '#a855f7'] },
  { id: 'crimson-dusk', name: 'Crimson Dusk', subtitle: 'Warm Velvet Cinema', swatch: ['#1c0909', '#f87171', '#fbbf24'] },
  { id: 'amber-gold', name: 'Amber Studio', subtitle: 'Burnished Gold', swatch: ['#161006', '#fbbf24', '#d6d3d1'] },
  { id: 'emerald-mist', name: 'Emerald Mist', subtitle: 'Deep Botanical Teal', swatch: ['#061614', '#34d399', '#a7f3d0'] },
  { id: 'rose-quartz', name: 'Rose Platinum', subtitle: 'Soft Rose & Silver', swatch: ['#180c14', '#f472b6', '#e2e8f0'] },
  { id: 'cobalt-pulse', name: 'Cobalt Pulse', subtitle: 'Hyper Cobalt Titanium', swatch: ['#081026', '#60a5fa', '#e0f2fe'] },
  { id: 'monochrome', name: 'Carbon Silver', subtitle: 'Minimalist Mono', swatch: ['#111113', '#f4f4f5', '#a1a1aa'] },
];

const CJK_FALLBACK = '"Noto Sans KR", "Noto Sans JP", "Apple SD Gothic Neo", "Malgun Gothic", "Hiragino Sans", sans-serif';

export const APP_FONTS: Array<{
  id: AppFontId;
  name: string;
  subtitle: string;
  displayStack: string;
  bodyStack: string;
}> = [
  {
    id: 'outfit',
    name: 'Outfit Studio',
    subtitle: 'Crisp geometric silver default',
    displayStack: `"Outfit", "Plus Jakarta Sans", ${CJK_FALLBACK}`,
    bodyStack: `"Plus Jakarta Sans", "Outfit", ${CJK_FALLBACK}`,
  },
  {
    id: 'plus-jakarta',
    name: 'Plus Jakarta',
    subtitle: 'Balanced editorial legibility',
    displayStack: `"Plus Jakarta Sans", "Outfit", ${CJK_FALLBACK}`,
    bodyStack: `"Plus Jakarta Sans", ${CJK_FALLBACK}`,
  },
  {
    id: 'bricolage',
    name: 'Bricolage Grotesque',
    subtitle: 'Expressive indie & city-pop display',
    displayStack: `"Bricolage Grotesque", "Outfit", ${CJK_FALLBACK}`,
    bodyStack: `"Manrope", "Plus Jakarta Sans", ${CJK_FALLBACK}`,
  },
  {
    id: 'manrope',
    name: 'Manrope Clean',
    subtitle: 'Architectural wide-screen clarity',
    displayStack: `"Manrope", "Outfit", ${CJK_FALLBACK}`,
    bodyStack: `"Manrope", ${CJK_FALLBACK}`,
  },
  {
    id: 'syne',
    name: 'Syne Avant',
    subtitle: 'Bold avant-garde stage headlines',
    displayStack: `"Syne", "Outfit", ${CJK_FALLBACK}`,
    bodyStack: `"Plus Jakarta Sans", ${CJK_FALLBACK}`,
  },
  {
    id: 'cormorant',
    name: 'Cormorant Editorial',
    subtitle: 'High-contrast acoustic serif',
    displayStack: `"Cormorant Garamond", Georgia, ${CJK_FALLBACK}`,
    bodyStack: `"Plus Jakarta Sans", ${CJK_FALLBACK}`,
  },
  {
    id: 'jetbrains',
    name: 'JetBrains Mono',
    subtitle: 'Precision synthwave monospace',
    displayStack: `"JetBrains Mono", "Noto Sans KR", "Noto Sans JP", monospace`,
    bodyStack: `"JetBrains Mono", "Plus Jakarta Sans", ${CJK_FALLBACK}`,
  },
];

