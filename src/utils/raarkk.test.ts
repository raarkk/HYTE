import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLrcTextContent } from './lrcParser';
import { buildPersonalizedMixes } from './mixGenerator';
import { getSongFontProfile } from './songFonts';
import { Track } from '../types/music';

const makeTrack = (id: string, title: string, artist: string, bpm: number | null = 120): Track => ({
  id,
  source: 'youtube',
  title,
  artist,
  artistId: `artist-${artist}`,
  album: 'Test Album',
  duration: 210,
  durationFormatted: '3:30',
  artworkUrl: 'https://example.com/art.jpg',
  artworkAlt: title,
  bpm,
  dominantColor: '#e2e8f0',
  secondaryColor: '#94a3b8',
});

test('parseLrcTextContent parses standard LRC timestamps and proportional words', () => {
  const raw = `
[ti:Gunjou]
[00:10.50] Aa itsumo no you ni
[00:14.00] Sugiru hibi ni akubi ga deru
`;
  const parsed = parseLrcTextContent(raw, 200);
  assert.equal(parsed.status, 'synced');
  assert.equal(parsed.lines.length, 2);
  assert.equal(parsed.lines[0].time, 10.5);
  assert.equal(parsed.lines[0].text, 'Aa itsumo no you ni');
  assert.ok(parsed.lines[0].words && parsed.lines[0].words.length === 5);
  assert.equal(parsed.lines[1].time, 14);
});

test('parseLrcTextContent assigns progressive timestamps for plain pasted lyrics', () => {
  const plain = `Line one here\nLine two here\nLine three here`;
  const parsed = parseLrcTextContent(plain, 120);
  assert.equal(parsed.status, 'plain');
  assert.equal(parsed.lines.length, 3);
  assert.ok(parsed.lines[0].time < parsed.lines[1].time);
  assert.ok(parsed.lines[1].time < parsed.lines[2].time);
});

test('buildPersonalizedMixes prioritizes recently played artists cleanly', () => {
  const history = [
    makeTrack('t1', 'Gunjou', 'YOASOBI', 135),
    makeTrack('t3', 'Lovers', 'NewJeans', 120),
  ];
  const catalog = [
    ...history,
    makeTrack('t2', 'Idol', 'YOASOBI', 166),
    makeTrack('t4', 'Night Dancer', 'imase', 117),
    makeTrack('t5', 'Kick Back', 'Kenshi Yonezu', 142),
  ];
  const mixes = buildPersonalizedMixes(history, catalog, []);
  assert.ok(mixes.length >= 2);
  assert.ok(mixes.some((m) => m.artistsSubtitle.includes('YOASOBI')));
  assert.ok(mixes[0].tracks.length > 0);
});

test('getSongFontProfile selects distinctive typography per track vibe/BPM', () => {
  const ballad = getSongFontProfile(makeTrack('b', 'Acoustic Piano Ballad', 'Artist A', 68));
  const hiphop = getSongFontProfile(makeTrack('h', 'Fast Trap Beat', 'Artist B', 150));
  const jpop = getSongFontProfile(makeTrack('j', 'City Pop J-Pop Mix', 'Artist C', 115));

  assert.match(ballad.fontFamily, /Cormorant Garamond/);
  assert.match(ballad.fontFamily, /Noto Sans KR/);
  assert.match(hiphop.fontFamily, /Barlow Condensed/);
  assert.match(jpop.fontFamily, /Bricolage Grotesque/);
  assert.ok(ballad.shapeId.length > 0);
  assert.ok(hiphop.effectId.length > 0);
});

