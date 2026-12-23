// Reading a piano sheet: what Claude is asked, the form it answers in, and the step that turns the answer into a song.
import { z } from 'zod';
import { chordLike } from './music/chords';
import { fingersFor, printed, type Met } from './music/fingering';
import { hasFlats, signature } from './music/keys';
import { limitTempo } from './music/timing';
import type { Note, PianoSong } from './types';

// The page's content policy forbids eval, so the schema library must not try it (it would only speed up parsing).
z.config({ jitless: true });

const SheetNote = z.object({
  keys: z.string().describe('The keys that sound together, from low to high, with a space between them: "E4", or "C3 E3 G3". Each is a letter, # or b if it is raised or lowered, and the octave. C4 is middle C. An empty string is a rest.'),
  held: z.string().describe('Those of these keys that are not struck here but held on from the entry before, because of a tie or because only another voice moves: "C4". An empty string if all of them are struck.'),
  beats: z.number().describe('Length in beats of the time signature: in 4/4 a quarter note is 1 and an eighth is 0.5; in 6/8 an eighth is 1.'),
  fingers: z.string().describe('The printed finger numbers for these keys in the same order, like "1" or "5 3 1". An empty string if none is printed.'),
  text: z.string().describe('The syllable sung on this note, or an empty string. It ends with a hyphen when the word goes on: "Jin-", then "gle".'),
});

const SheetBar = z.object({
  chords: z.string().describe('The chord of this bar, like "G" or "Am". Two chords in one bar are separated by a space. An empty string if there is none.'),
  right: z.array(SheetNote).describe('What the right hand plays in this bar, in order. Empty when the sheet has no notes for it.'),
  left: z.array(SheetNote).describe('What the left hand plays in this bar, in order. Empty when the sheet has no notes for it.'),
  why: z.string().describe('A few words on what was unclear in this bar, or an empty string.'),
  // Kept last: a bar that ended in free text could make Claude stop after the first one.
  unsure: z.boolean().describe('True if this bar could not be read with confidence.'),
});

export const PianoSheet = z.object({
  found: z.boolean().describe('False if there is no sheet music or chord sheet to see, or if a whole page is too unclear to read.'),
  title: z.string(),
  composer: z.string().describe('Composer or performer as printed, or an empty string.'),
  key: z.string().describe('Like "G major" or "A minor"; an empty string if it cannot be told.'),
  beats_per_bar: z.number().describe('A whole number: the top number of the time signature; 4 for cut time (2/2).'),
  beat_unit: z.enum(['quarter', 'eighth']).describe('The bottom number of the time signature: 4 is quarter, 8 is eighth. Quarter for cut time (2/2).'),
  tempo: z.number().describe('A whole number: beats per minute in the beat unit. A calm practice tempo if none is printed.'),
  pickup_right: z.array(SheetNote).describe('What the right hand plays before the first full bar; empty if there is nothing.'),
  pickup_left: z.array(SheetNote).describe('The same for the left hand.'),
  bars: z.array(SheetBar).describe('Every bar in playing order.'),
  remarks: z.string().describe('One to three sentences for the player about what to check, or an empty string.'),
});

export type PianoSheetData = z.infer<typeof PianoSheet>;

