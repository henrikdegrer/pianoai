// Made the mockup's songs from the guitar app's song file as it was then, and new-songs.txt beside this script.
// The songs of the app itself come from tools/songs/build.mjs.
//
//   node tools/mockup/from-guitar.mjs <path to guardian/tools/melodies/songs.txt> [--words]
//
// Tunes move to C if they can, because the path teaches the chords C, G7 and F, and otherwise to the key
// with the fewest black keys. The right hand always stays above the left hand. Finger numbers for the
// right hand are worked out by the rules in fingering.mjs.
// Songs that have only chords there (still under copyright) come over as chord charts, in an easy key.
// The result is docs/mockup/library.js. --words also prints the lyrics, to check the hyphens by eye.
//
// The guitar file has no hyphens between the syllables of a word. They are put back with a word list
// (npm package an-array-of-english-words, fetched to a temporary folder) and the exceptions below.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fingers, printed } from '../songs/fingering.mjs';

const [file, flag] = process.argv.slice(2);
if (!file) { console.error('Give the path to songs.txt'); process.exit(1); }
const NEW = path.join(import.meta.dirname, 'new-songs.txt');
const OUT = path.join(import.meta.dirname, '../../docs/mockup/library.js');

// Songs that the piano app writes out by hand, with fingers, or that are guitar parts rather than tunes.
const BY_HAND = new Set(['sn', 'jb', 'oj', 'tw', 'os', 'jw']);
const CHORDS_ONLY = new Set(['bl', 'hr']);
// Chords that are swapped for one the player has learned, where it fits the tune just as well.
const SIMPLER = { ot: { Dm: 'G7' } };
// Bars where another chord fits the tune better, in the key of the guitar file.
const BETTER = { an: { 13: 'G', 19: 'G' }, dh: { 11: 'G' }, ot: { 5: 'G C' } };
const TITLE = { bl: '12-bar blues' };
const BY = { am: 'James R. Murray, 1887', bl: 'Traditional' };
const SHELF = { vk: 'swedish', rr: 'swedish', nj: 'swedish', lu: 'swedish' };
// Fingers written by hand, one for every note, where the usual ones are well known.
const A = '5 4 5 2 4 3 1 1 2 4 5';
const RR = '4 3 2 1 2 3 5 4';
const RR2 = '2 2 5 2 2 2 5 5 5 4 3 4 2 2 1';
const NJ = '5 5 5 5 2 1 2';
const FINGERS = {
  rr: `${RR} ${RR} ${RR2} 5 5 4 3 3 3 2 3 4 4 4 3 2 2 2 1 2 3 ${RR2}`,
  nj: `${NJ} ${NJ} 5 4 1 2 3 4 5 5 ${NJ} ${NJ} 5 4 1 2 3 4 5 4 3 3 3 5 3 3 3 2 2 4 2 2 2 1 3 4 2 1 2 4 3`,
  lu: '2 2 5 5 4 4 1 1 3 3 2 2 1 4 3 3 2 1 3 2 1 5 4 5 4 3 2 1 4 5 4 2 1 2 5 5 4 4 2 2 1 1 5 5 4 5 4 4 3',
  fe: `5 4 ${A} 1 2 4 5 1 5 4 ${A} 1 3 2 1 1 2 3 4 1 5 4 3 1 5 4 3 1 5 4 3 1 5 4 ${A} 1 2 4 5 1 5 4 ${A} 1 3 2 1`,
};
// Bars where the left hand rests on every level, as Beethoven wrote it.
const QUIET = { fe: [1, 5, 13, 17] };
const PART = { fe: 'first part, shortened' };
const LEARN = { fe: 84 }; // a slower tempo to open with

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const OPEN = { 6: 40, 5: 45, 4: 50, 3: 55, 2: 59, 1: 64 };
const pitchClass = (name) => (PC[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? 11 : 0)) % 12;
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// ---- Read the guitar file ----

