// The rules for fixing one bar. The player judges every try. Two misses in a row make the bar easier, and two good tries
// make it a step harder again. Only the whole bar, as written, counts: three good ones in a row are enough for today.
// Three is a rule of thumb; the real test is the first try next time.

export type Part = 'whole' | 'first' | 'second';

export interface Ladder {
  part: Part;
  /** Only the right hand plays. */
  alone: boolean;
  slow: boolean;
  /** Good tries and misses in a row. */
  good: number;
  misses: number;
  /** All tries since the bar was opened, and how the last one went. */
  tries: number;
  last: 'good' | 'missed' | null;
}

export const START: Ladder = { part: 'whole', alone: false, slow: false, good: 0, misses: 0, tries: 0, last: null };

/** What the bar allows: only one hand when both play, and halves when it has enough notes. */
export interface Can {
  alone: boolean;
  halves: boolean;
}

/** What to say after a try. */
export type News = 'again' | 'easier' | 'once more like this' | 'harder' | 'the whole bar' | 'twice more' | 'once more' | 'done';

/** After so many tries it is better to go on tomorrow, unless the last one was good. */
const TIRED = 9;
export const isTired = ({ tries, last }: Ladder) => tries >= TIRED && last === 'missed';
/** A slow try has this share of the tempo. */
export const SLOW = 0.6;

export const isEasier = ({ part, alone, slow }: Ladder) => part !== 'whole' || alone || slow;

/** The ladder after a try that the player called good or not yet. */
export function judged(ladder: Ladder, right: boolean, can: Can): { ladder: Ladder; news: News } {
  const tries = ladder.tries + 1;
  if (!right) {
    const missed: Ladder = { ...ladder, tries, last: 'missed', good: 0, misses: ladder.misses + 1 };
    if (missed.misses < 2) return { ladder: missed, news: 'again' };
    // Easier: first one hand, then half of the bar, then slowly.
    const easier = can.alone && !ladder.alone ? { alone: true } : can.halves && ladder.part === 'whole' ? { part: 'first' as const } : { slow: true };
    return { ladder: { ...missed, ...easier, misses: 0 }, news: 'easier' };
  }
  const good: Ladder = { ...ladder, tries, last: 'good', misses: 0, good: ladder.good + 1 };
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

/**
 * Where a bar can be cut in two, from the beats where the right hand strikes. The second half begins with the last note
 * of the first one, so that the two can be joined again. null when there are too few notes.
 */
export function halvesOf(strikes: number[]): { end: number; begin: number } | null {
  if (strikes.length < 3) return null;
  const middle = Math.ceil(strikes.length / 2);
  return { end: strikes[middle], begin: strikes[middle - 1] };
}
