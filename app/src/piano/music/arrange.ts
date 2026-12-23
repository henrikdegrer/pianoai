// Puts a song on one of its five levels: what the right hand and the left hand have to do in every bar.
//
// In a tune the right hand is the same on every level. The left hand rests (1), plays one low note (2), two notes of
// the chord (3), the whole chord (4), or the chord broken up (5). It never leaves its place: with two notes the little
// finger does not have to move at all, because C is C and G, G7 is F and G, and F is F and A.
// In a chord chart the left hand has the bass and the right hand the chord.
import type { Arrangement, Bar, Hand, Level, Note, PianoSong, Step } from '../types';
import { closeShape, leftFingers, readChord, rightFingers, twoOf } from './chords';
import { hasFlats, staffPlace } from './keys';

export interface LevelInfo {
  level: Level;
  name: string;
  what: string;
}

const TUNE_LEVELS: LevelInfo[] = [
  { level: 1, name: 'Tune', what: 'The left hand rests' },
  { level: 2, name: 'One note', what: 'One low note per chord' },
  { level: 3, name: 'Two notes', what: 'Two notes of the chord' },
  { level: 4, name: 'Chord', what: 'Three notes, held softly' },
  { level: 5, name: 'Broken chord', what: 'The same notes, one by one' },
];

const CHART_LEVELS: LevelInfo[] = [
  { level: 1, name: 'Bass', what: 'One low note per chord, left hand' },
  { level: 2, name: 'Chord', what: 'Three notes held, right hand' },
  { level: 3, name: 'Both', what: 'Bass and chord together' },
  { level: 4, name: 'On the beat', what: 'The chord again on every beat' },
  { level: 5, name: 'Broken chord', what: 'The chord, one note at a time' },
];

/** A song that has only chords: no tune and no written notes. */
export const isChart = (song: PianoSong) => song.tune.length === 0;
export const levelsOf = (song: PianoSong) => (isChart(song) ? CHART_LEVELS : TUNE_LEVELS);

/** A chord of the song with the keys for each hand. */
interface Shape {
  name: string;
  /** The beats where it begins and ends. */
  at: number;
  until: number;
  /** Three close notes for the left hand, and which two of them are enough. */
  left: number[];
  two: [number, number];
  /** One low note, near the other notes of the left hand. */
  bass: number;
  /** Three close notes for the right hand, and one deep note under them. */
  right: number[];
  deep: number;
}

/** The beats where the chords of a bar begin: always on a beat, never between two. */
function chordStarts(song: PianoSong, bar: number, chords: number): number[] {
  if (song.beats === 3 && chords === 2) return [0, song.early?.includes(bar + 1) ? 1 : 2];
  return Array.from({ length: chords }, (_, i) => (i * song.beats) / chords);
}

/** The shapes are chosen from the first bar on, so that each one lies close to the one before. */
function shapesOf(song: PianoSong): Shape[][] {
  let left = [48, 52, 55];
  let right = [60, 64, 67];
  return song.chords.map((names, bar) => {
    const chords = names.split(' ').filter(Boolean).map(readChord);
    const starts = chordStarts(song, bar, chords.length);
    return chords.map((chord, i) => {
      left = closeShape(chord, left, 46, 59);
      right = closeShape(chord, right, 57, 73);
      return {
        name: chord.name,
        at: starts[i],
        until: starts[i + 1] ?? song.beats,
        left,
        two: twoOf(left, chord),
        bass: chord.root + (chord.root >= 10 ? 36 : 48),
        right,
        deep: 36 + chord.root,
      };
    });
  });
}

/** With one low note per chord the hand lies on C to G. For A it moves up one key. */
const BASS_FINGER: Record<number, number> = { 48: 5, 50: 4, 52: 3, 53: 2, 55: 1, 57: 1 };
/** The order in which a hand plays a broken chord, by the number of beats it has. */
const BROKEN_LEFT: Record<number, number[]> = { 6: [0, 1, 2, 1, 2, 1], 4: [0, 2, 1, 2], 3: [0, 1, 2], 2: [0, 2] };
const BROKEN_RIGHT: Record<number, number[]> = { 6: [0, 1, 2, 1, 2, 1], 4: [0, 1, 2, 1], 3: [0, 1, 2], 2: [0, 1] };

type Played = Pick<Step, 'at' | 'beats' | 'keys' | 'fingers'>;

function leftOf(shape: Shape, level: Level): Played[] {
  const { at, until, left, two, bass } = shape;
  const beats = until - at;
  const fingers = leftFingers(left);
  switch (level) {
    case 1:
      return [];
    case 2:
      return [{ at, beats, keys: [bass], fingers: [BASS_FINGER[bass] ?? null] }];
    case 3:
      return [{ at, beats, keys: two.map((i) => left[i]), fingers: two.map((i) => fingers[i]) }];
    case 4:
      return [{ at, beats, keys: left, fingers }];
    case 5:
      return (BROKEN_LEFT[beats] ?? [0]).map((i, k) => ({ at: at + k, beats: 1, keys: [left[i]], fingers: [fingers[i]] }));
  }
}

const isRest = (note: Note) => note.keys.length === 0;
const beatsOf = (notes: Note[]) => notes.reduce((sum, note) => sum + note.beats, 0);

