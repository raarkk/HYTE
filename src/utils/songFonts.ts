import { APP_FONTS } from '../data/constants';
import { AppFontId, SongVisualEffectId, SpinningShapeId, Track } from '../types/music';

const CJK_FALLBACK = '"Noto Sans KR", "Noto Sans JP", "Apple SD Gothic Neo", "Malgun Gothic", "Hiragino Sans", sans-serif';

export interface SongFontProfile {
  fontFamily: string;
  label: string;
  trackingClass: string;
  weightClass: string;
  effectId: SongVisualEffectId;
  effectLabel: string;
  shapeId: SpinningShapeId;
  shapeLabel: string;
}

const SPINNING_SHAPES: Array<{ id: SpinningShapeId; label: string }> = [
  { id: 'starburst', label: 'Starburst Crest' },
  { id: 'hexagon', label: 'Hexagon Seal' },
  { id: 'octagon', label: 'Octagon Frame' },
  { id: 'prism-diamond', label: 'Prism Diamond' },
  { id: 'orbital-flower', label: 'Orbital Petal' },
  { id: 'squircle', label: 'Squircle Halo' },
];

function hashTrackId(input: string): number {
  let h = 5381;
  for (let i = 0; i < input.length; i++) {
    h = ((h << 5) + h + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function getAppFontStacks(appFontId: AppFontId) {
  return APP_FONTS.find((f) => f.id === appFontId) || APP_FONTS[0];
}

export function getSongSpinningShape(track: Track | null | undefined): {
  id: SpinningShapeId;
  label: string;
} {
  if (!track) return SPINNING_SHAPES[3];
  const idx = hashTrackId(`${track.id}:${track.title}:${track.artist}`) % SPINNING_SHAPES.length;
  return SPINNING_SHAPES[idx];
}

export function getSongFontProfile(track: Track | null | undefined): SongFontProfile {
  const shape = getSongSpinningShape(track);

  if (!track) {
    return {
      fontFamily: `"Outfit", "Plus Jakarta Sans", ${CJK_FALLBACK}`,
      label: 'Outfit',
      trackingClass: 'tracking-tight',
      weightClass: 'font-bold',
      effectId: 'beat-halo',
      effectLabel: 'Beat Halo',
      shapeId: shape.id,
      shapeLabel: shape.label,
    };
  }

  const haystack = `${track.genre || ''} ${track.title} ${track.album} ${track.artist}`.toLowerCase();
  const bpm = track.bpm || 0;

  if (
    /classical|acoustic|ballad|piano|jazz|soul|orchestra|folk|ost|soundtrack/.test(haystack) ||
    (bpm > 0 && bpm <= 78)
  ) {
    return {
      fontFamily: `"Cormorant Garamond", Georgia, ${CJK_FALLBACK}`,
      label: 'Cormorant Editorial',
      trackingClass: 'tracking-normal',
      weightClass: 'font-bold',
      effectId: 'stardust-bokeh',
      effectLabel: 'Stardust Bokeh',
      shapeId: shape.id,
      shapeLabel: shape.label,
    };
  }

  if (/rock|metal|punk|hip-hop|hip hop|rap|trap|phonk|drill|hard/.test(haystack) || bpm >= 138) {
    return {
      fontFamily: `"Barlow Condensed", "Outfit", ${CJK_FALLBACK}`,
      label: 'Barlow Condensed',
      trackingClass: 'tracking-wide',
      weightClass: 'font-extrabold',
      effectId: 'beat-halo',
      effectLabel: 'Pulse Shockwave',
      shapeId: shape.id,
      shapeLabel: shape.label,
    };
  }

  if (/electronic|synth|house|techno|edm|cyber|electro|vocaloid/.test(haystack)) {
    return {
      fontFamily: `"JetBrains Mono", "Outfit", "Noto Sans KR", "Noto Sans JP", monospace`,
      label: 'Mono Synth',
      trackingClass: 'tracking-tight',
      weightClass: 'font-semibold',
      effectId: 'prism-refract',
      effectLabel: 'Prism Refraction',
      shapeId: shape.id,
      shapeLabel: shape.label,
    };
  }

  if (/j-pop|jpop|k-pop|kpop|indie|lo-fi|lofi|dream|anime|city pop|alt|r&b|p-pop|opm/.test(haystack)) {
    return {
      fontFamily: `"Bricolage Grotesque", "Outfit", ${CJK_FALLBACK}`,
      label: 'Bricolage Grotesque',
      trackingClass: 'tracking-tight',
      weightClass: 'font-bold',
      effectId: 'aurora-drift',
      effectLabel: 'Aurora Drift',
      shapeId: shape.id,
      shapeLabel: shape.label,
    };
  }

  return {
    fontFamily: `"Outfit", "Plus Jakarta Sans", ${CJK_FALLBACK}`,
    label: 'Outfit Modern',
    trackingClass: 'tracking-tight',
    weightClass: 'font-bold',
    effectId: 'mono-edge',
    effectLabel: 'Silver Aura',
    shapeId: shape.id,
    shapeLabel: shape.label,
  };
}
