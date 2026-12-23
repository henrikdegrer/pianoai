// Draws written notes with the abcjs library, as large as they fit. Every line of music is a picture of its own, so the
// page can be turned by the line and it is known where each bar and each note stands.
import { renderAbc, type TuneObject } from 'abcjs';
import wordsFile from './fonts/instrument-sans.woff2?url';
import { write, type WriteOptions, type WrittenLine } from './music/written';
import type { Arrangement, Step } from './types';

export interface DrawnBar {
  /** The bar, from 0. */
  bar: number;
  /** Where it begins and how wide it is, in percent of the line. The pickup belongs to bar 0. */
  left: number;
  width: number;
}

export interface DrawnLine {
  picture: SVGSVGElement;
  bars: DrawnBar[];
}

export interface Drawing {
  lines: DrawnLine[];
  /** The drawn note of every step. */
  notes: Map<Step, Element>;
  /** The line on which every bar stands. The pickup is bar -1. */
  lineOf: Map<number, number>;
  /** What abcjs did not understand. It is empty for the songs that come with the app. */
  trouble: string[];
}

export interface Fit {
  width: number;
  height: number;
  /** The space between two lines, in pixels. */
  gap: number;
  /** The largest size, and the smallest one that is good to read. At 1 the lines of the staff are 7.75 pixels apart. */
  max: number;
  min: number;
  /** When not everything fits at that size, it is enough that so many whole lines do. They may be a little smaller. */
  lines: number;
}

/** The typeface of the words. It is narrow, and narrower still where words would touch, so that four bars fit on a line. */
const WORDS = 'Piano Words';
const face = new FontFace(WORDS, `url(${wordsFile}) format("woff2")`, { stretch: '75% 100%', weight: '400 700' });
document.fonts.add(face);
/**
 * Ready when the typeface is there, or when it cannot be had. The words are measured to place the notes, and abcjs
 * remembers what it measured, so nothing may be drawn before.
 */
export const wordsReady: Promise<unknown> = Promise.race([face.load().catch(() => {}), new Promise((done) => setTimeout(done, 3000))]);

interface Attempt {
  lines: DrawnLine[];
  heights: number[];
  /** A line did not fit into the width, or its words touch each other. */
  wide: boolean;
  trouble: string[];
}

/** True when two words under the notes touch each other. */
function crowded(picture: SVGSVGElement): boolean {
  const words = [...picture.querySelectorAll('.abcjs-lyric')].map((word) => word.getBoundingClientRect()).filter((box) => box.width > 0);
  return words.some((word, i) => i > 0 && word.left > words[i - 1].left && word.left - words[i - 1].right < 5);
}

/** Where the bars of a line stand, read from its bar lines. */
function barsOf(picture: SVGSVGElement, line: WrittenLine): DrawnBar[] {
  const frame = picture.getBoundingClientRect();
  const percent = (x: number) => (100 * x) / frame.width;
  // Each staff has a bar line of its own at the same place, and the last one is drawn double.
  const ends = [...picture.querySelectorAll('.abcjs-bar')]
    .map((bar) => bar.getBoundingClientRect().left - frame.left)
    .sort((a, b) => a - b)
    .filter((x, i, all) => i === 0 || x - all[i - 1] > 14);
  if (line.bars[0] === -1) ends.shift();
  let from = 0;
  return line.bars.filter((bar) => bar >= 0).map((bar, i) => {
    const to = ends[i] ?? frame.width;
    const box = { bar, left: percent(from), width: percent(to - from) };
    from = to;
    return box;
  });
}

/** What abcjs has read from one line of music: for each staff and voice the notes, rests and bar lines in order. */
type ReadStaff = { voices?: { el_type: string; rest?: { type: string }; lyric?: { syllable: string; divider: string }[] }[][] };

/**
 * Two things that ABC cannot say on a line without a time signature. A silent bar gets the rest that means a whole bar,
 * in every metre. And a word can stand under a rest: the count goes on in the tune while the left hand takes a note.
 */
