// An old copy: since MusicAI 0.15.0 this tool lives in the repository of the app, in tools/songs/. Change the songs there.
// Makes the piano's songs from the guitar app's song file and from what piano.mjs adds.
//
//   node tools/songs/build.mjs [path to the guitar app's tools/melodies/songs.txt] [--words]
//
// Inside the shared app the path is not needed.
// Both instruments take a tune from the same file and know a song by the same id. Tunes move to C if they can,
// because the lessons teach the chords C, G7 and F, and otherwise to the key with the fewest black keys. The right
// hand always stays above the left hand. Songs still under copyright have only chords in that file, so they are
// chord charts here too: no tune and no words.
// The result is app/src/piano/data/songs.json. --words also prints the words, to read the hyphens over.
// The fingers are worked out by the app's own code, which Vite reads. So app/ needs its npm install first.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CHORDS_ONLY, LEFT_OUT, PIANO } from './piano.mjs';

const APP = path.join(import.meta.dirname, '../../app');
const { runnerImport } = await import(pathToFileURL(createRequire(path.join(APP, 'package.json')).resolve('vite')).href);
const { fingersFor, printed } = (await runnerImport(path.join(APP, 'src/piano/music/fingering.ts'), { configFile: false, root: APP, logLevel: 'error' })).module;

const words = process.argv.includes('--words');
const file = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? path.join(import.meta.dirname, '../melodies/songs.txt');
if (!fs.existsSync(file)) { console.error(`There is no ${file}. Give the path to the guitar app's tools/melodies/songs.txt.`); process.exit(1); }
const OUT = path.join(APP, 'src/piano/data/songs.json');

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const OPEN = { 6: 40, 5: 45, 4: 50, 3: 55, 2: 59, 1: 64 };
const BLACK = new Set([1, 3, 6, 8, 10]);
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const pitchClass = (name) => (PC[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? 11 : 0)) % 12;
const sounding = (notes) => notes.filter((n) => !n.rest);
const tuneOf = (s) => [...s.pickup, ...s.bars.flat()];

// ---- Read the guitar file ----

/** ".5" or "1/3" beats. */
const long = (text) => { const [a, b = 1] = text.split('/').map(Number); return a / b; };

