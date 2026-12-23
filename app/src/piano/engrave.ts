// Draws written notes with the abcjs library, as large as they fit. Every line of music is a picture of its own, so the
// page can be turned by the line and it is known where each bar and each note stands.
import { renderAbc, type TuneObject } from 'abcjs';
import { finish, write, type WriteOptions, type WrittenLine } from './music/written';
import { WORDS, crowded } from './typeface';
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
  /** How many steps smaller than the largest size it is drawn, and whether that is the last step. */
  smaller: number;
  smallest: boolean;
}

export interface Fit {
  width: number;
  height: number;
  /** The space between two lines at the largest size and at the smaller ones, in pixels. */
  gaps: [number, number];
  /** The largest size, and the smallest one that is good to read. At 1 the lines of the staff are 7.75 pixels apart. */
  max: number;
  min: number;
  /** When not everything fits at that size, it is enough that so many whole lines do. They may be a little smaller. */
  lines: number;
  /** The player wants to see more at once: so many steps smaller. Every step shows more bars than the one before it. */
  smaller?: number;
  /** The frame is so much higher when the notes are smaller, and whether it is that high now. In pixels. */
  spare?: number;
  roomy?: boolean;
}

interface Attempt {
  lines: DrawnLine[];
  heights: number[];
  /** A line did not fit into the width, or its words touch each other. */
  wide: boolean;
  trouble: string[];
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

/** The notes are never smaller than this by themselves, not even to get enough lines into the frame. */
const SMALLEST = 0.9;
/** The player may choose this size: a staff of 5 mm on the iPad, as in a hymn book. */
const LEAST = 0.84;

/** So far a line may reach below the frame and still be seen whole, see Score.tsx. In pixels. */
const EDGE = 7;

/** All the bars with so many on a line, drawn once at one size. */
interface Sheet {
  perLine: number;
  written: WrittenLine[];
  drawn: Attempt;
  scale: number;
}

/** The room for the lines, and the space between them. */
interface Room {
  height: number;
  gap: number;
}

/** Some lines of a sheet that stand in the frame together, as large as they fit. */
interface View extends Attempt {
  sheet: Sheet;
  /** How many bars that are. */
  bars: number;
  scale: number;
  fits: boolean;
}

/**
 * Draws bars of an arrangement. table: an invisible element in the page, as wide as the notes will be.
 * Four bars stand on a line, or two or one when they would not fit. The notes are as large as the height allows, best
 * with everything in sight. Music that is too long for that is made larger again, and the page is turned. When the
 * player wants to see more, there are more lines or eight bars on a line, down to the size of a hymn book.
 */
export function engrave(table: HTMLElement, arrangement: Arrangement, options: WriteOptions, fit: Fit): Drawing {
  const { min, spare = 0, roomy = false } = fit;
  // What fits must not depend on how high the frame is at the moment, or the page would switch to and fro.
  const large: Room = { height: roomy ? fit.height - spare : fit.height, gap: fit.gaps[0] };
  const small: Room = { height: large.height + spare, gap: fit.gaps[1] };
  const max = Math.max(min, Math.min(fit.max, fit.width / 330));
  const adapt = (tune: TuneObject, line: WrittenLine) => finish(tune, line, arrangement.bars, options.words !== false);
  const sheetOf = (perLine: number, scale: number): Sheet => {
    const written = write(arrangement, { ...options, perLine });
    return { perLine, written, scale, drawn: attempt(table, written, perLine, fit, scale, adapt) };
  };

  let sheet = sheetOf(4, min);
  while (sheet.perLine > 1 && sheet.drawn.wide) sheet = sheetOf(sheet.perLine / 2, min);
  const all = sheet.written.flatMap((line) => line.bars).filter((bar) => bar >= 0).length;

  // The height follows the size almost exactly, so the size at which some lines fit under each other can be worked out.
  const sizeFor = ({ drawn, scale }: Sheet, count: number, { height, gap }: Room) => ((height - (count - 1) * gap) * scale) / tallest(drawn.heights, count, 0);
  /** The largest size at which so many lines fit, or the smallest size if they do not fit at any. */
  const best = (from: Sheet, count: number, smallest: number, room = large): View => {
    const { height, gap } = room;
    for (let scale = Math.max(smallest, Math.min(max, sizeFor(from, count, room))); ; ) {
      const now = attempt(table, from.written, from.perLine, fit, scale, adapt);
      const share = height / tallest(now.heights, count, gap);
      const fits = !now.wide && share >= 1;
      if (scale <= smallest || fits) {
        // Where the width keeps the notes small, more lines may fit than were asked for. A line may reach into the edge.
        let there = count;
        while (there < now.heights.length && tallest(now.heights, there + 1, gap) <= height + EDGE) there++;
        return { ...now, sheet: from, bars: Math.min(all, there * from.perLine), scale, fits };
      }
      // The width does not follow the size, so there it goes down in small steps.
      scale = Math.max(smallest, Math.min(now.wide ? scale - 0.09 : scale, share < 1 ? scale * share * 0.998 : scale));
    }
  };

  const lines = sheet.written.length;
  const inSight = !fit.lines || tallest(sheet.drawn.heights, lines, large.gap) <= large.height;
  let view = inSight ? best(sheet, lines, min) : best(sheet, Math.min(fit.lines, lines), SMALLEST);
  // One more line is worth notes that are a little smaller.
  if (!inSight && fit.lines < lines && sizeFor(sheet, fit.lines + 1, large) >= view.scale * 0.9) {
    const more = best(sheet, fit.lines + 1, view.scale * 0.9);
    if (more.fits) view = more;
  }

  // Smaller, if the player wants that. The sheets with more bars on a line are drawn only when they are needed.
  const others = new Map<number, Sheet | null>();
  const wider = (perLine: number): Sheet | null => {
    if (!others.has(perLine)) {
      const one = sheetOf(perLine, LEAST);
      others.set(perLine, one.drawn.wide ? null : one);
    }
    return others.get(perLine)!;
  };
  /** The sheets on which more bars could be seen than now, each with the fewest lines that do it. */
  const ways = function* ({ bars }: View): Generator<[Sheet, number]> {
    if (bars >= all) return;
    for (const perLine of [sheet.perLine, 4, 8].filter((n, i, list) => n >= sheet.perLine && list.indexOf(n) === i)) {
      const one = perLine === sheet.perLine ? sheet : wider(perLine);
      const count = Math.floor(bars / perLine) + 1;
      if (one && sizeFor(one, count, small) >= LEAST) yield [one, count];
    }
  };
  const next = (now: View): View | undefined => {
    const found = [...ways(now)].map(([one, count]) => best(one, count, LEAST, small)).filter((one) => one.fits);
    const largest = Math.max(...found.map((one) => one.scale));
    // Of two that are almost equally large, the one that shows more.
    return found.filter((one) => one.scale > largest * 0.92).sort((a, b) => b.bars - a.bars || b.scale - a.scale)[0];
  };
  let smaller = 0;
  for (let more; smaller < (fit.smaller ?? 0) && (more = next(view)); smaller++) view = more;
  const smallest = fit.lines === 0 || ways(view).next().done === true;
  table.replaceChildren();

  const drawing: Drawing = { lines: view.lines, notes: new Map(), lineOf: new Map(), trouble: view.trouble, smaller, smallest };
  view.sheet.written.forEach((line, i) => {
    for (const bar of line.bars) drawing.lineOf.set(bar, i);
    [line.right, line.left].forEach((hand, voice) => {
      const steps = hand.filter((step) => step.keys.length > 0);
      const drawn = view.lines[i].picture.querySelectorAll(`.abcjs-note.abcjs-v${voice}:not(.abcjs-rest)`);
      if (drawn.length !== steps.length) drawing.trouble.push(`Line ${i + 1}: ${drawn.length} notes drawn, ${steps.length} written`);
      steps.forEach((step, k) => {
        if (drawn[k]) drawing.notes.set(step, drawn[k]);
      });
    });
  });
  return drawing;
}