/** What Claude is asked. It goes with the pages, in front of them. */
export const PIANO_INSTRUCTIONS = `You turn sheet music into data for a piano practice app. The player has this sheet and wants it in their own app, so they can see the notes, hear each hand and practise the hard bars. Read the sheet carefully and report what is printed. When something is unclear, say so instead of guessing. Do not make the music easier and do not leave bars out: the app makes easier versions itself.

The sheet usually has two staves joined by a brace, the right hand above and the left hand below. It can also be a tune on one staff, with or without chord names, a song with a staff for the voice above the two of the piano, or only words with chord names.

It comes as a PDF or as pictures, often photos taken with a tablet. A photo can be tilted, turned, curved near the spine or partly in shadow. It can show two facing pages; read the left one first. Leave out the table, the edge of another page and anything else that is not part of the song. Several pages are one song in the order given: the key, the time signature and the chord carry on from one page to the next, and a bar that shows on two photos counts once. If a page seems to be missing or out of order, say so in remarks. If the sheet holds more than one song, read the one the player names, or else the first one that begins on it, and say so in remarks.

How to fill in the answer:
- title and composer: as printed. Use an empty string when one is missing.
- key: like "G major" or "A minor". An empty string if you cannot tell.
- beats_per_bar and beat_unit: from the time signature. 4/4 is 4 and quarter, 3/4 is 3 and quarter, 6/8 is 6 and eighth. Where the half note is the beat, count quarter notes instead: cut time (2/2) is 4 and quarter. Every note length ("beats") is counted in this unit: in 4/4 a quarter note is 1, a dotted quarter 1.5 and an eighth 0.5; in 6/8 an eighth note is 1 and a dotted quarter is 3. An eighth of a triplet in 4/4 is 0.3333. If the time signature changes, use the one most bars have and say in remarks which bars differ.
- tempo: beats per minute in that unit. A printed tempo may have to be converted: a half note at 80 in cut time is 160, a dotted quarter at 60 in 6/8 is 180. If none is printed, a calm practice tempo: about 80 in 4/4, about 130 in 6/8.
- bars: every bar in the order it is played. Write out repeats, first and second endings, D.C., D.S. and coda, also from one page to another, with the words of that time through. Give a repeated part twice, however many verses are printed under it. Verses under the same notes without a repeat sign are given once, with the words of the first verse. When a repeat goes back to a pickup, the pickup notes fill up the bar before it. If this makes more than about 120 bars, give each part once instead and say in remarks what is repeated. For each bar:
  - right and left: what each hand plays, one entry after another. The lengths in each hand add up to beats_per_bar. Rests are entries too, with an empty keys string: a hand that rests for the whole bar has one entry as long as the bar. Only the last bar, and a bar you could not see all of, may be shorter.
  - keys: the keys that sound, with the key signature and the accidentals of the bar applied. In G major a note on the F line is F#. An accidental counts to the end of its bar. C4 is middle C: on the first line below the treble staff, and on the first line above the bass staff. The bottom line of the treble staff is E4, the bottom line of the bass staff is G2. Mind clefs that change, also in the middle of a line, and lines marked 8va or 8vb: give the octave that sounds.
  - Notes on one stem, or struck at the same moment in one hand, are one entry, from low to high.
  - Each hand is one line of entries. When a staff has two voices, begin a new entry wherever either voice begins a note, and name in held what sounds on. If that would become a tangle, keep the tune and the bass, leave the filling notes out and say so in why.
  - held: also for ties, inside a bar and over a bar line. A tie joins two notes of the same key. A curve over different notes is a slur, which only says how to play them.
  - Leave out grace notes, trills and other ornaments; give the main note.
  - fingers: only what is printed. Do not take fingers for other numbers, such as those of the bars, of a triplet or of an ending.
  - text: the syllable under the note, of the first verse unless the player asks for another. When a syllable is sung on several notes, it stands at the first of them, and the others have an empty string.
  - chords: the chord name over the bar, in the usual short form: G, Am, D7, Cadd9, F#m, Bb. Two chords in one bar are separated by a space; more than two are seldom needed. If no chord is printed over a bar, repeat the one before it. If the sheet has no chord names at all, name the chord that each bar is built on, as simply as you can (C, Am, G7), because the app makes easier left hands from it; that is no reason to mark the bar as unsure. Write the names the English way: many books from Scandinavia and central Europe print H for B and B for Bb (the key signature shows which is meant), Fis for F#, Es for Eb, or a small letter for a minor chord.
  - why and unsure: for a bar you could not read with confidence, for example because it is blurred, in shadow or cut off, set unsure to true and say why in a few words, with the place: "cut off at the right edge, page 2, line 3". Otherwise use an empty string and false. Never make up what is cut off or hidden: give the notes you can see and let that bar be shorter.
- pickup_right and pickup_left: the notes before the first full bar, in the same form. Empty if there are none.
- If there is only one staff, it is for the right hand, and left stays empty in every bar.
- If there is a staff for the voice above those of the piano, read the staves of the piano, and put the words under the right hand where it plays the tune. If the piano only accompanies, give the tune of the voice to the right hand, leave out what the right hand of the piano plays, and say so in remarks.
- If the sheet has only words and chord names, leave right and left empty in every bar. Most of these have no bar lines: give each chord name one bar, unless you know that the song holds it longer or changes faster. Without a time signature, use the usual one of the song, otherwise 4 and quarter. Say in remarks what you worked out.
- remarks: one to three plain sentences for the player about anything to check against the sheet, or an empty string. If there are several pages, say which page you mean.
- found: false if there is no sheet music or chord sheet to see, or if a whole page is too unclear to read, even when the other pages are fine. Then say in remarks which page it is and what is wrong, and leave the other fields empty.`;

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SIGN: Record<string, number> = { '': 0, '#': 1, '♯': 1, b: -1, '♭': -1, '##': 2, x: 2, bb: -2 };