test('parseLrcTextContent parses enhanced LRC word tags, colon ms, and bare timestamps', () => {
  const enhanced = `
[00:12:50]<00:12.50>Mahal <00:13:10>na <00:13.40>ang <00:13.80>bigas
[01:02:05.25] Hour marker test
00:20.40 - Bare timestamp lyric
`;
  const parsed = parseLrcTextContent(enhanced, 220);
  assert.equal(parsed.status, 'synced');
  assert.equal(parsed.hasWordTags, true);
  assert.equal(parsed.lines.length, 3);
  assert.equal(parsed.lines[0].time, 12.5);
  assert.equal(parsed.lines[0].words?.length, 4);
  assert.equal(parsed.lines[1].time, 20.4);
  assert.equal(parsed.lines[1].text, 'Bare timestamp lyric');
  assert.equal(parsed.lines[2].time, 3725.25);
});

test('buildPersonalizedMixes returns deterministic output for identical seedKey', () => {
  const history = [
    makeTrack('t1', 'Gunjou', 'YOASOBI', 135),
    makeTrack('t3', 'Lovers', 'NewJeans', 120),
  ];
  const catalog = [
    ...history,
    makeTrack('t2', 'Idol', 'YOASOBI', 166),
    makeTrack('t4', 'Night Dancer', 'imase', 117),
    makeTrack('t5', 'Kick Back', 'Kenshi Yonezu', 142),
  ];
  const runA = buildPersonalizedMixes(history, catalog, [], 'PH-1');
  const runB = buildPersonalizedMixes(history, catalog, [], 'PH-1');
  assert.deepEqual(
    runA.map((m) => m.tracks.map((t) => t.id)),
    runB.map((m) => m.tracks.map((t) => t.id))
  );
});

test('parseLrcTextContent parses {} and <> ELRC tags, stopTime, pause markers, and bracket translations', () => {
  const elrc = `
[00:10.00] {00:10.00}Yoru {00:11.20}wo {00:12.00}koete {00:13.40} [Crossing the night]
[00:13.50]
[00:18.00] <00:18.00>Hello <00:19.00>world <00:20.25> {World greeting}
`;
  const parsed = parseLrcTextContent(elrc, 180);
  assert.equal(parsed.status, 'synced');
  assert.equal(parsed.hasWordTags, true);
  assert.equal(parsed.lines.length, 3);

  assert.equal(parsed.lines[0].text, 'Yoru wo koete');
  assert.equal(parsed.lines[0].translation, 'Crossing the night');
  assert.equal(parsed.lines[0].stopTime, 13.4);
  assert.equal(parsed.lines[0].words?.length, 3);
  assert.equal(parsed.lines[0].words?.[2].end, 13.4);

  assert.equal(parsed.lines[1].isPause, true);
  assert.equal(parsed.lines[1].stopTime, 13.5);

  assert.equal(parsed.lines[2].text, 'Hello world');
  assert.equal(parsed.lines[2].translation, 'World greeting');
  assert.equal(parsed.lines[2].stopTime, 20.25);
});

import {
  alignRomanizedLineToWords,
  romanizeHangulText,
  romanizeKanaText,
  romanizeWordLocally,
} from './romanizer';
import { isNoiseAudioCandidate, scoreOfficialAudioCandidate } from './audioMatch';

test('romanizer accurately converts Kana and Hangul tokens cleanly', () => {
  assert.equal(romanizeKanaText('おどろ'), 'odoro');
  assert.equal(romanizeKanaText('ちょっと'), 'chotto');
  assert.equal(romanizeHangulText('사랑해'), 'saranghae');
  assert.equal(romanizeWordLocally('おど'), 'odo');
  assert.equal(romanizeWordLocally('踊り'), undefined); // Kanji delegates cleanly to server reading
});

test('alignRomanizedLineToWords attaches per-word romanizations under WBW words', () => {
  const words = [
    { text: '半端', start: 1, end: 1.8 },
    { text: 'なら', start: 1.8, end: 2.3 },
    { text: 'KO', start: 2.3, end: 2.9 },
  ];
  const aligned = alignRomanizedLineToWords(words, 'hanpa nara KO');
  assert.equal(aligned[0].romanized, 'hanpa');
  assert.equal(aligned[1].romanized, 'nara');
  assert.equal(aligned[2].romanized, undefined);
});