function finish(tune: TuneObject, { right, left }: WrittenLine, bars: Arrangement['bars'], words: boolean): TuneObject {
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

/** Draws every line once at one size, on a table that nobody sees. */
function attempt(table: HTMLElement, written: WrittenLine[], perLine: number, { width }: Fit, scale: number, adapt: (tune: TuneObject, line: WrittenLine) => TuneObject): Attempt {
  const result: Attempt = { lines: [], heights: [], wide: false, trouble: [] };
  const format = { vocalfont: `"${WORDS}" 13`, gchordfont: `"${WORDS}" 12`, annotationfont: `"${WORDS}" 13 bold`, stretchlast: 1 };
  table.replaceChildren();
  for (const line of written) {
    const place = table.appendChild(document.createElement('div'));
    // A last line with only a bar or two is not stretched over the whole width.
    const share = line.bars.filter((bar) => bar >= 0).length / perLine;
    const wanted = written.length > 1 && share <= 0.5 ? width * (share + 0.08) : width;
    const [tune] = renderAbc(place, line.abc, {
      add_classes: true,
      staffwidth: wanted - 3,
      scale,
      paddingleft: 0,
      paddingright: 0,
      paddingtop: 0,
      paddingbottom: 0,
      format,
      afterParsing: (tuneRead) => adapt(tuneRead, line),
    });
    result.trouble.push(...(tune.warnings ?? []));
    // abcjs enlarges the finished drawing with a transform. The same size set through the viewBox also takes away the
    // empty edges above and below the music, and keeps every measure true.
    const picture = place.querySelector('svg')!;
    const ink = picture.getBBox();
    const height = Math.ceil((ink.height + 4) * scale);
    picture.removeAttribute('style');
    picture.setAttribute('viewBox', `0 ${(ink.y - 2).toFixed(1)} ${(width / scale).toFixed(1)} ${(ink.height + 4).toFixed(1)}`);
    picture.setAttribute('width', String(width));
    picture.setAttribute('height', String(height));
    picture.setAttribute('aria-hidden', 'true');
    if ((ink.x + ink.width) * scale > width + 2) result.wide = true;
    result.heights.push(height);
    result.lines.push({ picture, bars: barsOf(picture, line) });
  }
  // Where words nearly touch, all of them are first set a little narrower.
  const pictures = result.lines.map((line) => line.picture);
  if (pictures.some(crowded)) {
    for (const picture of pictures) picture.classList.add('p-tight');
    if (pictures.some(crowded)) result.wide = true;
  }
  return result;
}

/** The height of the highest `count` lines that stand under each other. */
function tallest(heights: number[], count: number, gap: number): number {
  let most = 0;
  for (let i = 0; i + count <= heights.length; i++) most = Math.max(most, heights.slice(i, i + count).reduce((sum, h) => sum + h + gap, -gap));
  return most;
}

/** The notes are never smaller than this, not even to get enough lines into the frame. */
const SMALLEST = 0.9;

/**
 * Draws bars of an arrangement. table: an invisible element in the page, as wide as the notes will be.
 * Four bars stand on a line, or two or one when they would not fit. The notes are as large as the height allows, best
 * with everything in sight. Music that is too long for that is made larger again, and the page is turned.
 */
export function engrave(table: HTMLElement, arrangement: Arrangement, options: WriteOptions, fit: Fit): Drawing {
  const { gap, height, min } = fit;
  const max = Math.max(min, Math.min(fit.max, fit.width / 330));
  const adapt = (tune: TuneObject, line: WrittenLine) => finish(tune, line, arrangement.bars, options.words !== false);
  let perLine = 4;
  let written = write(arrangement, { ...options, perLine });
  let small = attempt(table, written, perLine, fit, min, adapt);
  while (perLine > 1 && small.wide) {
    perLine /= 2;
    written = write(arrangement, { ...options, perLine });
    small = attempt(table, written, perLine, fit, min, adapt);
  }
  const count = written.length;

  // The height follows the size almost exactly, so the size at which some lines fit under each other can be worked out.
  const sizeFor = (lines: number) => ((height - (lines - 1) * gap) * min) / tallest(small.heights, lines, 0);
  /** The largest size at which so many lines fit, or the smallest size if they do not fit at any. */
  const best = (lines: number, smallest: number): Attempt & { scale: number; fits: boolean } => {
    for (let scale = Math.max(smallest, Math.min(max, sizeFor(lines))); ; ) {
      const now = attempt(table, written, perLine, fit, scale, adapt);
      const share = height / tallest(now.heights, lines, gap);
      const fits = !now.wide && share >= 1;
      if (scale <= smallest || fits) return { ...now, scale, fits };
      // The width does not follow the size, so there it goes down in small steps.
      scale = Math.max(smallest, Math.min(now.wide ? scale - 0.09 : scale, share < 1 ? scale * share * 0.998 : scale));
    }
  };
  const inSight = !fit.lines || tallest(small.heights, count, gap) <= height;
  let done = inSight ? best(count, min) : best(Math.min(fit.lines, count), SMALLEST);
  // One more line is worth notes that are a little smaller.
  const smaller = done.scale * 0.9;
  if (!inSight && fit.lines < count && sizeFor(fit.lines + 1) >= smaller) {
    const more = best(fit.lines + 1, smaller);
    if (more.fits) done = more;
  }
  table.replaceChildren();

  const drawing: Drawing = { lines: done.lines, notes: new Map(), lineOf: new Map(), trouble: done.trouble };
  written.forEach((line, i) => {
    for (const bar of line.bars) drawing.lineOf.set(bar, i);
    [line.right, line.left].forEach((hand, voice) => {
      const steps = hand.filter((step) => step.keys.length > 0);
      const drawn = done.lines[i].picture.querySelectorAll(`.abcjs-note.abcjs-v${voice}:not(.abcjs-rest)`);
      if (drawn.length !== steps.length) drawing.trouble.push(`Line ${i + 1}: ${drawn.length} notes drawn, ${steps.length} written`);
      steps.forEach((step, k) => {
        if (drawn[k]) drawing.notes.set(step, drawn[k]);
      });
    });
  });
  return drawing;
}
