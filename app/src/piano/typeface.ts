// The typeface of the words under the notes. It is narrow, and narrower still where words would touch, so that four bars
// fit on a line and the notes can be large.
import file from './fonts/instrument-sans.woff2?url';

export const WORDS = 'Piano Words';
const face = new FontFace(WORDS, `url(${file}) format("woff2")`, { stretch: '75% 100%', weight: '400 700' });
document.fonts.add(face);
/**
 * Ready when the typeface is there, or when it cannot be had. The words are measured to place the notes, and abcjs
 * remembers what it measured, so nothing may be drawn before.
 */
export const wordsReady: Promise<unknown> = Promise.race([face.load().catch(() => {}), new Promise((done) => setTimeout(done, 3000))]);

/** True when two words under the notes touch each other. */
export function crowded(picture: SVGSVGElement): boolean {
  const words = [...picture.querySelectorAll('.abcjs-lyric')].map((word) => word.getBoundingClientRect()).filter((box) => box.width > 0);
  return words.some((word, i) => i > 0 && word.left > words[i - 1].left && word.left - words[i - 1].right < 5);
}
