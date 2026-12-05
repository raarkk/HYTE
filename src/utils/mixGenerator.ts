import { MixCard, Track } from '../types/music';

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildPersonalizedMixes(
  playHistory: Track[],
  catalogTracks: Track[],
  fallbackMixes: MixCard[],
  seedKey = 'default'
): MixCard[] {
  if (playHistory.length === 0) {
    return fallbackMixes;
  }

  const poolMap = new Map<string, Track>();
  for (const t of [...playHistory, ...catalogTracks]) {
    if (!poolMap.has(t.id)) poolMap.set(t.id, t);
  }
  const fullPool = Array.from(poolMap.values());
  if (fullPool.length === 0) return fallbackMixes;

  const historySig = playHistory
    .slice(0, 8)
    .map((t) => t.id)
    .join('|');
  const rng = createMulberry32(hashString(`${seedKey}::${historySig}`));

  const recentSeeds = deterministicShuffle(playHistory.slice(0, 8), rng).slice(0, 4);
  const mixes: MixCard[] = recentSeeds.map((seed, idx) => {
    const related = fullPool.filter((t) => {
      if (t.id === seed.id) return false;
      const sameArtist = t.artist.toLowerCase() === seed.artist.toLowerCase();
      const sameGenre =
        Boolean(seed.genre && t.genre) &&
        t.genre!.toLowerCase() === seed.genre!.toLowerCase();
      const closeBpm =
        seed.bpm && t.bpm ? Math.abs(seed.bpm - t.bpm) <= 22 : false;
      return sameArtist || sameGenre || closeBpm;
    });

    const chosen = deterministicShuffle(
      [
        seed,
        ...related,
        ...deterministicShuffle(
          fullPool.filter((t) => t.id !== seed.id),
          rng
        ),
      ],
      rng
    )
      .filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i)
      .slice(0, 6);

    const uniqueArtists = Array.from(new Set(chosen.map((t) => t.artist))).slice(0, 3);
    const titleLabel = seed.genre
      ? `${seed.genre} Mix`
      : `Daily Mix ${idx + 1}`;

    return {
      id: `personal-mix-${idx + 1}-${seed.id.slice(0, 8)}`,
      mixNumber: idx + 1,
      title: idx === 0 ? `Daily Mix 1` : titleLabel,
      artistsSubtitle: uniqueArtists.join(', '),
      artworkUrl: chosen[0]?.artworkUrl || seed.artworkUrl,
      tracks: chosen,
      accentColor: chosen[0]?.dominantColor || seed.dominantColor || '#e2e8f0',
      seedLabel: `Inspired by ${seed.artist}`,
    };
  });

  // Pad up to 4 mixes using chart mixes cleanly
  let cursor = 0;
  while (mixes.length < 4 && fallbackMixes[cursor]) {
    const fb = fallbackMixes[cursor];
    mixes.push({
      ...fb,
      mixNumber: mixes.length + 1,
      tracks: deterministicShuffle(fb.tracks, rng),
    });
    cursor++;
  }

  return mixes.slice(0, 4);
}