/** The number of a key like "F#4", or null when it is not one that a piano has. */
export function keyOf(name: string): number | null {
  const found = name.match(/^([A-G])(##|bb|[#♯b♭x]?)(-?\d)$/);
  if (!found) return null;
  const key = 12 * (Number(found[3]) + 1) + LETTER[found[1]] + SIGN[found[2]];
  return key >= 21 && key <= 108 ? key : null;
}

/** Keys that are seldom written, and how they are written instead. */
const SAME: Record<string, string> = { 'D#': 'Eb', 'G#': 'Ab', 'A#': 'Bb', Dbm: 'C#m', Gbm: 'F#m' };
/** "G major" as the app writes it: "G", and "Am" for "A minor". C when it cannot be told. */
export function musicKey(text: string): string {
  const found = text.match(/^\s*([A-Ga-g])\s*([#♯b♭]|sharp|flat|-sharp|-flat)?\s*-?\s*(major|minor|maj|min|m)?\b/i);
  if (!found) return 'C';
  const sign = /^(#|♯|-?sharp)$/i.test(found[2] ?? '') ? '#' : /^(b|♭|-?flat)$/i.test(found[2] ?? '') ? 'b' : '';
  const name = found[1].toUpperCase() + sign + (/^(minor|min|m)$/.test(found[3] ?? '') ? 'm' : '');
  const known = SAME[name] ?? name;
  return signature(known) === null ? 'C' : known;
}

const LONGEST = 16;
/** Lengths of a triplet arrive rounded, so the nearest third of a beat is meant, or else the nearest eighth of one. */
function lengthOf(beats: number): number {
  if (!(beats > 0) || beats > LONGEST) return 1;
  const eighth = Math.max(0.125, Math.round(beats * 8) / 8);
  const third = Math.round(beats * 6) / 6;
  return third > 0 && Math.abs(beats - third) < Math.abs(beats - eighth) - 1e-9 ? third : eighth;
}

const total = (notes: Note[]) => notes.reduce((sum, note) => sum + note.beats, 0);
const near = 0.01;

/** One hand of a bar as the app keeps it. What cannot be a key is told, and left out. */
function toNotes(entries: PianoSheetData['pickup_right'], strange: Set<string>, last: Note | undefined): Note[] {
  const notes: Note[] = [];
  const numbers = (names: string) => clean(names).split(/[\s,+]+/).filter(Boolean).flatMap((name) => {
    const key = keyOf(name);
    if (key === null) strange.add(name);
    return key ?? [];
  });
  for (const entry of entries) {
    const keys = [...new Set(numbers(entry.keys))].sort((a, b) => a - b);
    const before = notes.at(-1) ?? last;
    const held = numbers(entry.held).filter((key) => keys.includes(key) && before?.keys.includes(key));
    const fingers = (entry.fingers.match(/[1-5]/g) ?? []).map(Number);
    const word = clean(entry.text);
    notes.push({
      keys,
      beats: lengthOf(entry.beats),
      ...(keys.length && word && { word }),
      ...(keys.length && fingers.length === keys.length && { fingers }),
      ...(held.length && { held }),
    });
  }
  return notes;
}

/** Makes a hand exactly as long as its bar: what is missing becomes a rest, and what is too much is cut off. */
function fill(notes: Note[], beats: number): Note[] {
  const out: Note[] = [];
  let at = 0;
  for (const note of notes) {
    if (at > beats - near) break;
    out.push(at + note.beats > beats + near ? { ...note, beats: beats - at } : note);
    at += note.beats;
  }
  if (beats - at > near) out.push({ keys: [], beats: beats - at });
  return out;
}

/** Bar numbers in a sentence: 3, 7 and 12–14. */
function barList(bars: number[]): string {
  const runs: string[] = [];
  for (let i = 0; i < bars.length; i++) {
    const first = bars[i];
    while (bars[i + 1] === bars[i] + 1) i++;
    runs.push(first === bars[i] ? `${first}` : `${first}–${bars[i]}`);
  }
  return runs.length > 1 ? `${runs.slice(0, -1).join(', ')} and ${runs.at(-1)}` : runs.join('');
}

/** Finger numbers for a hand that has none on the sheet. The left hand is the right one in a mirror. */
function addFingers(bars: Note[][], hand: 'r' | 'l', flats: boolean, unit: 4 | 8) {
  const beat = unit === 8 ? 3 : 1;
  const all = bars.flat();
  const struck = all.filter((note) => note.keys.length && note.held?.length !== note.keys.length);
  // The numbers of a teacher are better than those of a rule. Chords need a hand that knows them.
  if (struck.some((note) => note.fingers) || struck.filter((note) => note.keys.length > 1).length > struck.length * 0.2) return;
  const met: (Met & { note: Note })[] = [];
  let last: Note | null = null;
  let rested = false;
  for (const note of all) {
    if (!note.keys.length) { rested = true; continue; }
    if (note.keys.length > 1 || note.held?.length) continue;
    const ends = last && /[,.!?;:]$/.test(last.word ?? '') && last.beats >= beat;
    // Seen from the left hand, higher is lower. 128 keeps the numbers above 0, and white keys stay white from D to D.
    met.push({ note, key: hand === 'r' ? note.keys[0] : 124 - note.keys[0], quick: note.beats < beat, breath: Boolean(rested || ends || (last && last.beats >= 2 * beat)) });
    last = note;
    rested = false;
  }
  const turned = hand === 'l' ? !flats : flats; // in the mirror a flat is a sharp
  printed(met, fingersFor(met, turned), turned).forEach((finger, i) => {
    if (finger) met[i].note.fingers = [finger];
  });
}

/**
 * Builds a song from what Claude read, and lists what the player should check. Nothing is changed quietly: a bar that did
 * not add up is made to fit, and told.
 */
export function pianoSheetToSong(sheet: PianoSheetData, id: string): { song: PianoSong; problems: string[] } {
  const beats = Number.isInteger(sheet.beats_per_bar) && sheet.beats_per_bar >= 2 && sheet.beats_per_bar <= 12 ? sheet.beats_per_bar : 4;
  const unit = sheet.beat_unit === 'eighth' ? 8 : 4;
  const key = musicKey(sheet.key);
  const problems: string[] = [];
  const unsure: { bar: number; why: string }[] = [];
  const strange = new Set<string>();
  const unknown = new Set<string>();

  let lastChord = '';
  const chords = sheet.bars.map((bar) => {
    const names = clean(bar.chords).split(/[\s|]+/).filter(Boolean).flatMap((name) => {
      const known = chordLike(name);
      if (!known && !/^n\.?c\.?$/i.test(name)) unknown.add(name);
      return known ?? [];
    });
    const mine = names.filter((name, i) => name !== names[i - 1]).slice(0, beats);
    const text = mine.join(' ') || lastChord;
    lastChord = mine.at(-1) ?? lastChord;
    return text;
  });

  const hands = { r: [] as Note[][], l: [] as Note[][] };
  const pickup = { r: toNotes(sheet.pickup_right, strange, undefined), l: toNotes(sheet.pickup_left, strange, undefined) };
  for (const hand of ['r', 'l'] as const) {
    let last = pickup[hand].at(-1);
    for (const bar of sheet.bars) {
      const notes = toNotes(hand === 'r' ? bar.right : bar.left, strange, last);
      hands[hand].push(notes);
      last = notes.at(-1);
    }
  }
  sheet.bars.forEach((bar, i) => { if (bar.unsure) unsure.push({ bar: i + 1, why: clean(bar.why) || 'hard to read' }); });

  const plays = (bars: Note[][]) => bars.some((notes) => notes.some((note) => note.keys.length));
  const both = plays(hands.l) || plays([pickup.l]);
  const tune = plays(hands.r) || plays([pickup.r]) || both;
  const lead = Math.max(total(pickup.r), both ? total(pickup.l) : 0);
  if (!sheet.bars.length) problems.push('No bars were found on the sheet.');

  if (tune) {
    const wrong = new Map<string, number[]>();
    sheet.bars.forEach((_, i) => {
      const [right, left] = [total(hands.r[i]), both ? total(hands.l[i]) : 0];
      const last = i === sheet.bars.length - 1;
      // The last bar may be short: the notes before bar 1 often complete it. A hand without an entry rests.
      const long = last && Math.max(right, left) > 0 ? Math.min(beats, Math.max(right, left)) : beats;
      for (const [length, name] of [[right, 'right'], [left, 'left']] as const) {
        if (length > 0 && Math.abs(length - long) > 0.05 && (name === 'right' || both)) {
          const text = `${Math.round(length * 100) / 100} beats in the ${name} hand`;
          wrong.set(text, [...(wrong.get(text) ?? []), i + 1]);
        }
      }
      hands.r[i] = fill(hands.r[i], long);
      hands.l[i] = fill(hands.l[i], long);
    });
    for (const [text, bars] of wrong) problems.push(`Bar${bars.length > 1 ? 's' : ''} ${barList(bars)}: ${text}, but the time signature gives ${beats}. The app filled up what was missing or cut off what was too much.`);
    pickup.r = lead ? fill([...(total(pickup.r) < lead - near ? [{ keys: [], beats: lead - total(pickup.r) }] : []), ...pickup.r], lead) : [];
    pickup.l = lead && both ? fill([...(total(pickup.l) < lead - near ? [{ keys: [], beats: lead - total(pickup.l) }] : []), ...pickup.l], lead) : [];
    addFingers([pickup.r, ...hands.r], 'r', hasFlats(key), unit);
    if (both) addFingers([pickup.l, ...hands.l], 'l', hasFlats(key), unit);
  }
  if (strange.size) problems.push(`These could not be read as keys of a piano and were left out: ${[...strange].slice(0, 6).join(', ')}.`);
  if (unknown.size) problems.push(`The app does not know ${unknown.size > 1 ? 'these chords' : 'this chord'} and leaves ${unknown.size > 1 ? 'them' : 'it'} out: ${[...unknown].slice(0, 6).join(', ')}.`);

  const tempo = limitTempo(Number.isFinite(sheet.tempo) && sheet.tempo > 0 ? Math.round(sheet.tempo) : unit === 8 ? 130 : 80);
  return {
    song: {
      id,
      title: clean(sheet.title) || 'Untitled song',
      by: clean(sheet.composer),
      shelf: 'mine',
      stage: 5,
      beats,
      unit,
      tempo,
      learn: Math.min(tempo, unit === 8 ? 120 : beats === 2 ? 48 : 72),
      key,
      chords,
      pickup: tune ? pickup.r : [],
      tune: tune ? hands.r : [],
      ...(both && { left: hands.l, pickupLeft: pickup.l }),
      addedAt: Date.now(),
      remarks: clean(sheet.remarks),
      unsure,
    },
    problems,
  };
}

const isNote = (value: unknown): value is Note => {
  const note = value as Note | null;
  const keys = (list: unknown) => Array.isArray(list) && list.every((key) => Number.isInteger(key) && key >= 21 && key <= 108);
  return !!note && typeof note === 'object' && keys(note.keys) && typeof note.beats === 'number' && note.beats > 0 && note.beats <= LONGEST
    && (note.held === undefined || keys(note.held)) && (note.word === undefined || typeof note.word === 'string')
    && (note.fingers === undefined || (Array.isArray(note.fingers) && note.fingers.length === note.keys.length && note.fingers.every((finger) => finger >= 1 && finger <= 5)));
};
const areNotes = (value: unknown): value is Note[] => Array.isArray(value) && value.every(isNote);

/**
 * A song from storage or from a backup file, checked piece by piece. Anything that is not a song gives null, so a damaged
 * file cannot break the screen.
 */
export function toPianoSong(value: unknown): PianoSong | null {
  const song = value as Partial<PianoSong> | null;
  if (!song || typeof song !== 'object' || typeof song.id !== 'string' || !song.id) return null;
  const { chords, tune, pickup = [], left, pickupLeft = [], beats, unit } = song;
  if (!Array.isArray(chords) || !chords.length || !chords.every((bar) => typeof bar === 'string')) return null;
  if (!Array.isArray(tune) || !tune.every(areNotes) || !areNotes(pickup) || (tune.length && tune.length !== chords.length)) return null;
  if (left !== undefined && (!Array.isArray(left) || !left.every(areNotes) || left.length !== tune.length || !areNotes(pickupLeft))) return null;
  if (typeof beats !== 'number' || !Number.isInteger(beats) || beats < 2 || beats > 12 || (unit !== 4 && unit !== 8)) return null;
  const text = (one: unknown, other = '') => (typeof one === 'string' ? one : other);
  const tempo = limitTempo(typeof song.tempo === 'number' && song.tempo > 0 ? Math.round(song.tempo) : 80);
  return {
    id: song.id,
    title: text(song.title).trim() || 'Untitled song',
    by: text(song.by),
    shelf: 'mine',
    stage: 5,
    beats,
    unit,
    tempo,
    learn: limitTempo(typeof song.learn === 'number' && song.learn > 0 ? Math.min(tempo, song.learn) : tempo),
    key: typeof song.key === 'string' && signature(song.key) !== null ? song.key : 'C',
    // A name that this version does not know would stop the player.
    chords: chords.map((bar) => bar.split(' ').flatMap((name) => chordLike(name) ?? []).join(' ')),
    pickup,
    tune,
    ...(left && { left, pickupLeft }),
    addedAt: typeof song.addedAt === 'number' ? song.addedAt : Date.now(),
    remarks: text(song.remarks),
    unsure: Array.isArray(song.unsure) ? song.unsure.flatMap((one) => (one && typeof one.bar === 'number' ? [{ bar: one.bar, why: text(one.why, 'hard to read') }] : [])) : [],
  };
}
