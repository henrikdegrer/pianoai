// The rules for fixing one bar. The player judges every try. Two misses in a row make the bar easier, and two good tries
// make it a step harder again. Only the whole bar, as written, counts: three good ones in a row are enough for today.
// Three is a rule of thumb; the real test is the first try next time.

import { TEMPO } from './music/timing';

export type Part = 'whole' | 'first' | 'second';

export interface Ladder {
  part: Part;
  /** Only the right hand plays. */
  alone: boolean;
  slow: boolean;
  /** Good tries and misses in a row. */
  good: number;
  misses: number;
  /** All tries since the bar was opened. */
  tries: number;
}

export const START: Ladder = { part: 'whole', alone: false, slow: false, good: 0, misses: 0, tries: 0 };

/** What the bar allows: only one hand when both play, and halves when it has enough notes. */
export interface Can {
  alone: boolean;
  halves: boolean;
}

/** What to say after a try. */
export type News = 'again' | 'easier' | 'once more like this' | 'harder' | 'the whole bar' | 'twice more' | 'once more' | 'done';

/** A slow try has this share of the tempo, but is not slower than the slowest tempo there is. */
const SLOW = 0.6;
export const speedOf = ({ slow }: Ladder, tempo: number) => (slow ? Math.max(TEMPO.min, Math.round(tempo * SLOW)) : tempo);

export const isEasier = ({ part, alone, slow }: Ladder) => part !== 'whole' || alone || slow;

/** After so many tries it is better to go on tomorrow, but not in the middle of a row of good ones. */
const TIRED = 9;
export const isTired = (ladder: Ladder) => ladder.tries >= TIRED && (isEasier(ladder) || ladder.good === 0);

/** The ladder after a try that the player called good or not yet. */
export function judged(ladder: Ladder, right: boolean, can: Can): { ladder: Ladder; news: News } {
  const tries = ladder.tries + 1;
  if (!right) {
    const missed: Ladder = { ...ladder, tries, good: 0, misses: ladder.misses + 1 };
    if (missed.misses < 2) return { ladder: missed, news: 'again' };
    // Easier: first one hand, then half of the bar, then slowly.
    const easier = can.alone && !ladder.alone ? { alone: true } : can.halves && ladder.part === 'whole' ? { part: 'first' as const } : !ladder.slow ? { slow: true } : null;
    return { ladder: { ...missed, ...easier, misses: 0 }, news: easier ? 'easier' : 'again' };
  }
  const good: Ladder = { ...ladder, tries, misses: 0, good: ladder.good + 1 };
  if (!isEasier(ladder)) return { ladder: good, news: good.good >= 3 ? 'done' : good.good === 2 ? 'once more' : 'twice more' };
  if (good.good < 2) return { ladder: good, news: 'once more like this' };
  // Harder again: first the speed, then the other half, then all of it, and last the other hand.
  const harder = ladder.slow ? { slow: false } : ladder.part === 'first' ? { part: 'second' as const } : ladder.part === 'second' ? { part: 'whole' as const } : { alone: false };
  const next = { ...good, ...harder, good: 0 };
  return { ladder: next, news: isEasier(next) ? 'harder' : 'the whole bar' };
}

/** The ladder after the player chose what to practise. The count of good tries starts again. */
export function chose(ladder: Ladder, what: Part | 'alone' | 'slow'): Ladder {
  const fresh: Ladder = { ...ladder, good: 0, misses: 0 };
  if (what === 'alone') return { ...fresh, alone: !ladder.alone };
  if (what === 'slow') return { ...fresh, slow: !ladder.slow };
  return { ...fresh, part: what };
}

/** The second half begins at `begin`, and the first one goes up to `end`. */
export interface Halves {
  begin: number;
  end: number;
}

/** The beats of a bar that belong to a part of it. */
export function beatsOf(part: Part, halves: Halves | null): { from: number; to: number } {
  if (halves && part === 'first') return { from: 0, to: halves.end };
  if (halves && part === 'second') return { from: halves.begin, to: Infinity };
  return { from: 0, to: Infinity };
}

/**
 * Where a bar can be cut in two, from the beats where the right hand strikes. The second half begins on a whole beat, as
 * near to the middle as possible, because coming in between two beats would be harder than the whole bar. The first half
 * ends with that same note, so that the two can be joined again. null when the bar has no such note.
 */
export function halvesOf(strikes: number[], beats: number): Halves | null {
  let best: Halves | null = null;
  strikes.forEach((begin, i) => {
    const inside = i > 0 && i < strikes.length - 1 && Number.isInteger(begin);
    if (inside && (!best || Math.abs(begin - beats / 2) < Math.abs(best.begin - beats / 2))) best = { begin, end: strikes[i + 1] };
  });
  return best;
}
