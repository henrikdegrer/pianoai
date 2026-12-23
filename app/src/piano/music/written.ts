// Writes music as ABC, the text form of written notes that the abcjs library draws. Every line of the page is a small
// piece of its own, so that it is known which bars and which notes stand on it.
import type { TuneObject } from 'abcjs';
import { plays } from './arrange';
import { hasFlats } from './keys';
import type { Arrangement, Bar, Step } from '../types';

export interface WriteOptions {
  first?: number;
  last?: number;
  /** Bars on a line. */
  perLine?: number;
  words?: boolean;
  chordNames?: boolean;
  fingers?: boolean;
  /** Show the notes before bar 1, if the first bar is there. */
  pickup?: boolean;
  /** The beat of the first bar where the player begins. That note always gets its number. */
  begins?: number;
}

export interface WrittenLine {
  abc: string;
  /** The bars on this line. The pickup is bar -1. */
  bars: number[];
  /** What each hand has on this line, with the rests, in the order in which it stands there. */
  right: Step[];
  left: Step[];
}

/** How many sharps (above 0) or flats (below 0) each key signature gives a letter. */
const SIGNS: Record<string, Record<string, number>> = {
  C: {}, Am: {}, Ddor: {},
  G: { F: 1 }, Em: { F: 1 }, Ador: { F: 1 },
  D: { F: 1, C: 1 }, Bm: { F: 1, C: 1 }, Edor: { F: 1, C: 1 },
  F: { B: -1 }, Dm: { B: -1 }, Gdor: { B: -1 },
  Bb: { B: -1, E: -1 }, Gm: { B: -1, E: -1 }, Cdor: { B: -1, E: -1 },
};
/** Black keys that lead upwards are written as raised notes, also in keys with flats: the C sharp in A7. */
const RAISED: Record<string, number[]> = { F: [1, 6, 8], Dm: [1, 6, 8], Bb: [1, 6], Gm: [1, 6] };
const LETTERS = ['C', '', 'D', '', 'E', 'F', '', 'G', '', 'A', '', 'B'];
const MARK: Record<number, string> = { '-1': '_', 0: '=', 1: '^' };

/** One key as ABC. seen: the sharps, flats and naturals that already stand in this bar. */
function pitch(key: number, musicKey: string, seen: Map<string, number>): string {
  const step = key % 12;
  let sign = 0;
  if (!LETTERS[step]) {
    // B flat is flat everywhere. The other black keys are flat only in keys with flats.
    const flat = hasFlats(musicKey) ? !RAISED[musicKey]?.includes(step) : step === 10;
    sign = flat ? -1 : 1;
  }
  const white = key - sign;
  const letter = LETTERS[white % 12];
  const octave = Math.floor(white / 12) - 1;
  const place = letter + octave;
  let mark = '';
  if ((seen.get(place) ?? SIGNS[musicKey]?.[letter] ?? 0) !== sign) {
    mark = MARK[sign];
    seen.set(place, sign);
  }
  return mark + (octave >= 5 ? letter.toLowerCase() + "'".repeat(octave - 5) : letter + ','.repeat(4 - octave));
}

/** A length in eighth notes, as ABC writes it. */
function length(beats: number, unit: 4 | 8): string {
  const eighths = unit === 8 ? beats : beats * 2;
  if (eighths === 1) return '';
  if (Number.isInteger(eighths)) return String(eighths);
  return Number.isInteger(eighths * 2) ? `${eighths * 2}/2` : `${eighths * 4}/4`;
}

/** The word under a note. A few signs mean something else to ABC, so they are marked as plain text. */
function wordOf({ word }: Step): string {
  if (!word) return '*';
  if (word === '_') return '_';
  const goesOn = word.endsWith('-');
  const text = (goesOn ? word.slice(0, -1) : word).replace(/[\\|*_~]/g, '').replace(/-/g, '\\-').replace(/ /g, '~');
  return goesOn ? `${text}-` : `${text} `;
}

