import { LyricProviderConfig, PlayerDesignId, ThemeId } from '../types/music';

// 8 Original Nicknamed Lyric Providers (no third-party brand names exposed)
export const DEFAULT_PROVIDERS: LyricProviderConfig[] = [
  {
    id: 'unison',
    nickname: 'Unison',
    code: 'UN',
    tag: 'PRIMARY · WBW',
    description: 'Live timed lyric matching with word-by-word cadence pacing',
    enabled: true,
    supportsWordByWord: true,
  },
  {
    id: 'cadence',
    nickname: 'Cadence',
    code: 'CD',
    tag: 'SYLLABLE SYNC',
    description: 'Beat-aligned live syllable timing across track timestamps',
    enabled: true,
    supportsWordByWord: true,
  },
  {
    id: 'echovault',
    nickname: 'EchoVault',
    code: 'EV',
    tag: 'OPEN ARCHIVE',
    description: 'Live community time-stamped LRC vault',
    enabled: true,
    supportsWordByWord: false,
  },
  {
    id: 'sonneta',
    nickname: 'Sonneta',
    code: 'SN',
    tag: 'MULTILINGUAL',
    description: 'Original script and multilingual timed lyric index',
    enabled: true,
    supportsWordByWord: true,
  },
  {
    id: 'velvetsync',
    nickname: 'VelvetSync',
    code: 'VS',
    tag: 'STUDIO GRADE',
    description: 'Duration-matched live vocal timestamp alignment',
    enabled: true,
    supportsWordByWord: true,
  },
  {
    id: 'pulseline',
    nickname: 'PulseLine',
    code: 'PL',
    tag: 'FAST LBL',
    description: 'Low-latency live line-by-line lyric stream',
    enabled: true,
    supportsWordByWord: false,
  },
  {
    id: 'chromaverse',
    nickname: 'ChromaVerse',
    code: 'CV',
    tag: 'KARAOKE WBW',
    description: 'Color-swept live word highlighting feed',
    enabled: true,
    supportsWordByWord: true,
  },
  {
    id: 'harmonia',
    nickname: 'Harmonia',
    code: 'HM',
    tag: 'PLAIN + LRC',
    description: 'Full live verse & chorus fallback archive',
    enabled: true,
    supportsWordByWord: false,
  },
];

export const APP_THEMES: Array<{
  id: ThemeId;
  name: string;
  subtitle: string;
  swatch: [string, string, string];
  isLight?: boolean;
}> = [
  { id: 'glacier', name: 'Glacier Blue & Silver', subtitle: 'Native Default', swatch: ['#0a0e1a', '#7dd3fc', '#c0d8e8'] },
  { id: 'obsidian', name: 'Obsidian Void', subtitle: 'Pure Deep OLED', swatch: ['#05070d', '#38bdf8', '#94a3b8'] },
  { id: 'daylight', name: 'Silver Daylight', subtitle: 'Crisp Light Mode', swatch: ['#f1f5f9', '#0284c7', '#475569'], isLight: true },
  { id: 'neon-aurora', name: 'Neon Aurora', subtitle: 'Electric Cyan & Violet', swatch: ['#090b1a', '#22d3ee', '#a855f7'] },
  { id: 'crimson-dusk', name: 'Crimson Dusk', subtitle: 'Warm Velvet Cinema', swatch: ['#1c0909', '#f87171', '#fbbf24'] },
  { id: 'amber-gold', name: 'Amber Studio', subtitle: 'Burnished Gold', swatch: ['#161006', '#fbbf24', '#d6d3d1'] },
  { id: 'emerald-mist', name: 'Emerald Mist', subtitle: 'Deep Botanical Teal', swatch: ['#061614', '#34d399', '#a7f3d0'] },
  { id: 'rose-quartz', name: 'Rose Platinum', subtitle: 'Soft Rose & Silver', swatch: ['#180c14', '#f472b6', '#e2e8f0'] },
  { id: 'cobalt-pulse', name: 'Cobalt Pulse', subtitle: 'Hyper Cobalt Titanium', swatch: ['#081026', '#60a5fa', '#e0f2fe'] },
  { id: 'monochrome', name: 'Carbon Silver', subtitle: 'Minimalist Mono', swatch: ['#111113', '#f4f4f5', '#a1a1aa'] },
];

export const PLAYER_DESIGNS: Array<{
  id: PlayerDesignId;
  name: string;
  description: string;
}> = [
  { id: 'screenshot-split', name: '1. Split Cinema & Lyrics', description: 'Dual-column artwork + spinning diamond & giant synced lyrics' },
  { id: 'spinning-diamond', name: '2. Diamond Halo Stage', description: 'Oversized rotating Blue-Silver diamond backdrop behind album art' },
  { id: 'compact-focus', name: '3. Compact Centerpiece', description: 'Clean floating card artwork with minimal inline controls' },
  { id: 'vinyl-turntable', name: '4. Vinyl Turntable', description: 'Spinning grooved record emerging from album sleeve while playing' },
  { id: 'prism-glass', name: '5. Frosted Prism Glass', description: 'Refractive crystal framing with live BPM telemetry' },
  { id: 'kinetic-waveform', name: '6. Kinetic Spectrum', description: 'Live reactive audio frequency bars synchronized to playback' },
  { id: 'cinema-widescreen', name: '7. Cinema Widescreen', description: 'Edge-to-edge ambient artwork with bold bottom lyric ticker' },
  { id: 'minimalist-mono', name: '8. Editorial Minimal', description: 'Architectural hairlines and crisp monospace timing readouts' },
  { id: 'aurora-halo', name: '9. Aurora Concentric', description: 'Multi-ring radial glow shifting with album cover palette' },
  { id: 'studio-teleprompter', name: '10. Studio Teleprompter', description: 'Giant 3-line karaoke spotlight with word-by-word sweep' },
];
