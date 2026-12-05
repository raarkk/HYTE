export interface AdaptivePalette {
  primary: string;
  secondary: string;
  onPrimary: string;
  outline: string;
  glow1: string;
  glow2: string;
  tintBg: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return [203, 213, 225];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
    .join('')}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

// Preserve vibrant hue & saturation while ensuring readability on dark glass surfaces
function ensureDarkModeReadableAccent(r: number, g: number, b: number): [number, number, number] {
  const [h, s, l] = rgbToHsl(r, g, b);
  const nextL = Math.max(0.56, Math.min(0.76, l));
  const nextS = s > 0.14 ? Math.max(s, 0.54) : s;
  return hslToRgb(h, Math.min(0.92, nextS), nextL);
}

function getContrastOnPrimary(r: number, g: number, b: number): string {
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.56 ? '#06070b' : '#f8fafc';
}

export function buildPaletteFromHex(primaryHex: string, secondaryHex: string): AdaptivePalette {
  const [r1, g1, b1] = ensureDarkModeReadableAccent(...hexToRgb(primaryHex));
  const [r2, g2, b2] = ensureDarkModeReadableAccent(...hexToRgb(secondaryHex));
  const safePrimary = rgbToHex(r1, g1, b1);
  const safeSecondary = rgbToHex(r2, g2, b2);
  return {
    primary: safePrimary,
    secondary: safeSecondary,
    onPrimary: getContrastOnPrimary(r1, g1, b1),
    outline: `rgba(${r1}, ${g1}, ${b1}, 0.42)`,
    glow1: `rgba(${r1}, ${g1}, ${b1}, 0.34)`,
    glow2: `rgba(${r2}, ${g2}, ${b2}, 0.24)`,
    tintBg: `rgba(${Math.round(r1 * 0.14)}, ${Math.round(g1 * 0.14)}, ${Math.round(b1 * 0.16)}, 0.96)`,
  };
}

function deriveDeterministicFallback(seed: string, fallbackPrimary: string, fallbackSecondary: string): AdaptivePalette {
  const norm = fallbackPrimary.toLowerCase();
  if (norm !== '#e2e8f0' && norm !== '#cbd5e1' && norm !== '#94a3b8') {
    return buildPaletteFromHex(fallbackPrimary, fallbackSecondary);
  }
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const hue = (Math.abs(hash) % 360) / 360;
  const [r1, g1, b1] = hslToRgb(hue, 0.68, 0.64);
  const [r2, g2, b2] = hslToRgb((hue + 0.12) % 1, 0.58, 0.58);
  return buildPaletteFromHex(rgbToHex(r1, g1, b1), rgbToHex(r2, g2, b2));
}