/** What one hand has in a bar. Short notes are joined when they share a beat, or half a bar in 6/8. */
function hand(steps: Step[], { song }: Arrangement, numbers: (step: Step) => boolean, chords: Bar['chords']): string {
  const beat = song.unit === 8 ? 3 : 1;
  const short = song.unit === 8 ? 2 : 1;
  const seen = new Map<string, number>();
  let text = '';
  steps.forEach((step, i) => {
    const before = steps[i - 1];
    const joined = before && before.keys.length && step.keys.length && before.beats < short && step.beats < short && Math.floor(before.at / beat) === Math.floor(step.at / beat);
    if (i && !joined) text += ' ';
    const chord = chords.find(({ at }) => at === step.at);
    if (chord) text += `"${chord.name}"`;
    if (!step.keys.length) {
      text += `z${length(step.beats, song.unit)}`;
      return;
    }
    // The numbers stand on each other like the notes: the finger of the highest key on top.
    if (numbers(step)) for (const finger of step.fingers) if (finger) text += `!${finger}!`;
    const keys = step.keys.map((key) => pitch(key, song.key, seen)).join('');
    text += (step.keys.length > 1 ? `[${keys}]` : keys) + length(step.beats, song.unit);
  });
  return text;
}

/** Writes bars first..last, a few on every line. */
export function write(arrangement: Arrangement, options: WriteOptions = {}): WrittenLine[] {
  const { song, bars } = arrangement;
  const { first = 0, last = bars.length - 1, perLine = 4, words = true, chordNames = true, fingers = true, pickup = first === 0, begins = 0 } = options;
  const two = plays(arrangement, 'l');
  const lead = pickup && first === 0 ? arrangement.pickup : null;
  // Where the player begins: a number that was printed earlier in the song is printed here again.
  const entry = lead ? null : bars[first].right.find((step) => step.keys.length > 0 && step.at >= begins);
  /** The left hand's numbers are printed when a shape stands on the page for the first time, or gets other fingers. */
  const shown = new Map<string, string>();
  const rightNumbers = (step: Step) => fingers && (step.printed || step === entry);
  const leftNumbers = (step: Step) => {
    const shape = step.keys.join();
    const numbers = step.fingers.join();
    if (!fingers || shown.get(shape) === numbers || step.fingers.includes(null)) return false;
    shown.set(shape, numbers);
    return true;
  };

  const lines: WrittenLine[] = [];
  for (let from = first; from <= last; from += perLine) {
    const to = Math.min(last, from + perLine - 1);
    const here = bars.slice(from, to + 1);
    const numbers = here.map((_, i) => from + i);
    if (lead && from === first) {
      here.unshift(lead);
      numbers.unshift(-1);
    }
    const ends = here.map((_, i) => (numbers[i] === last ? ' |]' : ' | '));
    const right = here.map((bar, i) => hand(bar.right, arrangement, rightNumbers, chordNames ? bar.chords : []) + ends[i]).join('');
    const left = two ? here.map((bar, i) => hand(bar.left, arrangement, leftNumbers, []) + ends[i]).join('') : '';
    const notes = here.flatMap((bar) => bar.right.filter((step) => step.keys.length > 0));
    const sung = words && notes.some((step) => step.word);
    lines.push({
      abc: [
        'X:1',
        // The time stands on the first line only.
        `M:${from === first ? `${song.beats}/${song.unit}` : 'none'}`,
        'L:1/8',
        ...(two ? ['%%score {R | L}'] : []),
        `K:${song.key}`,
        'V:R clef=treble',
        ...(two ? ['V:L clef=bass'] : []),
        `[V:R] ${right.trim()}`,
        ...(sung ? [`w: ${notes.map(wordOf).join('').trim()}`] : []),
        ...(two ? [`[V:L] ${left.trim()}`] : []),
      ].join('\n'),
      bars: numbers,
      right: here.flatMap((bar) => bar.right),
      left: two ? here.flatMap((bar) => bar.left) : [],
    });
  }
  return lines;
}

/** What abcjs has read from one line of music: for each staff and voice the notes, rests and bar lines in order. */
type ReadStaff = { voices?: { el_type: string; rest?: { type: string }; lyric?: { syllable: string; divider: string }[] }[][] };

/**
 * Two things that ABC cannot say on a line without a time signature. A silent bar gets the rest that means a whole bar,
 * in every metre. And a word can stand under a rest: the count goes on in the tune while the left hand takes a note.
 */
export function finish(tune: TuneObject, { right, left }: WrittenLine, bars: Arrangement['bars'], words: boolean): TuneObject {
  const staves = tune.lines.flatMap((line) => (line.staff ?? []) as ReadStaff[]);
  [right, left].forEach((steps, i) => {
    const drawn = staves[i]?.voices?.[0]?.filter((one) => one.el_type === 'note') ?? [];
    steps.forEach((step, k) => {
      const rest = drawn[k]?.rest;
      if (step.keys.length || !rest) return;
      if (step.bar >= 0 && step.beats === bars[step.bar].beats) rest.type = 'whole';
      if (words && step.word) drawn[k].lyric = [{ syllable: step.word, divider: ' ' }];
    });
  });
  return tune;
}