test('scoreOfficialAudioCandidate strictly rejects covers, sped-up, and instrumentals', () => {
  assert.equal(isNoiseAudioCandidate('Espresso - Sabrina Carpenter SPED UP', 'Espresso'), true);
  assert.equal(isNoiseAudioCandidate('Ado - Odo (Cover by Someone)', 'Odo'), true);
  assert.equal(isNoiseAudioCandidate('Ado - 踊 (Inst.)', '踊 (Odo)'), true);
  assert.equal(
    scoreOfficialAudioCandidate(
      { title: 'ESPRESSO Cover', uploader: 'Random Singer', durationSec: 175 },
      'Espresso',
      'Sabrina Carpenter',
      175
    ),
    -1000
  );
  assert.equal(
    scoreOfficialAudioCandidate(
      { title: 'Unrelated Song Name', uploader: 'Sabrina Carpenter', durationSec: 175 },
      'Espresso',
      'Sabrina Carpenter',
      175
    ),
    -1000
  );
  const adoScore = scoreOfficialAudioCandidate(
    { title: 'Ado - 踊 (Odo)', uploader: 'Ado', durationSec: 210 },
    '踊 (Odo)',
    'Ado',
    210
  );
  assert.ok(adoScore > 50);
});

import { buildActivityReportPdfBytes } from './exporters';
import { isValidAudioMime, normalizeAudioSourceKey } from './offlineAudioDb';

