// Chords as shapes under the hand. They lie so close together that the hand hardly leaves its place.

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Semitones from the note that names the chord. Of the larger chords these are the three notes that count most. */
const NOTES: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 10],
  m7: [0, 3, 10],
  maj7: [0, 4, 11],
  '6': [0, 4, 9],
  '6/9': [0, 4, 9],
  add9: [0, 4, 7],
  sus4: [0, 5, 7],
  '7sus4': [0, 5, 10],
  sus2: [0, 2, 7],
  m6: [0, 3, 9],
  dim: [0, 3, 6],
  dim7: [0, 3, 9],
  m7b5: [0, 6, 10],
  aug: [0, 4, 8],
};

/** Other ways to write a kind of chord, and large chords that are played as a smaller one. */
const LIKE: [RegExp, string][] = [
  [/^(maj|ma|M|5)?$/, ''],
  [/^(min|mi|-|m)$/, 'm'],
  [/^(maj|ma|M|j|Δ|△)(7|9|11|13)/, 'maj7'],
  [/^(Δ|△)$/, 'maj7'],
  [/^(ø7?|(min|mi|-|m)7\(?(b5|-5|♭5)\)?)$/, 'm7b5'],
  [/^(min|mi|-|m)(7|9|11|13)/, 'm7'],
  [/^(min|mi|-|m)(6|69|6\/9)$/, 'm6'],
  [/^(dim7|°7|o7)$/, 'dim7'],
  [/^(dim|°|o)$/, 'dim'],
  [/^(aug|\+)/, 'aug'],
  [/^(7sus4?|9sus4?|7\(?sus4?\)?|11)$/, '7sus4'],
  [/^(sus|sus4)$/, 'sus4'],
  [/^(sus2|sus9)$/, 'sus2'],
  [/^(add9|add2|2|\(add ?9\))$/, 'add9'],
  [/^(69|6\/9|6add9)$/, '6/9'],
  [/^(7|9|13)/, '7'],
];

/**
 * A chord name from a sheet as one of the chords that are known here, or null. The note under the slash is left out, and
 * a chord that has more notes than a beginner can hold becomes the smaller one inside it: C9 is played as C7.
 */
export function chordLike(text: string): string | null {
  const found = text.trim().replaceAll('♯', '#').replaceAll('♭', 'b').match(/^([A-G][#b]?)(.*)$/);
  if (!found) return null;
  const [, root, all] = found;
  for (const kind of [all, all.replace(/\/[A-G][#b]?$/, '')]) {
    if (kind in NOTES) return root + kind;
    const like = LIKE.find(([form]) => form.test(kind));
    if (like) return root + like[1];
  }
  return null;
}

export interface Chord {
  name: string;
  /** The note that names it, from 0 for C to 11 for B. */
  root: number;
  notes: number[];
}

/** Reads a chord name. An unknown name throws: a wrong chord would be worse than none. */
export function readChord(name: string): Chord {
  const found = name.match(/^([A-G])([#b]?)(.*)$/);
  const kind = found && NOTES[found[3]];
  if (!found || !kind) throw new Error(`Unknown chord ${name}`);
  const root = (LETTER[found[1]] + (found[2] === '#' ? 1 : found[2] === 'b' ? 11 : 0)) % 12;
  return { name, root, notes: kind.map((n) => (root + n) % 12) };
}

/** The chord as three close notes between two limits, moving as little as possible from the shape before. */
export function closeShape(chord: Chord, before: number[], low: number, high: number): number[] {
  let best: number[] = [];
  let least = Infinity;
  for (let bottom = low; bottom <= high - 7; bottom++) {
    if (!chord.notes.includes(bottom % 12)) continue;
    const shape = [bottom];
    for (let key = bottom + 1; shape.length < 3 && key < bottom + 12; key++) if (chord.notes.includes(key % 12)) shape.push(key);
    if (shape.length < 3 || shape[2] > high) continue;
    const moved = shape.reduce((sum, key, i) => sum + Math.abs(key - before[i]), 0);
    if (moved < least) {
      best = shape;
      least = moved;
    }
  }
  return best;
}

/**
 * The left hand's fingers on a close shape: the little finger, then the middle or index finger, then the thumb. The
 * index finger takes a wide lower gap. In a small shape with a black key on top (C, D and F sharp in D7) it takes
 * that key, not the thumb.
 */
export function leftFingers(shape: number[]): number[] {
  const blackOnTop = [1, 3, 6, 8, 10].includes(shape[2] % 12) && shape[2] - shape[0] <= 6;
  return blackOnTop ? [5, 4, 2] : [5, shape[1] - shape[0] >= 5 ? 2 : 3, 1];
}

/** The right hand's fingers on a close shape, from the thumb up. The index or ring finger goes where the gap is small. */
export function rightFingers(shape: number[]): number[] {
  const [lower, upper] = [shape[1] - shape[0], shape[2] - shape[1]];
  if (upper <= 2) return [1, 4, 5];
  if (upper >= 5) return [1, 2, 5];
  return lower <= 2 ? [1, 2, 4] : [1, 3, 5];
}

/**
 * Which two notes of a close shape to play when two are enough, always with the note that names the chord and without
 * a stretch: the outer two (C and G), the upper two when that note lies in the middle (F and A in the F chord) or on
 * top of a seventh (F and G in G7), and the lower two when a seventh stands on it (C and E in C7).
 */
export function twoOf(shape: number[], chord: Chord): [number, number] {
  const place = shape.findIndex((key) => key % 12 === chord.root);
  const seventh = [10, 11].includes((chord.notes[2] - chord.root + 12) % 12);
  if (place === 1 || (place === 2 && seventh)) return [1, 2];
  return place === 0 && seventh ? [0, 1] : [0, 2];
}
