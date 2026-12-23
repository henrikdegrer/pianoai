// The keys of the piano as numbers: which are black, where they stand on the staff, and what they are called.

const BLACK = [1, 3, 6, 8, 10];
/** Keys of music that is written with flats. */
const WITH_FLATS = ['F', 'Bb', 'Dm', 'Gm'];

export const isBlack = (key: number) => BLACK.includes(key % 12);

export const hasFlats = (musicKey: string) => WITH_FLATS.includes(musicKey);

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