function sampleImagePalette(img: HTMLImageElement, fallbackPrimary: string, fallbackSecondary: string): AdaptivePalette | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 28;
    canvas.height = 28;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 28, 28);
    const data = ctx.getImageData(0, 0, 28, 28).data;

    const buckets = Array.from({ length: 12 }, () => ({ r: 0, g: 0, b: 0, w: 0 }));
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let weightSum = 0;
    let peakScore = -1;
    let peakRgb: [number, number, number] = hexToRgb(fallbackPrimary);

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 120) continue;

      const [h, s, l] = rgbToHsl(r, g, b);
      if (l < 0.08 || l > 0.92) continue;

      const midLightScore = 1 - Math.abs(l - 0.52) * 1.4;
      const weight = 0.25 + s * s * 4.5 * Math.max(0.2, midLightScore);

      rSum += r * weight;
      gSum += g * weight;
      bSum += b * weight;
      weightSum += weight;

      const bucketIdx = Math.min(11, Math.floor(h * 12));
      buckets[bucketIdx].r += r * weight;
      buckets[bucketIdx].g += g * weight;
      buckets[bucketIdx].b += b * weight;
      buckets[bucketIdx].w += weight;

      const vibrancy = s * 1.6 + Math.max(0, midLightScore) * 0.4;
      if (vibrancy > peakScore) {
        peakScore = vibrancy;
        peakRgb = [r, g, b];
      }
    }

    if (weightSum === 0) return null;

    const sortedBuckets = buckets
      .map((bkt, idx) => ({ ...bkt, idx }))
      .filter((bkt) => bkt.w > 0)
      .sort((a, b) => b.w - a.w);

    const topBucket = sortedBuckets[0];
    const primaryRaw: [number, number, number] = topBucket
      ? [
          Math.round(topBucket.r / topBucket.w),
          Math.round(topBucket.g / topBucket.w),
          Math.round(topBucket.b / topBucket.w),
        ]
      : peakRgb;

    const secondBucket = sortedBuckets.find((bkt) => {
      if (!topBucket) return false;
      const diff = Math.abs(bkt.idx - topBucket.idx);
      return Math.min(diff, 12 - diff) >= 2;
    });

    const secondaryRaw: [number, number, number] = secondBucket
      ? [
          Math.round(secondBucket.r / secondBucket.w),
          Math.round(secondBucket.g / secondBucket.w),
          Math.round(secondBucket.b / secondBucket.w),
        ]
      : [
          Math.round((rSum / weightSum + peakRgb[0]) / 2),
          Math.round((gSum / weightSum + peakRgb[1]) / 2),
          Math.round((bSum / weightSum + peakRgb[2]) / 2),
        ];

    const [pr, pg, pb] = ensureDarkModeReadableAccent(...primaryRaw);
    const [sr, sg, sb] = ensureDarkModeReadableAccent(...secondaryRaw);

    return {
      primary: rgbToHex(pr, pg, pb),
      secondary: rgbToHex(sr, sg, sb),
      onPrimary: getContrastOnPrimary(pr, pg, pb),
      outline: `rgba(${pr}, ${pg}, ${pb}, 0.42)`,
      glow1: `rgba(${pr}, ${pg}, ${pb}, 0.34)`,
      glow2: `rgba(${sr}, ${sg}, ${sb}, 0.24)`,
      tintBg: `rgba(${Math.round(pr * 0.14)}, ${Math.round(pg * 0.14)}, ${Math.round(pb * 0.16)}, 0.96)`,
    };
  } catch {
    return null;
  }
}

function loadAndExtract(
  url: string,
  fallbackPrimary: string,
  fallbackSecondary: string
): Promise<AdaptivePalette | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = setTimeout(() => {
      resolve(null);
    }, 2200);

    img.onload = () => {
      clearTimeout(timeout);
      resolve(sampleImagePalette(img, fallbackPrimary, fallbackSecondary));
    };

    img.onerror = () => {
      clearTimeout(timeout);
      resolve(null);
    };

    img.src = url;
  });
}

const paletteCache = new Map<string, AdaptivePalette>();

export async function extractAlbumPalette(
  imageUrl: string,
  fallbackPrimary: string,
  fallbackSecondary: string
): Promise<AdaptivePalette> {
  if (!imageUrl || typeof document === 'undefined') {
    return deriveDeterministicFallback(imageUrl || fallbackPrimary, fallbackPrimary, fallbackSecondary);
  }

  const cached = paletteCache.get(imageUrl);
  if (cached) return cached;

  // 1. Try direct CORS load first
  const direct = await loadAndExtract(imageUrl, fallbackPrimary, fallbackSecondary);
  if (direct) {
    paletteCache.set(imageUrl, direct);
    return direct;
  }

  // 2. Retry via same-origin allowlisted artwork proxy when remote CDN lacks CORS headers
  if (/^https:\/\//i.test(imageUrl)) {
    const proxiedUrl = `/api/artwork-proxy?url=${encodeURIComponent(imageUrl)}`;
    const proxied = await loadAndExtract(proxiedUrl, fallbackPrimary, fallbackSecondary);
    if (proxied) {
      paletteCache.set(imageUrl, proxied);
      return proxied;
    }
  }

  return deriveDeterministicFallback(imageUrl, fallbackPrimary, fallbackSecondary);
}
