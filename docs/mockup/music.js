// The songs, their five left-hand levels, and the written notes (as ABC text for the abcjs library).
// Six songs are written out here with fingers. The others come from the guitar app, through library.js.
//
// The right hand is the same on every level. The level says how much the left hand does:
//   1 nothing · 2 one note · 3 two notes of the chord · 4 the whole chord · 5 the chord broken up
// The chords lie so close together that the left hand never leaves its place. With two notes the little
// finger does not have to move at all: C is C and G, G7 is F and G, F is F and A. The whole chord adds
// the note that was missing, and only then the little finger moves down to B for G7.

import { LIBRARY } from './library.js';

export const LEVELS = [
  { n: 1, name: 'Tune', left: 'The left hand rests' },
  { n: 2, name: 'One note', left: 'One low note per chord' },
  { n: 3, name: 'Two notes', left: 'Two notes of the chord' },
  { n: 4, name: 'Chord', left: 'Three notes, held softly' },
  { n: 5, name: 'Broken chord', left: 'The same notes, one by one' },
];

/** The same idea for songs that are only chords, where the right hand has the chord and the left hand the bass. */
export const CHART_LEVELS = [
  { n: 1, name: 'Bass', left: 'One low note per chord, left hand' },
  { n: 2, name: 'Chord', left: 'Three notes held, right hand' },
  { n: 3, name: 'Both', left: 'Bass and chord together' },
  { n: 4, name: 'On the beat', left: 'The chord again on every beat' },
  { n: 5, name: 'Broken chord', left: 'The chord, one note at a time' },
];

// ---- Chords in any key ----

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHAPES = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 10], m7: [0, 3, 10], maj7: [0, 4, 11], 6: [0, 4, 9], '6/9': [0, 4, 9], sus4: [0, 5, 7], '7sus4': [0, 5, 10] };

