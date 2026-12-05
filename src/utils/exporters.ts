import { ActivityLogEntry, LyricLine, Playlist, Track } from '../types/music';
import { toCompactWordLyricsDoc } from './lyricsEngine';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function buildLrcFileContent(track: Track, lines: LyricLine[], includeBundleHeader = false): string {
  const sorted = [...lines].sort((a, b) => a.time - b.time);
  const header = [
    `[ti:${track.title}]`,
    `[ar:${track.artist}]`,
    `[al:${track.album}]`,
    `[bpm:${track.bpm ?? 'Unknown'}]`,
    `[by:Raarkk Sync Studio]`,
  ];
  if (includeBundleHeader) {
    header.push(`[re:Raarkk Offline Preloaded Package (${track.source.toUpperCase()} Live)]`);
  }
  const body = sorted.map((l) => {
    const m = Math.floor(l.time / 60);
    const s = Math.floor(l.time % 60);
    const cs = Math.floor((l.time % 1) * 100);
    const lineTag = `[${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}]`;
    if (l.words && l.words.length > 0) {
      const wbwText = l.words
        .map((w) => {
          const wm = Math.floor(w.start / 60);
          const ws = Math.floor(w.start % 60);
          const wcs = Math.floor((w.start % 1) * 100);
          return `<${String(wm).padStart(2, '0')}:${String(ws).padStart(2, '0')}.${String(wcs).padStart(2, '0')}>${w.text}`;
        })
        .join(' ');
      return `${lineTag}${wbwText}`;
    }
    return `${lineTag}${l.text}`;
  });
  return [...header, '', ...body].join('\n');
}

export function exportLrcFileBlob(track: Track, lines: LyricLine[], includeBundleHeader = false) {
  const lrcText = buildLrcFileContent(track, lines, includeBundleHeader);
  const blob = new Blob([lrcText], {
    type: 'text/plain;charset=utf-8',
  });
  const slug = track.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(blob, `${slug}.lrc`);
}

export function exportCompactLyricsJsonBlob(track: Track, lines: LyricLine[]) {
  const doc = toCompactWordLyricsDoc(lines, {
    trackId: track.id,
    youtubeVideoId: track.youtubeVideoId,
  });
  const blob = new Blob([JSON.stringify(doc, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const slug = track.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'lyrics';
  triggerDownload(blob, `${slug}.lyrics.json`);
}

function escapeCsv(val: string): string {
  const safe = val.replace(/"/g, '""');
  return `"${safe}"`;
}

export function exportActivityLogsCsv(
  logs: ActivityLogEntry[],
  playlists: Playlist[],
  accountLabel: string
) {
  const rows = [
    ['Timestamp', 'Account', 'Action', 'Track / Item', 'Details'].map(escapeCsv).join(','),
    ...logs.map((l) =>
      [l.timestamp, accountLabel, l.action, l.trackTitle, l.detail].map(escapeCsv).join(',')
    ),
    '',
    ['Playlist Title', 'Type', 'Track Count', 'Owner'].map(escapeCsv).join(','),
    ...playlists.map((p) =>
      [p.title, p.type, String(p.trackCount), p.ownerName || accountLabel].map(escapeCsv).join(',')
    ),
  ].join('\n');

  const blob = new Blob([rows], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, `raarkk-activity-${new Date().toISOString().slice(0, 10)}.csv`);
}

function sanitizePdfText(raw: string): string {
  return String(raw || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLine(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface PdfTextOp {
  text: string;
  size: number;
  bold?: boolean;
  y: number;
  x: number;
}

export function buildActivityReportPdfBytes(
  logs: ActivityLogEntry[],
  playlists: Playlist[],
  accountLabel: string,
  cachedCount: number
): Uint8Array {
  const pages: string[] = [];
  let ops: string[] = [];
  let y = 785;

  const pushPage = () => {
    pages.push(ops.join('\n'));
    ops = [];
    y = 785;
  };

  const addText = (text: string, x: number, fontSize: number, bold = false, lineStep = fontSize + 5) => {
    if (y < 52) {
      pushPage();
    }
    const fontKey = bold ? 'F2' : 'F1';
    ops.push(`BT /${fontKey} ${fontSize} Tf 1 0 0 1 ${x} ${y} Tm (${sanitizePdfText(text)}) Tj ET`);
    y -= lineStep;
  };

  addText('Raarkk - Activity & Backup Report', 40, 17, true, 22);
  addText(
    `Generated: ${new Date().toLocaleString()} | Account: ${accountLabel} | Playlists: ${playlists.length} | Cached Tracks: ${cachedCount}`,
    40,
    9.5,
    false,
    18
  );

  ops.push(`0.78 0.82 0.88 RG 0.8 w 40 ${y + 6} m 555 ${y + 6} l S`);
  y -= 12;

  addText('Recent Playback & Sync Activity', 40, 12, true, 18);
  const rowsToPrint = logs.slice(0, 26);
  if (rowsToPrint.length === 0) {
    addText('No session activity recorded yet.', 40, 9.5, false, 16);
  } else {
    for (const entry of rowsToPrint) {
      const line = `[${entry.timestamp}] ${entry.action} - ${entry.trackTitle} (${entry.detail})`;
      for (const wrapped of wrapLine(line, 94)) {
        addText(wrapped, 40, 9.5, false, 13);
      }
      y -= 3;
    }
  }

  y -= 10;
  addText('Library Playlists Summary', 40, 12, true, 18);
  if (playlists.length === 0) {
    addText('No saved playlists.', 44, 9.5, false, 15);
  } else {
    for (const pl of playlists) {
      for (const wrapped of wrapLine(`* ${pl.title} (${pl.type}) - ${pl.trackCount} songs`, 92)) {
        addText(wrapped, 44, 9.5, false, 14);
      }
    }
  }

  if (ops.length > 0 || pages.length === 0) {
    pages.push(ops.join('\n'));
  }

  const encoder = new TextEncoder();
  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold, then pairs of [Page, Content]
  const pageCount = pages.length;
  const pageObjNums = pages.map((_, idx) => 5 + idx * 2);

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`
  );
  objects.push(`3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);
  objects.push(`4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`);

  pages.forEach((streamContent, idx) => {
    const pageNum = 5 + idx * 2;
    const contentNum = pageNum + 1;
    const streamBytes = encoder.encode(streamContent).byteLength;
    objects.push(
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentNum} 0 obj\n<< /Length ${streamBytes} >>\nstream\n${streamContent}\nendstream\nendobj\n`
    );
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).byteLength);
    pdf += obj;
  }
  const xrefStart = encoder.encode(pdf).byteLength;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += `0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return encoder.encode(pdf);
}

export function exportActivityLogsPdf(
  logs: ActivityLogEntry[],
  playlists: Playlist[],
  accountLabel: string,
  cachedCount: number
) {
  const bytes = buildActivityReportPdfBytes(logs, playlists, accountLabel, cachedCount);
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  triggerDownload(blob, `raarkk-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}