function read(text) {
  const songs = [];
  let song;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [word, ...more] = line.split(' ');
    const rest = more.join(' ').trim();
    if (word === 'song') {
      const [id, title, meta] = rest.split('|').map((s) => s.trim());
      song = { id, title, meta, pickup: [], bars: [], parts: [] };
      songs.push(song);
    } else if (word === 'shelf') song.shelf = rest;
    else if (word === 'time') [song.beats, song.tempo] = rest.split('|').map((s) => Number(s.replace(/\D+/g, '')));
    else if (word === 'chords') song.chords = rest.split('|').map((bar) => bar.trim().replace(/\*/g, '').split(/\s+/));
    else if (word === 'parts') song.parts = rest.split(',').map((p) => { const [, bar, name] = p.trim().match(/^(\d+) (.+)$/); return { bar: Number(bar), name }; });
    else if (word === 'bar' || word === 'pick') {
      const notes = rest.split(/\s+/).map((token) => {
        const [place, a, b] = token.split(':');
        if (place === 'r') return { rest: true, beats: long(a) };
        const m = place.match(/^([A-G][#b]?)(-?\d)$/);
        const key = m ? 12 * (Number(m[2]) + 1) + PC[m[1][0]] + (m[1][1] === '#' ? 1 : m[1][1] === 'b' ? -1 : 0) : OPEN[place.split('/')[0]] + Number(place.split('/')[1]);
        return { key, word: a === '-' ? '_' : a.replaceAll('~', ' '), beats: long(b) };
      });
      if (word === 'bar') song.bars.push(notes); else song.pickup.push(...notes);
    }
  }
  return songs;
}

// ---- Choose a key ----

const SIGNATURE = { 0: 0, 7: 1, 5: 1, 2: 2, 10: 2 }; // how many sharps or flats C, G, F, D and Bb have
const KNOWN = new Set(['C', 'G7', 'F', 'G', 'Am', 'Dm']); // chords that lie under the hand in C
const rootOf = (chord) => chord.match(/^[A-G][#b]?/)[0];

function tonicOf(s) {
  const m = s.meta.match(/\b([A-G][#b]?) (major|minor)\b/);
  if (m) return { pc: pitchClass(m[1]), minor: m[2] === 'minor' };
  const first = s.chords[0][0];
  return { pc: pitchClass(first), minor: /^[A-G][#b]?m(?!aj)/.test(first) };
}

function keyForTune(s, fixed) {
  const { pc, minor } = tonicOf(s);
  const all = sounding(tuneOf(s)).map((n) => n.key);
  // Old minor tunes with a raised sixth note (Dorian) have the signature of the key a whole step below.
  const has = (step) => all.some((k) => (k - pc + 120) % 12 === step);
  const dorian = minor && has(9) && !has(8);
  let best;
  for (let move = fixed ?? -12; move <= (fixed ?? 30); move++) {
    const major = (pc + move + (dorian ? 10 : minor ? 3 : 0) + 120) % 12;
    if (!(major in SIGNATURE)) continue;
    const low = Math.min(...all) + move;
    const high = Math.max(...all) + move;
    if (low < 60 && fixed === undefined) continue; // the left hand lives below middle C
    const black = all.filter((k) => BLACK.has((k + move) % 12)).length / all.length;
    // Up to the A above the staff is fine. Chords that the lessons do not teach count a little.
    const strange = [...new Set(s.chords.flat())].filter((c) => !KNOWN.has(moveChord(c, move, major))).length;
    const cost = SIGNATURE[major] * 3 + black * 14 + strange * 0.5 + Math.max(0, high - 79) * 0.6 + Math.max(0, high - 81) * 6 + (low - 60) * 0.12;
    if (!best || cost < best.cost) best = { move, cost, major, minor, dorian };
  }
  return best;
}

function keyForChords(s) {
  const { pc, minor } = tonicOf(s);
  const list = [...new Set(s.chords.flat())];
  let best;
  for (let move = -6; move <= 5; move++) {
    const major = (pc + move + (minor ? 3 : 0) + 120) % 12;
    if (!(major in SIGNATURE)) continue;
    const home = [0, 2, 4, 5, 7, 9, 11].map((x) => (x + major) % 12);
    const cost = list.reduce((sum, c) => {
      const r = (pitchClass(rootOf(c)) + move + 12) % 12;
      return sum + (BLACK.has(r) ? 4 : 0) + (home.includes(r) ? 0 : 1);
    }, SIGNATURE[major] * 1.6 + Math.abs(move) * 0.05);
    if (!best || cost < best.cost) best = { move, cost, major, minor };
  }
  return best;
}

const spell = (pc, major) => ([5, 10, 3, 0].includes(major) ? FLAT : SHARP)[(pc + 120) % 12];
const keyName = ({ major, minor, dorian }) => (dorian ? `${spell(major + 2, major)}dor` : minor ? `${spell(major + 9, major)}m` : spell(major, major));
const moveChord = (chord, move, major) => spell(pitchClass(rootOf(chord)) + move, major) + chord.slice(rootOf(chord).length).replace(/\/([A-G][#b]?)$/, '');

// ---- Words and fingers ----

const list = (text) => text.split(/[\s|]+/).filter(Boolean);

function takeWords(s, text) {
  const notes = sounding(tuneOf(s));
  const mine = list(text);
  if (mine.length !== notes.length) throw new Error(`${s.id}: ${mine.length} words for ${notes.length} notes`);
  notes.forEach((n, i) => { n.word = mine[i].replaceAll('~', ' '); });
}

function takeFingers(s, move, unit, major, given) {
  const beat = unit === 8 ? 3 : 1;
  const flats = [5, 10].includes(major);
  const notes = [];
  let last = null;
  let rested = false;
  for (const n of tuneOf(s)) {
    if (n.rest) { rested = true; continue; }
    const ends = last && /[,.!?;:]$/.test(last.word) && last.beats >= beat;
    notes.push({ note: n, key: n.key + move, quick: n.beats < beat, breath: Boolean(rested || ends || (last && last.beats >= 2 * beat)) });
    last = n;
    rested = false;
  }
  const mine = given && list(given);
  if (mine && mine.length !== notes.length) throw new Error(`${s.id}: ${mine.length} fingers for ${notes.length} notes`);
  const shown = mine?.includes('.')
    ? mine.map((f) => (f === '.' ? null : Number(f)))
    : printed(notes, mine?.map(Number) ?? fingersFor(notes, flats), flats);
  shown.forEach((f, i) => { notes[i].note.finger = f; });
}

// ---- Write ----

const whites = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i).filter((k) => !BLACK.has(k % 12)).length;
/** A note as the app reads it. Only what is known is written down. */
const note = (n, move) => (n.rest
  ? { keys: [], beats: n.beats }
  : { keys: [n.key + move], beats: n.beats, ...(n.word && { word: n.word }), ...(n.finger && { fingers: [n.finger] }), ...(n.left && { left: true }), ...(n.flat && { signs: [-1] }) });

function convert(s) {
  const own = PIANO[s.id] ?? {};
  for (const [bar, names] of Object.entries(own.bars ?? {})) s.chords[bar - 1] = names.split(' ');
  const tune = s.bars.length > 0 && !CHORDS_ONLY.has(s.id);
  const key = tune ? keyForTune(s, own.move) : keyForChords(s);
  const { move, major, minor } = key;
  const unit = s.beats === 6 || /3\/8/.test(s.meta) ? 8 : 4;
  const tempo = own.tempo ?? s.tempo;
  const chords = own.chords?.split('|').map((bar) => bar.trim()) ?? s.chords.map((bar) => bar
    .map((c) => moveChord(c, move, major))
    .map((c) => (tune && own.swap?.[c]) || (tune && major === 0 && !minor && c === 'G' ? 'G7' : c))
    .filter((c, i, all) => c !== all[i - 1]).join(' '));
  if (tune && chords.length !== s.bars.length) throw new Error(`${s.id}: ${chords.length} bars of chords for ${s.bars.length} bars`);
  const kinds = new Set(chords.flatMap((bar) => bar.split(' '))).size;
  const song = {
    id: s.id, title: own.title ?? s.title, by: own.by ?? s.meta.split('·')[0].trim(), ...(own.part && { part: own.part }), ...(own.swedish && { swedish: own.swedish }),
    shelf: s.shelf, stage: own.stage ?? 0, beats: s.beats, unit, tempo,
    // A song opens at the tempo of a lesson. The tempo it is sung at is one tap away. In 2/4 a beat holds more notes.
    learn: own.learn ?? Math.min(tempo, unit === 8 ? 120 : !tune ? 80 : s.beats === 2 ? 48 : 72),
    key: keyName(key), chords,
  };
  if (!tune) {
    song.stage ||= kinds <= 4 ? 3 : 4;
    if (s.parts.length) song.parts = s.parts;
    if (words) console.log(`\n${s.title}, chords only, in ${song.key}: ${chords.join(' | ')}`);
    return { ...song, pickup: [], tune: [] };
  }
  if (own.words) takeWords(s, own.words);
  takeFingers(s, move, unit, major, own.fingers);
  const all = sounding(tuneOf(s));
  own.left?.forEach((i) => { all[i - 1].left = true; });
  own.flat?.forEach((i) => { all[i - 1].flat = true; });
  const low = Math.min(...all.map((n) => n.key)) + move;
  const high = Math.max(...all.map((n) => n.key)) + move;
  const quick = all.some((n) => n.beats < (unit === 8 ? 1 : 0.5)) ? 1 : 0;
  const hard = (whites(low, high) - 5) + (kinds - 2) * 0.7 + quick;
  song.stage ||= hard <= 3.2 ? 2 : hard <= 6.2 ? 3 : 4;
  if (own.quiet) song.quiet = own.quiet;
  if (own.under) song.under = own.under;
  if (own.early) song.early = own.early;
  if (words) console.log(`\n${s.title}, in ${song.key}, stage ${song.stage}\n  ${all.map((n) => n.word).join(' ').replace(/- /g, '-').replace(/ _/g, '_')}`);
  return { ...song, pickup: s.pickup.map((n) => note(n, move)), tune: s.bars.map((bar) => bar.map((n) => note(n, move))) };
}

/** JSON with one bar on a line, so that a change to a song is easy to see. */
function write(songs) {
  const entry = (song) => {
    const lines = Object.entries(song).map(([k, v]) => (k === 'tune' && v.length ? `"tune": [\n    ${v.map((bar) => JSON.stringify(bar)).join(',\n    ')}\n  ]` : `"${k}": ${JSON.stringify(v)}`));
    return ` {\n  ${lines.join(',\n  ')}\n }`;
  };
  return `[\n${songs.map(entry).join(',\n')}\n]\n`;
}

const songs = read(fs.readFileSync(file, 'utf8')).filter((s) => !LEFT_OUT.has(s.id)).map(convert);
for (const id of Object.keys(PIANO)) if (!songs.some((s) => s.id === id)) throw new Error(`${id} stands in piano.mjs but not in the guitar file`);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, write(songs));
const tunes = songs.filter((s) => s.tune.length).length;
console.log(`${tunes} tunes and ${songs.length - tunes} chord charts written to ${path.relative(process.cwd(), OUT)}`);
