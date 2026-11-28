export interface AdaptivePalette {
  primary: string;
  glow1: string;
  glow2: string;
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
  if (Number.isNaN(num)) return [56, 189, 248];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function buildPaletteFromHex(primaryHex: string, secondaryHex: string): AdaptivePalette {
  const [r1, g1, b1] = hexToRgb(primaryHex);
  const [r2, g2, b2] = hexToRgb(secondaryHex);
  return {
    primary: primaryHex,
    glow1: `rgba(${r1}, ${g1}, ${b1}, 0.28)`,
    glow2: `rgba(${r2}, ${g2}, ${b2}, 0.20)`,
  };
}

export async function extractAlbumPalette(
  imageUrl: string,
  fallbackPrimary: string,
  fallbackSecondary: string
): Promise<AdaptivePalette> {
  if (!imageUrl || typeof document === 'undefined') {
    return buildPaletteFromHex(fallbackPrimary, fallbackSecondary);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = setTimeout(() => {
      resolve(buildPaletteFromHex(fallbackPrimary, fallbackSecondary));
    }, 1200);

    img.onload = () => {
      clearTimeout(timeout);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(buildPaletteFromHex(fallbackPrimary, fallbackSecondary));
          return;
        }
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
          if (lum > 24 && lum < 235) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
            count++;
          }
        }
        if (count === 0) {
          resolve(buildPaletteFromHex(fallbackPrimary, fallbackSecondary));
          return;
        }
        const avgR = Math.round(r / count);
        const avgG = Math.round(g / count);
        const avgB = Math.round(b / count);
        const hex = `#${[avgR, avgG, avgB].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        resolve({
          primary: hex,
          glow1: `rgba(${avgR}, ${avgG}, ${avgB}, 0.30)`,
          glow2: buildPaletteFromHex(fallbackPrimary, fallbackSecondary).glow2,
        });
      } catch {
        resolve(buildPaletteFromHex(fallbackPrimary, fallbackSecondary));
      }
    };

    img.onerror = () => {
      clearTimeout(timeout);
      resolve(buildPaletteFromHex(fallbackPrimary, fallbackSecondary));
    };

    img.src = imageUrl;
  });
}
