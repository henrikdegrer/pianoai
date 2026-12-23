// Turns bars into music on a line of beats: when every note starts, when the count begins, and where a round ends.
import type { Arrangement, PianoSong, Step } from '../types';

export interface Placed {
  /** Beats from the start of the round. */
  start: number;
  step: Step;
  /** The keys that are struck here, and how long each of them sounds. */
  struck: Struck[];
}

export interface Struck {
  key: number;
  beats: number;
}

/**
 * Which keys are struck at every step, and how long each one sounds. A key that is held on in the next step sounds
 * through it and is not struck again. When the music begins in the middle of a held note, that note is struck there.
 */
export function strikesOf(notes: { start: number; step: Step }[]): Placed[] {
  const near = 1e-6;
  const open: Record<Step['hand'], Map<number, { end: number; struck: Struck }>> = { r: new Map(), l: new Map() };
  return [...notes].sort((a, b) => a.start - b.start).map(({ start, step }) => {
    const before = open[step.hand];
    const now: typeof before = new Map();
    const struck: Struck[] = [];
    for (const key of step.keys) {
      const known = before.get(key);
      const on = known && step.held?.includes(key) && Math.abs(known.end - start) < near;
      const one = on ? known.struck : { key, beats: 0 };
      one.beats += step.beats;
      if (!on) struck.push(one);
      now.set(key, { end: start + step.beats, struck: one });
    }
    open[step.hand] = now;
    return { start, step, struck };
  });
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

/**
 * The notes of some bars. A pickup stands at the end of a bar of its own, so that the count goes on evenly when the
 * bars are repeated.
 */
export function musicOf(arrangement: Arrangement, { first = 0, last = arrangement.bars.length - 1, pickup = first === 0, from = 0, to = Infinity }: Range = {}): Music {
  const { song, bars } = arrangement;
  const lead = pickup && first === 0 ? arrangement.pickup : null;
  const barLine = lead ? Math.ceil(lead.beats / song.beats) * song.beats : 0;
  const notes: { start: number; step: Step }[] = [];
  const add = (steps: Step[], offset: number) => {
    for (const step of steps) if (step.keys.length && step.at >= from && step.at < to) notes.push({ start: offset + step.at, step });
  };
  if (lead) for (const steps of [lead.right, lead.left]) add(steps, barLine - lead.beats);
  for (let bar = first; bar <= last; bar++) {
    const offset = barLine + (bar - first) * song.beats;
    add(bars[bar].right, offset);
    add(bars[bar].left, offset);
  }
  return {
    notes: strikesOf(notes),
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

/** The first and last bar of a choice, in order. */
export const inOrder = ([a, b]: [number, number]): [number, number] => (a <= b ? [a, b] : [b, a]);

/** The fastest and slowest tempo that can be chosen. */
export const TEMPO = { min: 40, max: 220, step: 4 };
export const limitTempo = (tempo: number) => Math.max(TEMPO.min, Math.min(TEMPO.max, tempo));

/** What the beat is called next to the tempo. */
export const beatName = (song: PianoSong) => (song.unit === 8 ? 'eighths' : 'beats');
