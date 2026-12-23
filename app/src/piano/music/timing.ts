// Turns bars into music on a line of beats: when every note starts, when the count begins, and where a round ends.
import type { Arrangement, PianoSong, Step } from '../types';

export interface Placed {
  /** Beats from the start of the round. */
  start: number;
  step: Step;
}

export interface Music {
  notes: Placed[];
  /** Beats in one round. */
  length: number;
  /** The beat where the first round begins. Later rounds begin at 0. */
  begin: number;
  /** The beat of the first bar line. The beats are counted from there. */
  barLine: number;
  /** The bar that begins there, from 0. */
  firstBar: number;
  beatsPerBar: number;
}

interface Range {
  /** The first and the last bar, from 0. */
  first?: number;
  last?: number;
  /** Play the notes before bar 1 too. */
  pickup?: boolean;
  /** Only the notes of a single bar that start at or after this beat, and those that start before that one. */
  from?: number;
  to?: number;
}

const byStart = (a: Placed, b: Placed) => a.start - b.start;

/**
 * The notes of some bars. A pickup stands at the end of a bar of its own, so that the count goes on evenly when the
 * bars are repeated.
 */
export function musicOf(arrangement: Arrangement, { first = 0, last = arrangement.bars.length - 1, pickup = first === 0, from = 0, to = Infinity }: Range = {}): Music {
  const { song, bars } = arrangement;
  const lead = pickup && first === 0 ? arrangement.pickup : null;
  const barLine = lead ? Math.ceil(lead.beats / song.beats) * song.beats : 0;
  const notes: Placed[] = [];
  const add = (steps: Step[], offset: number) => {
    for (const step of steps) if (step.keys.length && step.at >= from && step.at < to) notes.push({ start: offset + step.at, step });
  };
  if (lead) add(lead.right, barLine - lead.beats);
  for (let bar = first; bar <= last; bar++) {
    const offset = barLine + (bar - first) * song.beats;
    add(bars[bar].right, offset);
    add(bars[bar].left, offset);
  }
  return {
    notes: notes.sort(byStart),
    length: Math.min(to, barLine + (last - first + 1) * song.beats),
    begin: lead ? barLine - lead.beats : from,
    barLine,
    firstBar: first,
    beatsPerBar: song.beats,
  };
}

/**
 * The beat where the count begins. Whole bars are counted, and at least three beats. A pickup eats the end of the
 * count, as a conductor does it. In two-time two bars are counted.
 */
export function countFrom({ begin, barLine, beatsPerBar }: Music): number {
  const least = beatsPerBar === 2 && begin === barLine ? 4 : 3;
  let start = barLine;
  while (begin - start < least) start -= beatsPerBar;
  return start;
}

/** The beat of the bar on which the music begins, or null when that is the first one or lies between two beats. */
export function entryOf({ begin, barLine, beatsPerBar }: Music): number | null {
  const beat = (((begin - barLine) % beatsPerBar) + beatsPerBar) % beatsPerBar;
  return beat && Number.isInteger(beat) ? beat + 1 : null;
}

/** The first and last bar of a choice, in order. */
export const inOrder = ([a, b]: [number, number]): [number, number] => (a <= b ? [a, b] : [b, a]);

/** The fastest and slowest tempo that can be chosen. */
export const TEMPO = { min: 40, max: 220, step: 4 };
export const limitTempo = (tempo: number) => Math.max(TEMPO.min, Math.min(TEMPO.max, tempo));

/** What the beat is called next to the tempo. */
export const beatName = (song: PianoSong) => (song.unit === 8 ? 'eighths' : 'beats');