const songs = [];
let song;
for (const [source, raw] of [file, NEW].flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').map((line) => [f, line]))) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const [word, ...more] = line.split(' ');
  const rest = more.join(' ').trim();
  if (word === 'song') {
    const [id, title, meta] = rest.split('|').map((s) => s.trim());
    song = { id, title, meta, pickup: [], bars: [], own: source === NEW };
    songs.push(song);
  } else if (word === 'shelf') song.shelf = { xmas: 'christmas', famous: 'famous', mine: 'folk' }[rest];
  else if (word === 'time') {
    const [beats, tempo] = rest.split('|').map((s) => Number(s.replace(/\D+/g, '')));
    Object.assign(song, { beats, tempo });
  } else if (word === 'chords') song.chords = rest.split('|').map((bar) => bar.trim().replace(/\*/g, '').split(/\s+/));
  else if (word === 'bar' || word === 'pick') {
    const notes = rest.split(/\s+/).map((token) => {
      const [place, a, b] = token.split(':');
      if (place === 'r') return { rest: true, beats: Number(a) };
      const m = place.match(/^([A-G][#b]?)(-?\d)$/);
      const midi = m ? 12 * (Number(m[2]) + 1) + PC[m[1][0]] + (m[1][1] === '#' ? 1 : m[1][1] === 'b' ? -1 : 0) : OPEN[place.split('/')[0]] + Number(place.split('/')[1]);
      return { midi, word: a, beats: Number(b) };
    });
    if (word === 'bar') song.bars.push(notes); else song.pickup.push(...notes);
  }
}

// ---- Choose a key ----

const SIGNATURE = { 0: 0, 7: 1, 5: 1, 2: 2, 10: 2 }; // how many sharps or flats C, G, F, D and Bb have
const KNOWN = new Set(['C', 'G7', 'F', 'G', 'Am', 'Dm']); // chords that lie under the hand in C
function tonicOf(s) {
  const m = s.meta.match(/\b([A-G][#b]?) (major|minor)\b/);
  if (m) return { pc: pitchClass(m[1]), minor: m[2] === 'minor' };
  const first = s.chords[0][0];
  return { pc: pitchClass(first), minor: /^[A-G][#b]?m(?!aj)/.test(first) };
}
const rootOf = (chord) => chord.match(/^[A-G][#b]?/)[0];

function keyForTune(s) {
  const { pc, minor } = tonicOf(s);
  const all = [...s.pickup, ...s.bars.flat()].filter((n) => !n.rest).map((n) => n.midi);
  // Old minor tunes with a raised sixth note (Dorian) have the signature of the key a whole step below.
  const has = (step) => all.some((m) => (m - pc + 120) % 12 === step);
  const dorian = minor && has(9) && !has(8);
  let best;
  for (let move = -12; move <= 30; move++) {
    const major = (pc + move + (dorian ? 10 : minor ? 3 : 0) + 120) % 12;
    if (!(major in SIGNATURE)) continue;
    const low = Math.min(...all) + move;
    const high = Math.max(...all) + move;
    if (low < 60) continue; // the left hand lives below middle C
    const black = all.filter((m) => [1, 3, 6, 8, 10].includes((m + move) % 12)).length / all.length;
    // Up to the A above the staff is fine. Chords that the path does not teach count a little.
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
      return sum + ([1, 3, 6, 8, 10].includes(r) ? 4 : 0) + (home.includes(r) ? 0 : 1);
    }, SIGNATURE[major] * 1.6 + Math.abs(move) * 0.05);
    if (!best || cost < best.cost) best = { move, cost, major, minor };
  }
  return best;
}

const spell = (pc, major) => ([5, 10, 3].includes(major) ? FLAT : major === 0 ? FLAT : SHARP)[(pc + 120) % 12];
const keyName = ({ major, minor, dorian }) => (dorian ? `${spell(major + 2, major)}dor` : minor ? `${spell(major + 9, major)}m` : spell(major, major));
const moveChord = (chord, move, major) => spell(pitchClass(rootOf(chord)) + move, major) + chord.slice(rootOf(chord).length).replace(/\/([A-G][#b]?)$/, '');

// ---- Put the hyphens back ----

function wordList() {
  const dir = path.join(os.tmpdir(), 'pianoai-words');
  const list = path.join(dir, 'package', 'index.json');
  if (!fs.existsSync(list)) {
    fs.mkdirSync(dir, { recursive: true });
    const pack = execFileSync('npm', ['pack', 'an-array-of-english-words@2.0.0', '--silent'], { cwd: dir }).toString().trim().split('\n').pop();
    execFileSync('tar', ['xzf', pack], { cwd: dir });
  }
  return new Set(JSON.parse(fs.readFileSync(list, 'utf8')));
}
const EXTRA = new Set(['bethlehem', 'gloria', 'excelsis', 'hosanna', 'rosemary', 'scarborough', 'dormez', 'jacques', 'frère', 'sonnez', 'matines', 'everlasting', 'christmas']);
// Short words that the list would leave apart, because their parts are words too.
const ALWAYS = new Set(['going', 'also', 'away', 'asleep', 'adore', 'upon', 'santa', "satan's", 'afar', 'reply', 'angel', 'deo', 'manger', "summer's", "wouldn't", 'shineth']);
const NEVER = new Set(['truelove', 'whenwe', 'outjumps', 'langsyne']);
const clean = (s) => s.toLowerCase().replace(/[^a-zà-ÿ']/g, '');

function hyphens(notes, words, apart = new Set()) {
  const sung = notes.filter((n) => !n.rest);
  const heads = sung.filter((n) => n.word && n.word !== '-');
  for (let i = 0; i < heads.length;) {
    let take = 1;
    for (let k = Math.min(5, heads.length - i); k > 1; k--) {
      const parts = heads.slice(i, i + k).map((n) => clean(n.word));
      const joined = parts.join('');
      // A capital inside the group, or an ending mark, means a new word starts there.
      if (heads.slice(i + 1, i + k).some((n) => /^[A-ZÀ-Þ]/.test(n.word)) || heads.slice(i, i + k - 1).some((n) => /[.,!?;:]$/.test(n.word))) continue;
      const known = words.has(joined) || EXTRA.has(joined);
      const real = (w) => w.length > 0 && (words.has(w) || ['a', 'i', 'o'].includes(w));
      // Two real words that also make a longer word ("in" + "to") stay apart, unless the longer word is long.
      if (apart.has(joined)) continue;
      if (ALWAYS.has(joined) || (known && !NEVER.has(joined) && !(parts.every(real) && joined.length < 6))) { take = k; break; }
    }
    for (let k = 0; k < take - 1; k++) heads[i + k].word += '-';
    i += take;
  }
  for (const n of sung) if (n.word === '-' || !n.word) n.word = '_';
}

// ---- Write ----

const NOTE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const pitch = (midi) => NOTE[midi % 12] + (Math.floor(midi / 12) - 1);
const token = (n, move) => (n.rest ? `r,${n.beats}` : `${pitch(n.midi + move)},${n.beats},${n.finger ?? ''},${n.word}`);

/** Adds the printed finger numbers to the notes of a tune. */
function addFingers(s, move, unit, flats) {
  const beat = unit === 8 ? 3 : 1;
  const notes = [];
  let last = null;
  let rested = false;
  for (const n of [...s.pickup, ...s.bars.flat()]) {
    if (n.rest) { rested = true; continue; }
    const ends = last && /[,.!?;:]$/.test(last.word) && last.beats >= beat;
    notes.push({ note: n, midi: n.midi + move, quick: n.beats < beat, breath: Boolean(rested || ends || (last && last.beats >= 2 * beat)) });
    last = n;
    rested = false;
  }
  const given = FINGERS[s.id]?.split(' ').map(Number);
  if (given && given.length !== notes.length) throw new Error(`${s.id}: ${given.length} fingers for ${notes.length} notes`);
  printed(notes, given ?? fingers(notes, flats), flats).forEach((f, i) => { notes[i].note.finger = f; });
}
const whites = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i).filter((m) => ![1, 3, 6, 8, 10].includes(m % 12)).length;

const words = wordList();
const out = [];
for (const s of songs) {
  if (BY_HAND.has(s.id)) continue;
  for (const [bar, names] of Object.entries(BETTER[s.id] ?? {})) s.chords[bar - 1] = names.split(' ');
  const tune = s.bars.length > 0 && !CHORDS_ONLY.has(s.id);
  const key = tune ? keyForTune(s) : keyForChords(s);
  const from = tonicOf(s);
  const entry = {
    id: s.id, title: TITLE[s.id] ?? s.title, by: BY[s.id] ?? s.meta.split('·')[0].trim(), shelf: SHELF[s.id] ?? s.shelf, beats: s.beats, unit: s.beats === 6 || /3\/8/.test(s.meta) ? 8 : 4, tempo: s.tempo,
    key: keyName(key), was: spell(from.pc, from.pc) + (from.minor ? 'm' : ''),
    chords: s.chords.map((bar) => bar.map((c) => moveChord(c, key.move, key.major)).map((c) => (tune && SIMPLER[s.id]?.[c]) || (tune && key.major === 0 && !key.minor && c === 'G' ? 'G7' : c)).filter((c, i, all) => c !== all[i - 1]).join(' ')).join(' | '),
  };
  const kinds = new Set(entry.chords.split(/[ |]+/)).size;
  if (tune) {
    const all = [...s.pickup, ...s.bars.flat()].filter((n) => !n.rest);
    if (!s.own) hyphens([...s.pickup, ...s.bars.flat()], words, new Set(s.id === 'uh' ? ['upon'] : []));
    else if (all.some((n) => n.word)) all.forEach((n) => { if (n.word === '-') n.word = '_'; });
    else entry.wordless = true;
    if (QUIET[s.id]) entry.quiet = QUIET[s.id];
    if (PART[s.id]) entry.part = PART[s.id];
    if (LEARN[s.id]) entry.learn = LEARN[s.id];
    const low = Math.min(...all.map((n) => n.midi)) + key.move;
    const high = Math.max(...all.map((n) => n.midi)) + key.move;
    entry.range = [low, high];
    addFingers(s, key.move, entry.unit, [5, 10].includes(key.major));
    if (s.pickup.length) entry.pickup = s.pickup.map((n) => token(n, key.move)).join(' ');
    entry.bars = s.bars.map((bar) => bar.map((n) => token(n, key.move)).join(' '));
    const quick = all.some((n) => n.beats < (entry.unit === 8 ? 1 : 0.5)) ? 1 : 0;
    const hard = (whites(low, high) - 5) + (kinds - 2) * 0.7 + quick;
    entry.stage = hard <= 3.2 ? 2 : hard <= 6.2 ? 3 : 4;
    if (flag === '--words') console.log(`\n${s.title} (${entry.was} to ${entry.key}, ${pitch(low)}-${pitch(high)}, stage ${entry.stage})\n  ${all.map((n) => n.word).join(' ').replace(/- /g, '-').replace(/ _/g, '_')}`);
  } else {
    entry.chart = true;
    entry.stage = kinds <= 4 ? 3 : 4;
    if (flag === '--words') console.log(`\n${s.title} (${entry.was} to ${entry.key}, chords only)  ${entry.chords}`);
  }
  out.push(entry);
}
fs.writeFileSync(OUT, `// Made by tools/mockup/from-guitar.mjs from the guitar app's song file. Do not edit by hand.\n// Tunes are traditional or public domain. Songs still under copyright are chord charts only: no tune, no words.\nexport const LIBRARY = ${JSON.stringify(out, null, 1)};\n`);
console.log(`\n${out.filter((e) => !e.chart).length} tunes and ${out.filter((e) => e.chart).length} chord charts written to ${path.relative(process.cwd(), OUT)}`);
