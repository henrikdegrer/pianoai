// Works out right-hand finger numbers for a simple tune, and prints numbers only where they help.
//
// Every pair of fingers has distances that are comfortable and distances that are not. The cheapest way
// through the whole tune is found step by step (dynamic programming). The distances and most of the costs
// follow the published model by Parncutt, Sloboda, Clarke, Raekallio and Desain (1997). Changed for a
// beginner: five fingers lie on five neighbouring keys, and leaving that place costs most. The hand should
// move as seldom as possible, and best where the tune breathes.

import { isBlack, staffPlace } from './keys';

/** A note as the hand meets it. */
export interface Met {
  key: number;
  /** There is time before this note to move the hand. */
  breath: boolean;
  /** The note is shorter than a beat. */
  quick: boolean;
}

// For fingers a < b: how many semitones up from a to b. [possible, comfortable, relaxed, relaxed, comfortable, possible]
const SPAN: Record<number, [number, number, number, number, number, number]> = {
  12: [-5, -3, 1, 5, 8, 10], 13: [-4, -2, 3, 7, 10, 12], 14: [-3, -1, 5, 9, 12, 14], 15: [-1, 1, 7, 10, 13, 15],
  23: [1, 1, 1, 2, 3, 5], 24: [1, 1, 3, 4, 5, 7], 25: [2, 2, 5, 6, 8, 10],
  34: [1, 1, 1, 2, 2, 4], 35: [1, 1, 3, 4, 5, 7], 45: [1, 1, 1, 2, 3, 5],
};

/**
 * The cost of going from note m1 with finger f1 to note m2 with finger f2.
 * breath: there is time to move the hand. quick: the first of the two is shorter than a beat.
 */
function step(m1: number, f1: number, m2: number, f2: number, breath: boolean, quick: boolean): number {
  // Another finger on the same key is a way to move the hand, but not in quick notes.
  if (m1 === m2) return f1 === f2 ? 0 : breath ? 0.8 : quick ? 9 : 3;
  if (f1 === f2) return breath ? 3 + Math.abs(m2 - m1) * 0.15 : 14; // the same finger on another key is a jump
  const up = f1 < f2 ? m2 - m1 : m1 - m2; // from the lower finger to the higher one
  const [minPrac, minComf, minRel, maxRel, maxComf, maxPrac] = SPAN[f1 < f2 ? f1 * 10 + f2 : f2 * 10 + f1];
  if (up < minPrac || up > maxPrac) return breath ? 4 + Math.abs(m2 - m1) * 0.15 : 30;
  const thumb = f1 === 1 || f2 === 1;
  let cost = 0;
  if (up < minComf) cost += 2 * (minComf - up);
  if (up > maxComf) cost += 2 * (up - maxComf);
  if (up < minRel) cost += (thumb ? 1 : 2) * (minRel - up);
  if (up > maxRel) cost += (thumb ? 1 : 2) * (up - maxRel);
  if (thumb && up < 0) cost += 3; // the thumb passes under, or a finger over it
  if (f1 === 3 && f2 === 4) cost += 0.3;
  if ([f1, f2].sort().join('') === '34') { const [three, four] = f1 === 3 ? [m1, m2] : [m2, m1]; if (!isBlack(three) && isBlack(four)) cost += 1; }
  return breath ? Math.min(cost, 4 + Math.abs(m2 - m1) * 0.15) : cost;
}

/** The cost of a finger on a key by itself. */
function place(m: number, f: number, before: number | null, after: number | null): number {
  let cost = f === 4 ? 0.08 : f === 5 ? 0.12 : 0;
  if (isBlack(m)) {
    if (f === 1) cost += 1 + (before !== null && !isBlack(before) ? 2 : 0) + (after !== null && !isBlack(after) ? 2 : 0);
    if (f === 5) cost += 1 + (before !== null && !isBlack(before) ? 1 : 0) + (after !== null && !isBlack(after) ? 1 : 0);
  }
  return cost;
}

/** Three notes in a row that the hand cannot cover from one place mean that it has moved. */
function shift(m1: number, f1: number, m3: number, f3: number): number {
  if (f1 === f3 || m1 === m3) return f1 === f3 && m1 !== m3 ? 2 : f1 !== f3 && m1 === m3 ? 2 : 0;
  const up = f1 < f3 ? m3 - m1 : m1 - m3;
  const [, minComf, , , maxComf] = SPAN[f1 < f3 ? f1 * 10 + f3 : f3 * 10 + f1];
  const over = up > maxComf ? up - maxComf : up < minComf ? minComf - up : 0;
  return over ? 1.5 + 0.5 * over : 0;
}

/** A finger of the right hand for every note. flats: the key has flats. */
export function fingersFor(notes: Met[], flats: boolean): number[] {
  const n = notes.length;
  if (!n) return [];
  const at = notes.map((note) => staffPlace(note.key, flats));
  const moved = (i: number, before: number, after: number) => at[i] - after !== at[i - 1] - before;
  // State: the fingers of the last two notes. Key 10 * f1 + f2.
  let now = new Map<number, { cost: number; path: number[] }>();
  for (let f = 1; f <= 5; f++) now.set(f, { cost: place(notes[0].key, f, null, notes[1]?.key ?? null), path: [f] });
  for (let i = 1; i < n; i++) {
    const next: typeof now = new Map();
    for (const { cost, path } of now.values()) {
      const f1 = path[path.length - 1];
      const f0 = path[path.length - 2];
      for (let f2 = 1; f2 <= 5; f2++) {
        let c = cost + step(notes[i - 1].key, f1, notes[i].key, f2, notes[i].breath, notes[i - 1].quick) + place(notes[i].key, f2, notes[i - 1].key, notes[i + 1]?.key ?? null);
        if (f0 && !notes[i].breath && !notes[i - 1].breath) c += 0.5 * shift(notes[i - 2].key, f0, notes[i].key, f2);
        // The hand leaves its five keys: a printed number, and a moment of thinking. It is least when the
        // thumb only opens the hand, and more when it happens twice in a row.
        if (moved(i, f1, f2)) {
          const wide = Math.abs(notes[i].key - notes[i - 1].key);
          const opens = (f1 === 1) === (notes[i].key > notes[i - 1].key) && (f1 === 1 || f2 === 1) && f1 !== f2 && wide <= SPAN[10 + Math.max(f1, f2)][3];
          c += notes[i].breath ? 1.6 : opens ? 1.9 : 2.6;
          if (f0 && !notes[i].breath && moved(i - 1, f0, f1)) c += 0.6;
        }
        const key = 10 * f1 + f2;
        if (c < (next.get(key)?.cost ?? Infinity)) next.set(key, { cost: c, path: [...path, f2] });
      }
    }
    now = next;
  }
  return [...now.values()].reduce((a, b) => (b.cost < a.cost ? b : a)).path;
}

/** Which of the numbers to print: the first one, and wherever the hand no longer lies as before. */
export function printed(notes: Met[], list: number[], flats: boolean): (number | null)[] {
  let from: number | null = null; // the staff place under finger 0
  return notes.map((note, i) => {
    const at = staffPlace(note.key, flats) - list[i];
    if (at === from) return null;
    from = at;
    return list[i];
  });
}