/** Fills the time that a hand does not play with rests, so that a bar always adds up. */
function withRests(played: Played[], beats: number, hand: Hand, bar: number): Step[] {
  const steps: Step[] = [];
  let now = 0;
  const rest = (until: number) => {
    if (until > now) steps.push({ hand, bar, at: now, beats: until - now, keys: [], fingers: [], printed: false });
  };
  for (const step of played) {
    rest(step.at);
    steps.push({ hand, bar, printed: false, ...step });
    now = step.at + step.beats;
  }
  rest(beats);
  return steps;
}

/**
 * The tune of one bar as steps of the right hand, and the notes of it that the left hand takes.
 * A finger number is printed where the hand moves. In between the hand keeps its place, so every other note has a
 * finger too. hold: where the hand lies now, as the place on the staff under a finger number 0.
 */
function tuneOf(notes: Note[], bar: number, flats: boolean, hold: { place: number | null }) {
  const right: Step[] = [];
  const taken: Played[] = [];
  let at = 0;
  for (const note of notes) {
    const { beats, keys } = note;
    if (note.left) taken.push({ at, beats, keys, fingers: note.fingers ?? keys.map(() => null) });
    if (note.left || isRest(note)) right.push({ hand: 'r', bar, at, beats, keys: [], fingers: [], printed: false });
    else {
      if (note.fingers) hold.place = staffPlace(keys[0], flats) - note.fingers[0];
      const fingers = note.fingers ?? keys.map((key) => {
        const finger = hold.place === null ? 0 : staffPlace(key, flats) - hold.place;
        return finger >= 1 && finger <= 5 ? finger : null;
      });
      right.push({ hand: 'r', bar, at, beats, keys, fingers, printed: note.fingers !== undefined, word: note.word });
    }
    at += beats;
  }
  return { right, taken };
}

function arrangeTune(song: PianoSong, level: Level): Arrangement {
  const shapes = shapesOf(song);
  const flats = hasFlats(song.key);
  const hold: { place: number | null } = { place: null };
  const lead = beatsOf(song.pickup);
  const pickup: Bar | null = song.pickup.length
    ? { beats: lead, right: tuneOf(song.pickup, -1, flats, hold).right, left: withRests([], lead, 'l', -1), chords: [] }
    : null;
  /** The last bar with a note in it. */
  const end = song.tune.map((notes) => !notes.every(isRest)).lastIndexOf(true);
  const bars = song.tune.map((notes, bar): Bar => {
    const beats = beatsOf(notes);
    const { right, taken } = tuneOf(notes, bar, flats, hold);
    // The left hand has nothing under a silent bar at the end, and in the bars where the composer gave it nothing.
    const silent = notes.every(isRest) || song.quiet?.includes(bar + 1) === true;
    // A broken chord comes to rest: the last bar is a held chord.
    const now = level === 5 && bar >= end ? 4 : level;
    const played = taken.length ? taken : silent ? [] : shapes[bar].flatMap((shape) => leftOf(shape, now));
    // The last bar is shorter in a song with a pickup.
    const inside = played.filter((step) => step.at < beats).map((step) => ({ ...step, beats: Math.min(step.beats, beats - step.at) }));
    return {
      beats,
      right,
      left: withRests(inside, beats, 'l', bar),
      chords: silent ? [] : shapes[bar].filter((shape) => shape.at < beats).map(({ at, name }) => ({ at, name })),
    };
  });
  return { song, level, pickup, bars };
}

/** The right hand of a chord chart. It holds the chord, repeats it on the beat (4) or plays it one note at a time (5). */
function chordOf(shape: Shape, level: Level, beats: number): Played[] {
  const { at, until, right: keys } = shape;
  const fingers = rightFingers(keys);
  if (level === 5) return (BROKEN_RIGHT[until - at] ?? [0]).map((i, k) => ({ at: at + k, beats: 1, keys: [keys[i]], fingers: [fingers[i]] }));
  // In 6/8 the beat that is felt has three eighths.
  const every = level < 4 ? until - at : beats === 6 ? 3 : 1;
  const played: Played[] = [];
  for (let t = at; t < until; t += every) played.push({ at: t, beats: every, keys, fingers });
  return played;
}

function arrangeChart(song: PianoSong, level: Level): Arrangement {
  const bars = shapesOf(song).map((shapes, bar): Bar => ({
    beats: song.beats,
    left: withRests(level === 2 ? [] : shapes.map(({ at, until, deep }) => ({ at, beats: until - at, keys: [deep], fingers: [null] })), song.beats, 'l', bar),
    right: withRests(level === 1 ? [] : shapes.flatMap((shape) => chordOf(shape, level, song.beats)), song.beats, 'r', bar),
    chords: shapes.map(({ at, name }) => ({ at, name })),
  }));
  return { song, level, pickup: null, bars };
}

export const arrange = (song: PianoSong, level: Level): Arrangement => (isChart(song) ? arrangeChart(song, level) : arrangeTune(song, level));

/** The left hand has something to do, so there are two staves. */
export const hasLeftHand = (arrangement: Arrangement) => arrangement.bars.some((bar) => bar.left.some((step) => step.keys.length > 0));