test('buildActivityReportPdfBytes emits valid multi-object PDF without external libraries', () => {
  const bytes = buildActivityReportPdfBytes(
    [{ id: '1', timestamp: '12:00', action: 'Played Track', trackTitle: 'Gunjou', detail: 'YOASOBI' }],
    [{ id: 'pl1', title: 'Favorites', type: 'Playlist', trackCount: 1, artworkUrl: '', artworkAlt: '', trackIds: ['t1'] }],
    'TestUser',
    2
  );
  const text = new TextDecoder().decode(bytes);
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.includes('Raarkk - Activity & Backup Report'));
  assert.ok(text.includes('Favorites'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
});

test('offlineAudioDb validates audio MIME types and normalizes source path keys', () => {
  assert.equal(isValidAudioMime('audio/mp4; codecs="mp4a.40.2"'), true);
  assert.equal(isValidAudioMime('audio/mpeg'), true);
  assert.equal(isValidAudioMime('text/html; charset=utf-8'), false);
  assert.equal(isValidAudioMime('application/json'), false);
  assert.equal(
    normalizeAudioSourceKey('https://cdnt-preview.dzcdn.net/api/1/1/a/b/c.mp3?hdnea=exp=999'),
    'cdnt-preview.dzcdn.net/api/1/1/a/b/c.mp3'
  );
});

import { buildGlitchedLyricDisplay, corruptCrazinessText } from './noEscapeGlitch';

test('noEscapeGlitch corrupts text and blocks portions of lyrics with blood splatter flags', () => {
  const corrupted = corruptCrazinessText('Streaming live lyrics right now', 'seed-1', 5, 'medium');
  assert.notEqual(corrupted, 'Streaming live lyrics right now');
  assert.ok(corrupted.length >= 'Streaming live lyrics right now'.length);

  const lines = [
    'Pag ba akong naunang lumapit nang marahan',
    'Magtataka ka ba sa aking pagtingin',
    'Kung pwede lang namang maibalik sa dati ang lahat',
    'Walang malisya para sayo sa akin meron na',
  ];
  const results = lines.map((txt, i) =>
    buildGlitchedLyricDisplay(txt, `line-${i}`, 7, i === 0, true)
  );
  assert.ok(results.some((r) => r.segments.some((s) => s.kind === 'blocked')));
  assert.ok(results.some((r) => r.hasBloodSplatter));
});

import {
  buildLocalMetadataJson,
  buildLocalTrackId,
  buildPairedFileStem,
  isSupportedAudioFileName,
  mimeToAudioExtension,
  normalizeSubfolderPath,
  parseLrcTagMetadata,
  sanitizePathSegment,
  stripFileExtension,
} from './localMusicFolder';
import { buildLrcFileContent } from './exporters';
import { inferPreviewAudioKind } from './offlineAudioDb';

test('localMusicFolder sanitizes paths and generates matching stems for audio, .lrc, and .json', () => {
  assert.equal(sanitizePathSegment('My / Bad: * Folder?'), 'My Bad Folder');
  assert.equal(normalizeSubfolderPath(' Workout / \\ Late Night / '), 'Workout/Late Night');
  assert.equal(isSupportedAudioFileName('track.FLAC'), true);
  assert.equal(isSupportedAudioFileName('lyrics.lrc'), false);
  assert.equal(mimeToAudioExtension('audio/mpeg'), '.mp3');
  assert.equal(mimeToAudioExtension('audio/mp4'), '.m4a');

  const track = makeTrack('yt-dQw4w9WgXcQ', 'Never: Gonna? Give*', 'Rick / Astley', 113);
  track.youtubeVideoId = 'dQw4w9WgXcQ';
  const stem = buildPairedFileStem(track);
  assert.equal(stem, 'Rick Astley - Never Gonna Give [dQw4w9WgXcQ]');
  assert.deepEqual(stripFileExtension(`${stem}.mp3`), { stem, ext: 'mp3' });
  assert.deepEqual(stripFileExtension(`${stem}.lrc`), { stem, ext: 'lrc' });
  assert.equal(buildLocalTrackId('Roadtrip', stem), `local:Roadtrip/${stem}`);
});

test('localMusicFolder preserves paired .lrc word timings and .json playlistTags roundtrip offline', () => {
  const track = makeTrack('loc-1', 'Gunjou', 'YOASOBI', 135);
  const lrcRaw = buildLrcFileContent(track, [
    {
      id: 'l1',
      time: 10.5,
      text: 'Aa itsumo',
      words: [
        { text: 'Aa', start: 10.5, end: 11.1 },
        { text: 'itsumo', start: 11.1, end: 12.0 },
      ],
    },
  ]);

  const tags = parseLrcTagMetadata(lrcRaw);
  assert.equal(tags.title, 'Gunjou');
  assert.equal(tags.artist, 'YOASOBI');

  const reparsed = parseLrcTextContent(lrcRaw, 200);
  assert.equal(reparsed.status, 'synced');
  assert.equal(reparsed.hasWordTags, true);
  assert.equal(reparsed.lines[0].words?.length, 2);

  const meta = buildLocalMetadataJson({
    track,
    audioFileName: 'YOASOBI - Gunjou [loc-1].m4a',
    lrcFileName: 'YOASOBI - Gunjou [loc-1].lrc',
    subfolder: 'J-Pop',
    audioKind: 'full',
    playlistTags: ['Workout', 'J-Pop', 'Workout'],
    lyrics: reparsed.lines,
  });
  assert.equal(meta.audioKind, 'full');
  assert.deepEqual(meta.playlistTags, ['Workout', 'J-Pop']);
  assert.equal(meta.compactLyrics?.hasWordTimings, true);
});

test('inferPreviewAudioKind strictly distinguishes 30s catalog previews from full-length tracks', () => {
  assert.equal(
    inferPreviewAudioKind({
      headerKind: 'preview_30s',
      sourceHeader: 'deezer-id',
      probedDurationSec: 30,
      expectedDurationSec: 210,
    }),
    'preview_30s'
  );
  assert.equal(
    inferPreviewAudioKind({
      headerKind: 'full',
      sourceHeader: 'direct-cdn',
      probedDurationSec: 29.8,
      expectedDurationSec: 195,
    }),
    'preview_30s'
  );
  assert.equal(
    inferPreviewAudioKind({
      headerKind: 'full',
      sourceHeader: 'direct-cdn',
      probedDurationSec: 212,
      expectedDurationSec: 210,
    }),
    'full'
  );
});



