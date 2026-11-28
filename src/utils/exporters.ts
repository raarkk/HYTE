import { jsPDF } from 'jspdf';
import { ActivityLogEntry, LyricLine, Playlist, Track } from '../types/music';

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

export function exportLrcFileBlob(track: Track, lines: LyricLine[], includeBundleHeader = false) {
  const sorted = [...lines].sort((a, b) => a.time - b.time);
  const header = [
    `[ti:${track.title}]`,
    `[ar:${track.artist}]`,
    `[al:${track.album}]`,
    `[bpm:${track.bpm ?? 'Unknown'}]`,
    `[by:Hyte Music Sync Studio]`,
  ];
  if (includeBundleHeader) {
    header.push(`[re:Hyte Offline Preloaded Package (${track.source.toUpperCase()} Live)]`);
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
  const blob = new Blob([[...header, '', ...body].join('\n')], {
    type: 'text/plain;charset=utf-8',
  });
  const slug = track.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(blob, `${slug}.lrc`);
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
  triggerDownload(blob, `hyte-music-activity-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportActivityLogsPdf(
  logs: ActivityLogEntry[],
  playlists: Playlist[],
  accountLabel: string,
  cachedCount: number
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 48;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(14, 116, 144);
  doc.text('Hyte Music — Activity & Backup Report', 40, y);

  y += 22;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(90, 98, 112);
  doc.text(
    `Generated: ${new Date().toLocaleString()}  |  Account: ${accountLabel}  |  Playlists: ${playlists.length}  |  Cached Tracks: ${cachedCount}`,
    40,
    y
  );

  y += 24;
  doc.setDrawColor(200, 210, 224);
  doc.line(40, y, 555, y);
  y += 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(20, 28, 45);
  doc.text('Recent Playback & Sync Activity', 40, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const rowsToPrint = logs.slice(0, 26);
  if (rowsToPrint.length === 0) {
    doc.text('No session activity recorded yet.', 40, y);
    y += 18;
  } else {
    for (const entry of rowsToPrint) {
      if (y > 760) {
        doc.addPage();
        y = 48;
      }
      const line = `[${entry.timestamp}] ${entry.action} — ${entry.trackTitle} (${entry.detail})`;
      const wrapped = doc.splitTextToSize(line, 510);
      doc.text(wrapped, 40, y);
      y += wrapped.length * 13 + 4;
    }
  }

  y += 14;
  if (y > 720) {
    doc.addPage();
    y = 48;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Library Playlists Summary', 40, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  for (const pl of playlists) {
    if (y > 760) {
      doc.addPage();
      y = 48;
    }
    doc.text(`• ${pl.title} (${pl.type}) — ${pl.trackCount} songs`, 44, y);
    y += 15;
  }

  doc.save(`hyte-music-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}
