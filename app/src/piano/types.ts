/** A hand. Colour always means a hand: blue is the right one, orange the left one. */
export type Hand = 'r' | 'l';

/**
 * How much there is to play, from 1 to 5. In a tune the right hand always has the tune and the level says what the
 * left hand does. In a chord chart it says what both hands do.
 */
export type Level = 1 | 2 | 3 | 4 | 5;

/** Keys are numbers, as in MIDI: 60 is middle C, and 61 the black key beside it. */
export interface Note {
  /** From low to high. A rest has none. */
  keys: number[];
  beats: number;
  /** The word or syllable under the note. "Jin-" goes on in the next note, and "_" holds the one before. */
  word?: string;
  /** The finger numbers to print, one for each key. They stand where the hand takes a new place. */
  fingers?: number[];
  /** The left hand takes this note of the tune. */
  left?: boolean;
  /** Those of the keys that are held on from the note before, and not struck again: a tie, or another voice that moves. */
  held?: number[];
}

export interface PianoSong {
  /** The same as in the guitar's library, so that one song can have both. */
  id: string;
  title: string;
  /** Who made it, and when. */
  by: string;
  /** What this is of a longer piece, like "chorus". */
  part?: string;
  /** Its name in Swedish. */
  swedish?: string;
  shelf: 'mine' | 'xmas' | 'famous';
  /** When a song from the player's own sheet was added, what to check in it, and the bars that were hard to read. */
  addedAt?: number;
  remarks?: string;
  unsure?: { bar: number; why: string }[];
  /** How far along the lessons it belongs, from 1 to 5. */
  stage: number;
  /** Beats per bar. With unit 8 the beat is an eighth note: 6/8 has 6 of them. */
  beats: number;
  unit: 4 | 8;
  /** Beats per minute, as it is sung. */
  tempo: number;
  /** The slower tempo it opens with. */
  learn: number;
  /** "C", "Am", or "Ddor" for the old minor scale on D. */
  key: string;
  /** One entry per bar. Two chords in a bar are split by a space. */
  chords: string[];
  /** In three-time the second chord of a bar comes on the third beat, and in these bars (from 1) on the second. */
  early?: number[];
  /** Notes before bar 1. */
  pickup: Note[];
  /** One list of notes per bar. Empty when the song is a chord chart only. */
  tune: Note[][];
  /** The left hand as it is printed, for a song from the player's own sheet. Then level 5 is the song as printed. */
  left?: Note[][];
  /** Its notes before bar 1. */
  pickupLeft?: Note[];
  /** Bars, from 1, where the left hand rests on every level. */
  quiet?: number[];
  /** Where the parts of a chord chart begin, as bars from 1. */
  parts?: { bar: number; name: string }[];
}

/** One step of a hand through the music: a key, several keys at once, or a rest. */
export interface Step {
  hand: Hand;
  /** The bar it stands in, from 0. The pickup is bar -1. */
  bar: number;
  /** Beats from the start of the bar. */
  at: number;
  beats: number;
  /** From low to high. A rest has none. */
  keys: number[];
  /** The finger for each key, printed or not. null when it is not known. */
  fingers: (number | null)[];
  /** The numbers are printed over this note. */
  printed: boolean;
  word?: string;
  /** Those of the keys that are held on from the step before and not struck again. */
  held?: number[];
}

/** One bar with what each hand has in it. */
export interface Bar {
  beats: number;
  right: Step[];
  left: Step[];
  /** The chord names and the beats where they begin. */
  chords: { at: number; name: string }[];
}

/** A song on one of its levels, ready to be written and played. */
export interface Arrangement {
  song: PianoSong;
  level: Level;
  /** The bar before bar 1, or null. */
  pickup: Bar | null;
  bars: Bar[];
}
