// The keys of the piano as numbers: which are black, where they stand on the staff, and what they are called.

const BLACK = [1, 3, 6, 8, 10];

export const isBlack = (key: number) => BLACK.includes(key % 12);

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** The keys with one sharp more each time, from seven flats to seven sharps. */
const MAJOR = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const MINOR = ['Abm', 'Ebm', 'Bbm', 'Fm', 'Cm', 'Gm', 'Dm', 'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'A#m'];
/** The old minor scale, as in Scarborough Fair. It has the signature of the key one step below. */
const DORIAN = ['Dbdor', 'Abdor', 'Ebdor', 'Bbdor', 'Fdor', 'Cdor', 'Gdor', 'Ddor', 'Ador', 'Edor', 'Bdor', 'F#dor', 'C#dor', 'G#dor', 'D#dor'];

/** How many sharps a key signature has. Flats count below 0. null for a name that is not a key. */
export function signature(musicKey: string): number | null {
  for (const list of [MAJOR, MINOR, DORIAN]) if (list.includes(musicKey)) return list.indexOf(musicKey) - 7;
  return null;
}

const SHARPS = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
/** The sharp (1) or flat (-1) that the signature gives a letter. */
export function signOf(musicKey: string, letter: string): number {
  const count = signature(musicKey) ?? 0;
  const place = SHARPS.indexOf(letter);
  return count > place ? 1 : -count > 6 - place ? -1 : 0;
}

export const hasFlats = (musicKey: string) => (signature(musicKey) ?? 0) < 0;

/**
 * How a key is written in a piece: its letter, and 1 for a sharp or -1 for a flat. The notes of the scale are written as
 * the signature has them. A black key between them that leads up to the second, third or sixth note of the scale is a
 * raised note, also in keys with flats: the C sharp in A7, in F. The others follow the signature, but B flat is B flat
 * everywhere, except where the scale has A sharp.
 */
export function spell(key: number, musicKey: string): { letter: string; sign: number } {
  const step = key % 12;
  for (const letter of LETTERS) {
    const sign = signOf(musicKey, letter);
    if ((STEP[letter] + sign + 12) % 12 === step) return { letter, sign };
  }
  const plain = LETTERS.find((letter) => STEP[letter] === step);
  if (plain) return { letter: plain, sign: 0 };
  const count = signature(musicKey) ?? 0;
  const tonic = (((count * 7) % 12) + 12) % 12;
  const leads = [2, 4, 9].some((degree) => (tonic + degree + 11) % 12 === step);
  const flat = count < 0 ? !leads : step === 10;
  return flat ? { letter: LETTERS.find((letter) => STEP[letter] === step + 1)!, sign: -1 } : { letter: LETTERS.find((letter) => STEP[letter] === step - 1)!, sign: 1 };
}

/** How many white keys there are from one key to another. */
export function whiteKeys(from: number, to: number): number {
  let count = 0;
  for (let key = from; key <= to; key++) if (!isBlack(key)) count++;
  return count;
}

const SHARP_STEPS = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const FLAT_STEPS = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
/** The place of a key on the staff, so that neighbouring notes are one apart. */
export const staffPlace = (key: number, flats: boolean) => Math.floor(key / 12) * 7 + (flats ? FLAT_STEPS : SHARP_STEPS)[key % 12];

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const keyName = (key: number) => NAMES[key % 12];

/** The recording from which a key is played, the nearest one, and how much faster or slower it has to run for that key. */
export function recordingFor(key: number, recorded: number[]): { from: number; speed: number } {
  const from = recorded.reduce((best, one) => (Math.abs(one - key) < Math.abs(best - key) ? one : best));
  return { from, speed: 2 ** ((key - from) / 12) };
}