export function chordTones(name) {
  const [, root, kind] = name.match(/^([A-G][#b]?)(.*)$/);
  const pc = (STEP[root[0]] + (root[1] === '#' ? 1 : root[1] === 'b' ? 11 : 0)) % 12;
  if (!(kind in SHAPES)) throw new Error(`Unknown chord ${name}`);
  return { root: pc, tones: SHAPES[kind].map((t) => (pc + t) % 12) };
}

/** The chord as three close notes between two limits, moving as little as possible from the shape before. */
export function closeShape(name, before, low, high) {
  const { tones } = chordTones(name);
  let best = null;
  for (let bottom = low; bottom <= high - 7; bottom++) {
    if (!tones.includes(bottom % 12)) continue;
    const notes = [bottom];
    for (let m = bottom + 1; notes.length < 3 && m < bottom + 12; m++) if (tones.includes(m % 12)) notes.push(m);
    if (notes.length < 3 || notes[2] > high) continue;
    const cost = notes.reduce((sum, m, i) => sum + Math.abs(m - before[i]), 0);
    if (!best || cost < best.cost) best = { notes, cost };
  }
  return best.notes;
}
/** Little finger, then middle or index finger, then thumb. The index finger takes the wide lower gap. In a small
    shape with a black key on top (C, D and F sharp in D7) the index finger takes that key, not the thumb. */
export const leftFingers = (notes) => ([1, 3, 6, 8, 10].includes(notes[2] % 12) && notes[2] - notes[0] <= 6 ? [5, 4, 2] : [5, notes[1] - notes[0] >= 5 ? 2 : 3, 1]);

/**
 * Which two notes of a close shape to play on level 3, always with the note that names the chord and
 * without a stretch: the outer two (C and G), the upper two when the name note lies in the middle
 * (F and A in the F chord) or on top of a seventh (F and G in G7), and the lower two when a seventh
 * stands on its name note (C and E in C7).
 */
function twoOf(notes, name) {
  const { root, tones } = chordTones(name);
  const place = notes.findIndex((m) => m % 12 === root);
  const seventh = [10, 11].includes((tones[2] - root + 12) % 12);
  if (place === 1 || (place === 2 && seventh)) return [1, 2];
  return place === 0 && seventh ? [0, 1] : [0, 2];
}

// A note is pitch,beats,finger,word. The finger is printed only where it helps. A word that goes on ends with "-".
// "r" is a rest, and a note that starts with "<" is played by the left hand.
const SONGS = [
  {
    id: 'jingle', title: 'Jingle Bells', part: 'chorus', by: 'James Pierpont, 1857', shelf: 'christmas', stage: 1, beats: 4, tempo: 88,
    reach: 'Five keys, C to G', chords: 'C | C | C | C | F | C | G7 | G7 | C | C | C | C | F | C | G7 | C',
    bars: [
      'E4,1,3,Jin- E4,1,,gle E4,2,,bells,', 'E4,1,,jin- E4,1,,gle E4,2,,bells,', 'E4,1,,jin- G4,1,5,gle C4,1.5,1,all D4,.5,,the', 'E4,4,,way!',
      'F4,1,4,Oh, F4,1,,what F4,1.5,,fun F4,.5,,it', 'F4,1,,is E4,1,,to E4,1,,ride E4,.5,,in E4,.5,,a', 'E4,1,3,one- D4,1,,horse D4,1,,o- E4,1,,pen', 'D4,2,,sleigh, G4,2,5,hey!',
      'E4,1,3,Jin- E4,1,,gle E4,2,,bells,', 'E4,1,,jin- E4,1,,gle E4,2,,bells,', 'E4,1,,jin- G4,1,5,gle C4,1.5,1,all D4,.5,,the', 'E4,4,,way!',
      'F4,1,4,Oh, F4,1,,what F4,1.5,,fun F4,.5,,it', 'F4,1,,is E4,1,,to E4,1,,ride E4,.5,,in E4,.5,,a', 'G4,1,5,one- G4,1,,horse F4,1,,o- D4,1,2,pen', 'C4,4,1,sleigh!',
    ],
  },
  {
    id: 'ode', title: 'Ode to Joy', by: 'Ludwig van Beethoven, 1824', shelf: 'famous', stage: 1, beats: 4, tempo: 84,
    reach: 'Five keys, and one low G for the left hand', chords: 'C | G7 | C | G7 | C | G7 | C | G7 C | G7 C | G7 C | G7 C | C G7 | C | G7 | C | G7 C',
    bars: [
      'E4,1,3,1 E4,1,,2 F4,1,,3 G4,1,,4', 'G4,1,,1 F4,1,,2 E4,1,,3 D4,1,,4', 'C4,1,1,1 C4,1,,2 D4,1,,3 E4,1,,4', 'E4,1.5,,1~(2) D4,.5,,and D4,2,,3',
      'E4,1,3,1 E4,1,,2 F4,1,,3 G4,1,,4', 'G4,1,,1 F4,1,,2 E4,1,,3 D4,1,,4', 'C4,1,1,1 C4,1,,2 D4,1,,3 E4,1,,4', 'D4,1.5,,1~(2) C4,.5,,and C4,2,,3',
      'D4,1,2,1 D4,1,,2 E4,1,,3 C4,1,,4', 'D4,1,,1 E4,.5,,2 F4,.5,,and E4,1,,3 C4,1,,4', 'D4,1,,1 E4,.5,,2 F4,.5,,and E4,1,,3 D4,1,,4', 'C4,1,1,1 D4,1,,2 <G3,2,1,3',
      'E4,1,3,1 E4,1,,2 F4,1,,3 G4,1,,4', 'G4,1,,1 F4,1,,2 E4,1,,3 D4,1,,4', 'C4,1,1,1 C4,1,,2 D4,1,,3 E4,1,,4', 'D4,1.5,,1~(2) C4,.5,,and C4,2,,3',
    ],
  },
  {
    id: 'twinkle', title: 'Twinkle, Twinkle, Little Star', by: 'Traditional French', shelf: 'famous', stage: 2, beats: 4, tempo: 92,
    reach: 'Six keys, C to A: the hand moves a little', chords: 'C | F C | F C | G7 C | C F | C G7 | C F | C G7 | C | F C | F C | G7 C',
    bars: [
      'C4,1,1,Twin- C4,1,,kle, G4,1,4,twin- G4,1,,kle,', 'A4,1,5,lit- A4,1,,tle G4,2,,star,', 'F4,1,4,how F4,1,,I E4,1,,won- E4,1,,der', 'D4,1,,what D4,1,,you C4,2,,are.',
      'G4,1,5,Up G4,1,,a- F4,1,,bove F4,1,,the', 'E4,1,,world E4,1,,so D4,2,,high,', 'G4,1,5,like G4,1,,a F4,1,,dia- F4,1,,mond', 'E4,1,,in E4,1,,the D4,2,,sky.',
      'C4,1,1,Twin- C4,1,,kle, G4,1,4,twin- G4,1,,kle,', 'A4,1,5,lit- A4,1,,tle G4,2,,star,', 'F4,1,4,how F4,1,,I E4,1,,won- E4,1,,der', 'D4,1,,what D4,1,,you C4,2,,are.',
    ],
  },
  {
    id: 'susanna', title: 'Oh! Susanna', by: 'Stephen Foster, 1848', shelf: 'famous', stage: 2, beats: 4, tempo: 100,
    reach: 'Six keys, C to A', chords: 'C | C | C | G7 | C | C | C G7 | C | F | F | C | G7 | C | C | C G7 | C',
    pickup: 'C4,.5,1,Oh, D4,.5,,I',
    bars: [
      'E4,1,3,come G4,1,4,from G4,1.5,,Al- A4,.5,,a-', 'G4,1,,bam- E4,1,,a C4,1.5,1,with D4,.5,,my', 'E4,1,,ban- E4,1,,jo D4,1,,on C4,1,,my', 'D4,3,2,knee, C4,.5,1,I\'m D4,.5,,go-',
      'E4,1,3,ing G4,1,4,to G4,1.5,,Lou- A4,.5,,i-', 'G4,1,,si- E4,1,,an- C4,1.5,1,a D4,.5,,my', 'E4,1,,true E4,1,,love D4,1,,for D4,1,,to', 'C4,4,1,see.',
      'F4,2,3,Oh! F4,2,,Su-', 'A4,1,5,san- A4,2,,na, A4,1,,oh', 'G4,1,4,don\'t G4,1,,you E4,1,2,cry C4,1,1,for', 'D4,3,2,me, C4,.5,1,for D4,.5,,I',
      'E4,1,3,come G4,1,4,from G4,1.5,,Al- A4,.5,,a-', 'G4,1,,bam- E4,1,,a C4,1.5,1,with D4,.5,,my', 'E4,1,,ban- E4,1,,jo D4,1,,on D4,1,,my', 'C4,3,1,knee. r,1',
    ],
  },
  {
    id: 'silent', title: 'Silent Night', by: 'Franz Gruber, 1818', shelf: 'christmas', stage: 3, beats: 3, tempo: 84,
    reach: 'Eleven keys, C to F: the widest of the carols', chords: 'C | C | C | C | G7 | G7 | C | C | F | F | C | C | F | F | C | C | G7 | G7 | C | C | C | G7 | C | C',
    bars: [
      'G4,1.5,3,Si- A4,.5,,lent G4,1,,night,', 'E4,3,1,_', 'G4,1.5,3,ho- A4,.5,,ly G4,1,,night,', 'E4,3,1,_', 'D5,2,5,all D5,1,,is', 'B4,3,3,calm,', 'C5,2,4,all C5,1,,is', 'G4,3,1,bright.',
      'A4,2,3,Round A4,1,,yon', 'C5,1.5,5,vir- B4,.5,,gin A4,1,,mo-', 'G4,1.5,2,ther A4,.5,,and G4,1,,child,', 'E4,3,1,_', 'A4,2,3,ho- A4,1,,ly', 'C5,1.5,5,in- B4,.5,,fant A4,1,,so', 'G4,1.5,2,ten- A4,.5,,der G4,1,,and', 'E4,3,1,mild,',
      'D5,2,3,sleep D5,1,,in', 'F5,1.5,5,heav- D5,.5,,en- B4,1,1,ly', 'C5,3,2,peace,', 'E5,3,4,_', 'C5,1.5,5,sleep G4,.5,3,in E4,1,1,heav-', 'G4,1.5,5,en- F4,.5,,ly D4,1,2,_', 'C4,3,1,peace.', 'r,3',
    ],
  },
  {
    id: 'joy', title: 'Joy to the World', by: 'Lowell Mason, 1839', shelf: 'christmas', stage: 4, beats: 2, tempo: 72,
    reach: 'Eight keys, C to C: a whole scale down', chords: 'C | C | C G7 | C | F | G7 | C | C | C | C | C | C | C | C | G7 | G7 | C | C | C G7 | C',
    bars: [
      'C5,1,5,Joy B4,.75,,to A4,.25,,the', 'G4,1.5,2,world, F4,.5,1,the', 'E4,1,3,Lord D4,1,,is', 'C4,1.5,1,come; G4,.5,2,let', 'A4,1.5,,earth A4,.5,,re-', 'B4,1.5,,ceive B4,.5,,her', 'C5,2,5,King.', 'r,1.5 C5,.5,5,Let',
      'C5,.5,,ev- B4,.5,,_ A4,.5,,ery G4,.5,2,_', 'G4,.75,3,heart F4,.25,,_ E4,.5,1,_ C5,.5,5,pre-', 'C5,.5,,pare B4,.5,,_ A4,.5,,Him G4,.5,2,_', 'G4,.75,5,room, F4,.25,,_ E4,.5,,_ E4,.5,,and',
      'E4,.5,,heaven E4,.5,,and E4,.5,,na- E4,.25,,ture F4,.25,,_', 'G4,1.5,5,sing, F4,.25,,and E4,.25,,_', 'D4,.5,2,heaven D4,.5,,and D4,.5,,na- D4,.25,,ture E4,.25,,_', 'F4,1.5,4,sing, E4,.25,,and D4,.25,,_',
      'E4,.5,1,heav- C5,1,5,en A4,.5,3,and', 'G4,.75,5,heav- F4,.25,,_ E4,.5,,en F4,.5,,and', 'E4,1,3,na- D4,1,,ture', 'C4,2,1,sing.',
    ],
  },
];

export const midiOf = (name) => 12 * (Number(name.slice(-1)) + 1) + STEP[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0);

function parseBar(text) {
  let at = 0;
  return text.split(' ').map((token) => {
    const [pitch, beats, finger, word] = token.split(',');
    const comma = token.endsWith(',') && word ? ',' : '';
    const note = { at, beats: Number(beats) };
    at += note.beats;
    if (pitch === 'r') return { ...note, rest: true };
    const left = pitch.startsWith('<');
    return { ...note, midi: midiOf(left ? pitch.slice(1) : pitch), finger: finger ? Number(finger) : null, word: (word ?? '') + comma, left };
  });
}

for (const song of SONGS) Object.assign(song, { key: 'C', unit: 4, fingered: true });

const FLAT_KEYS = new Set(['F', 'Bb', 'Dm', 'Gm']);
/** The place of a note on the staff, so that neighbouring notes are one apart. */
const onStaff = (midi, flats) => Math.floor(midi / 12) * 7 + (flats ? [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6] : [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6])[midi % 12];

/** A number is printed where the hand moves. In between it keeps its place, so every other note has a finger too: n.on. */
function fillFingers(song) {
  let place = null;
  for (const n of [...song.lead, ...song.tune.flat()]) {
    if (n.rest || n.left) continue;
    const at = onStaff(n.midi, FLAT_KEYS.has(song.key));
    if (n.finger) place = at - n.finger;
    n.on = place !== null && at - place >= 1 && at - place <= 5 ? at - place : null;
  }
}
/** One low note per chord: the hand lies on C to G. For A it moves up one key. */
const BASS_FINGER = { 48: 5, 50: 4, 52: 3, 53: 2, 55: 1, 57: 1 };

export const songs = [...SONGS, ...LIBRARY];
for (const song of songs) {
  song.harmony = song.chords.split('|').map((bar) => bar.trim().split(/\s+/));
  song.tune = song.chart ? song.harmony.map(() => []) : song.bars.map(parseBar);
  song.lead = song.pickup ? parseBar(song.pickup) : [];
  song.leadBeats = song.lead.reduce((sum, n) => sum + n.beats, 0);
  fillFingers(song);
  // The shapes are chosen from the first bar on, so that each one lies close to the one before.
  let left = [48, 52, 55];
  let right = [60, 64, 67];
  song.shapes = song.harmony.map((bar) => bar.map((name) => {
    left = closeShape(name, left, 46, 59);
    right = closeShape(name, right, 57, 73);
    const { root } = chordTones(name);
    const bass = [46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57].find((m) => m % 12 === root);
    const deep = 36 + ((root - 0 + 12) % 12);
    return { name, left, right, two: twoOf(left, name), bass, deep, bassFinger: BASS_FINGER[bass] ?? null };
  }));
  if (!song.reach) {
    const [low, high] = song.range ?? [60, 67];
    const keys = Array.from({ length: high - low + 1 }, (_, i) => low + i).filter((m) => ![1, 3, 6, 8, 10].includes(m % 12)).length;
    song.reach = song.chart ? `${new Set(song.harmony.flat()).size} chords` : `${keys} keys`;
  }
}

/** What the songs are called in Swedish. */
export const SWEDISH = { jingle: 'Bjällerklang', silent: 'Stilla natt', twinkle: 'Blinka lilla stjärna', fj: 'Broder Jakob', ode: 'Ode till glädjen', oc: 'Dagen är kommen', ag: 'Oändlig nåd' };

export const songById = (id) => songs.find((s) => s.id === id) ?? songs[0];

/** Songs that belong here but whose notes still have to be checked against a score. */
export const COMING = [
  ['Nu tändas tusen juleljus', 'Emmy Köhler, 1898', 'swedish'], ['Nu är det jul igen', 'Traditional', 'swedish'], ['Hej tomtegubbar', 'Traditional', 'swedish'],
  ['Staffan var en stalledräng', 'Traditional', 'swedish'], ['Räven raskar över isen', 'Traditional', 'swedish'], ['Sankta Lucia', 'Traditional Neapolitan', 'swedish'],
  ['Vem kan segla förutan vind', 'Traditional', 'swedish'], ['When the Saints Go Marching In', 'Traditional', 'folk'],
].map(([title, by, shelf]) => ({ id: `coming-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`, title, by, shelf, coming: true }));

// In 3/4 the second chord of a bar comes on the third beat, and in these bars on the second.
const ON_TWO = { sf: [7], ot: [4, 5, 12], ww: [7] };
/** The beat on which each chord of a bar starts, always on a beat and never between two. */
export function chordStarts(song, bar) {
  const names = song.harmony[bar];
  if (song.beats === 3 && names.length === 2) return [0, ON_TWO[song.id]?.includes(bar + 1) ? 1 : 2];
  return names.map((_, i) => (i * song.beats) / names.length);
}

/** What the left hand plays in one bar on a level: [{ at, beats, notes, fingers }]. */
export function leftHand(song, level, bar) {
  const own = song.tune[bar].filter((n) => n.left);
  if (own.length) return own.map((n) => ({ at: n.at, beats: n.beats, notes: [n.midi], fingers: [n.finger] }));
  // On level 1 the left hand rests, and nothing sounds under a silent bar at the end.
  if (level < 2 || song.tune[bar].every((n) => n.rest)) return [];
  // A broken chord comes to rest: the last bar is a held chord.
  if (level === 5 && song.tune.slice(bar + 1).every((b) => b.every((n) => n.rest))) level = 4;
  const shapes = song.shapes[bar];
  const starts = chordStarts(song, bar);
  // The last bar is shorter in a song with a pickup.
  const full = barBeats(song, bar);
  const parts = shapes.flatMap(({ left, two, bass, bassFinger }, i) => {
    const at = starts[i];
    const span = (starts[i + 1] ?? song.beats) - at;
    const f = leftFingers(left);
    if (level === 2) return [{ at, beats: span, notes: [bass], fingers: [bassFinger] }];
    if (level === 3) return [{ at, beats: span, notes: two.map((k) => left[k]), fingers: two.map((k) => f[k]) }];
    if (level === 4) return [{ at, beats: span, notes: left, fingers: f }];
    const order = { 6: [0, 1, 2, 1, 2, 1], 4: [0, 2, 1, 2], 3: [0, 1, 2], 2: [0, 2], 1: [0] }[span] ?? [0];
    return order.map((k, j) => ({ at: at + j, beats: 1, notes: [left[k]], fingers: [f[k]] }));
  });
  return parts.filter((p) => p.at < full).map((p) => ({ ...p, beats: Math.min(p.beats, full - p.at) }));
}
const barBeats = (song, bar) => song.tune[bar].reduce((sum, n) => sum + n.beats, 0) || song.beats;

/** What both hands play in one bar of a chord chart: [{ at, beats, midi, hand }]. */
function chartBar(song, level, bar) {
  const shapes = song.shapes[bar];
  const span = song.beats / shapes.length;
  return shapes.flatMap(({ deep, right }, i) => {
    const at = i * span;
    const out = [];
    if (level !== 2) out.push({ at, beats: span, midi: deep, hand: 'l' });
    if (level === 2 || level === 3) right.forEach((midi) => out.push({ at, beats: span, midi, hand: 'r' }));
    const pulse = song.beats === 6 ? 3 : 1;
    if (level === 4) for (let t = 0; t < span; t += pulse) right.forEach((midi) => out.push({ at: at + t, beats: pulse * 0.8, midi, hand: 'r' }));
    if (level === 5) for (let t = 0; t < span; t++) out.push({ at: at + t, beats: 1, midi: right[[0, 1, 2, 1][t % 4]], hand: 'r' });
    return out;
  });
}

/**
 * Every sounding note of bars first..last: [{ at, beats, midi, hand, finger, on, bar }], with "at" in beats from the
 * start. finger: the printed number, or null. on: the finger that plays the note, also where none is printed.
 */
export function events(song, level, first = 0, last = song.tune.length - 1, withLead = first === 0) {
  const out = [];
  let from = 0;
  if (withLead && song.lead.length) {
    for (const n of song.lead) if (!n.rest) out.push({ at: n.at, beats: n.beats, midi: n.midi, hand: 'r', finger: n.finger, on: n.on, bar: -1 });
    from = song.leadBeats;
  }
  for (let b = first; b <= last; b++) {
    if (song.chart) {
      for (const n of chartBar(song, level, b)) out.push({ ...n, at: from + n.at, finger: null, bar: b });
      from += song.beats;
      continue;
    }
    for (const n of song.tune[b]) if (!n.rest && !n.left) out.push({ at: from + n.at, beats: n.beats, midi: n.midi, hand: 'r', finger: n.finger, on: n.on, bar: b });
    for (const n of leftHand(song, level, b)) n.notes.forEach((midi, i) => out.push({ at: from + n.at, beats: n.beats, midi, hand: 'l', finger: n.fingers[i], on: n.fingers[i], bar: b }));
    from += song.beats;
  }
  return out.sort((a, b) => a.at - b.at || a.midi - b.midi);
}

export const lengthOf = (song, first = 0, last = song.tune.length - 1) => (last - first + 1) * song.beats + (first === 0 ? song.leadBeats : 0);

// ---- Written notes ----

// The sharps and flats that each key signature already gives.
const SIGNS = { C: {}, Ddor: {}, Ador: { F: 1 }, G: { F: 1 }, D: { F: 1, C: 1 }, F: { B: -1 }, Bb: { B: -1, E: -1 }, Am: {}, Em: { F: 1 }, Bm: { F: 1, C: 1 }, Dm: { B: -1 }, Gm: { B: -1, E: -1 } };
const NATURAL = ['C', null, 'D', null, 'E', 'F', null, 'G', null, 'A', null, 'B'];

/** One pitch in ABC. inBar remembers the signs already printed in this bar. */
function abcPitch(midi, key, inBar) {
  const signs = SIGNS[key];
  const pc = midi % 12;
  let letter = NATURAL[pc];
  let sign = 0;
  if (!letter) {
    // Notes that lead upwards are raised notes, also in keys with flats: the C sharp in A7, the F sharp in D7.
    const raised = { F: [1, 6, 8], Dm: [1, 6, 8], Bb: [1, 6], Gm: [1, 6] }[key]?.includes(pc);
    if (FLAT_KEYS.has(key) ? !raised : pc === 10) { letter = NATURAL[(pc + 1) % 12]; sign = -1; } else { letter = NATURAL[(pc + 11) % 12]; sign = 1; }
  }
  const octave = Math.floor((midi - sign) / 12) - 1;
  const place = letter + octave;
  const now = inBar.get(place) ?? signs[letter] ?? 0;
  let out = '';
  if (now !== sign) { out = sign === 1 ? '^' : sign === -1 ? '_' : '='; inBar.set(place, sign); }
  if (octave >= 5) return out + letter.toLowerCase() + "'".repeat(octave - 5);
  return out + letter + ','.repeat(4 - octave);
}
const abcLength = (beats, unit) => {
  const eighths = unit === 8 ? beats : beats * 2;
  if (eighths === 1) return '';
  if (Number.isInteger(eighths)) return String(eighths);
  return Number.isInteger(eighths * 2) ? `${eighths * 2}/2` : `${eighths * 4}/4`;
};
const abcWord = (word) => (!word ? '*' : word === '_' ? '_' : word.endsWith('-') ? word : `${word} `);

/**
 * ABC for a bar of the tune. Short notes are joined when they share a beat (half a bar in 6/8).
 * begins: the beat where the player starts in this bar. That note always gets its number.
 */
function abcTune(notes, { key, unit, fingers, chord, begins = null }) {
  const entry = begins === null ? null : notes.find((n) => !n.rest && !n.left && n.at >= begins);
  const inBar = new Map();
  const beat = unit === 8 ? 3 : 1;
  const short = unit === 8 ? 2 : 1;
  let out = '';
  notes.forEach((n, i) => {
    const prev = notes[i - 1];
    const joined = prev && n.beats < short && prev.beats < short && Math.floor(n.at / beat) === Math.floor(prev.at / beat) && !n.rest && !prev.rest;
    if (i && !joined) out += ' ';
    if (chord?.has(n.at)) out += `"${chord.get(n.at)}"`;
    if (n.rest || n.left) { out += `z${abcLength(n.beats, unit)}`; return; }
    const finger = n.finger ?? (n === entry ? n.on : null);
    if (finger && fingers !== 'none') out += `!${finger}!`;
    out += abcPitch(n.midi, key, inBar) + abcLength(n.beats, unit);
  });
  return out;
}

function abcLeft(song, level, bar, fingers, shown) {
  const parts = leftHand(song, level, bar);
  const full = barBeats(song, bar);
  if (!parts.length) return `z${abcLength(full, song.unit)}`;
  const inBar = new Map();
  let out = '';
  let at = 0;
  for (const p of parts) {
    if (p.at > at) out += `z${abcLength(p.at - at, song.unit)} `;
    const shape = p.notes.join();
    // The fingers are printed the first time a shape appears on the page, stacked like the notes:
    // the thumb plays the top note, so 1 stands on top.
    if (fingers !== 'none' && !shown.has(shape) && p.fingers.every(Boolean)) { shown.add(shape); out += p.fingers.map((f) => `!${f}!`).join(''); }
    const pitches = p.notes.map((m) => abcPitch(m, song.key, inBar)).join('');
    // In 6/8 the short notes are joined in threes.
    const join = song.unit === 8 && p.beats === 1 && p.at % 3 !== 2;
    out += `${p.notes.length > 1 ? `[${pitches}]` : pitches}${abcLength(p.beats, song.unit)}${join ? '' : ' '}`;
    at = p.at + p.beats;
  }
  if (at < full) out += `z${abcLength(full - at, song.unit)}`;
  return out.trim();
}

/**
 * The song as ABC. perLine: bars per line. fingers: 'some' or 'none'. words, chords, pickup: show them or not.
 * begins: the beat in the first bar where the player starts, when only a few bars are drawn.
 */
export function toAbc(song, level, { first = 0, last = song.tune.length - 1, perLine = 4, fingers = 'some', words = true, chords = true, pickup = true, begins = 0 } = {}) {
  const grand = level > 1 || song.tune.slice(first, last + 1).some((bar) => bar.some((n) => n.left));
  const head = `X:1\nM:${song.beats}/${song.unit}\nL:1/8\n${grand ? '%%score {R | L}\n' : ''}K:${song.key}\nV:R clef=treble\n${grand ? 'V:L clef=bass\n' : ''}`;
  const lines = [];
  const shown = new Set();
  const withLead = pickup && first === 0 && song.lead.length > 0;
  for (let from = first; from <= last; from += perLine) {
    const to = Math.min(last, from + perLine - 1);
    let right = '';
    let left = '';
    let text = '';
    if (from === first && withLead) {
      right += `${abcTune(song.lead, { key: song.key, unit: song.unit, fingers })} | `;
      left += `z${abcLength(song.leadBeats, song.unit)} | `;
      text += song.lead.map((n) => abcWord(n.word)).join('');
    }
    for (let b = from; b <= to; b++) {
      const names = song.harmony[b];
      const over = chords && !song.tune[b].every((n) => n.rest) ? new Map(names.map((c, i) => [chordStarts(song, b)[i], c])) : null;
      right += abcTune(song.tune[b], { key: song.key, unit: song.unit, fingers, chord: over, begins: b === first && !withLead ? begins : null });
      left += abcLeft(song, level, b, fingers, shown);
      right += b === last ? ' |]' : ' | ';
      left += b === last ? ' |]' : ' | ';
      text += song.tune[b].filter((n) => !n.rest && !n.left).map((n) => abcWord(n.word)).join('');
    }
    lines.push(`[V:R] ${right.trim()}\n${words ? `w: ${text.trim()}\n` : ''}${grand ? `[V:L] ${left.trim()}\n` : ''}`);
  }
  // Single lines get some air, so that the numbers of one line do not touch the words of the line above.
  return head + lines.join(grand ? '' : '%%vskip 8\n');
}

// ---- Reading lines: the rhythm of a song the player knows, with new notes that move by step ----

export function readingLine(song, seed, { skips = false } = {}) {
  let s = seed * 7919 + 17;
  const rnd = (n) => { s = (s * 48271) % 2147483647; return s % n; };
  const scale = [60, 62, 64, 65, 67];
  const starts = [{ i: 4, finger: 5 }, { i: 0, finger: 1 }, { i: 4, finger: 4 }, { i: 0, finger: 2 }, { i: 2, finger: 2 }];
  const start = starts[seed % starts.length];
  // Only the keys that lie under the five fingers, and always home to C or G at the end.
  const low = Math.max(0, start.i - start.finger + 1);
  const high = Math.min(4, start.i + 5 - start.finger);
  const home = low === 0 ? 0 : 4;
  let at = start.i;
  let same = 0;
  const flat = song.tune.slice(0, 4).map((bar) => bar.filter((n) => !n.rest));
  const total = flat.flat().length;
  let k = 0;
  const tune = flat.map((bar) => bar.map((n) => {
    if (k > 0) {
      const moves = skips ? [-2, -1, 1, 2] : [-1, 1];
      let move = same < 1 && rnd(3) === 0 ? 0 : moves[rnd(moves.length)];
      if (at + move < low || at + move > high) move = -move;
      if (Math.abs(at + move - home) > total - 1 - k) move = Math.sign(home - at);
      same = move === 0 ? same + 1 : 0;
      at = Math.max(low, Math.min(high, at + move));
    }
    k++;
    return { at: n.at, beats: n.beats, midi: scale[at], finger: k === 1 ? start.finger : null, word: '' };
  }));
  return { id: `read-${seed}`, title: 'A new line', key: 'C', unit: 4, beats: song.beats, tempo: 72, lead: [], leadBeats: 0, tune, harmony: tune.map(() => ['C']), shapes: [], start };
}
