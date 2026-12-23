// One row of written notes for the music stand of the shared app, in the size that the stand asks for. It finds the note
// on the page for every sound, and where every moment and every bar stands.
import { renderAbc } from 'abcjs';
import { rowOf } from './stand';
import { WORDS } from './typeface';
import type { PianoSong } from './types';

export interface Drawn {
  height: number;
  /** Words run into each other, or the notes are wider than the row. */
  crowded: boolean;
  /** The note on the page for each sound. */
  signs: Map<string, Element>;
  /** Where each moment stands, in pixels from the left edge. */
  places: { at: number; x: number }[];
  /** The left edge and the width of every bar. The pickup is bar -1. */
  bars: { bar: number; x: number; width: number }[];
}

/** What the drawing has to know of the sounds. */
interface Sounding {
  id: string;
  at: number;
  bar: number;
  hand?: 'l' | 'r';
  /** Not on the page, see stand.ts. */
  hidden?: boolean;
}

/** The size of a finger number, before the row is enlarged. */
const NUMBER = 13;

/** The numbers of the left hand stand close together over the notes. abcjs sets them far apart, which makes a row high. */
function group(host: Element) {
  for (const note of host.querySelectorAll('.abcjs-note.abcjs-v1')) {
    const numbers = [...note.querySelectorAll<SVGTextElement>('.abcjs-annotation')].map((el) => ({ el, y: Number(el.getAttribute('y')) })).sort((a, b) => b.y - a.y);
    const parts = [...note.querySelectorAll<SVGGraphicsElement>('.abcjs-notehead, .abcjs-stem')];
    if (!numbers.length || !parts.length) continue;
    let y = Math.min(numbers[0].y, Math.min(...parts.map((el) => el.getBBox().y)) - NUMBER * 0.35);
    for (const { el } of numbers) {
      el.setAttribute('y', y.toFixed(1));
      y -= NUMBER * 1.1;
    }
  }
}

/** Two words are closer than a few pixels. Measured in the drawing itself, because the page may stand back at the moment. */
function touching(svg: SVGSVGElement, scale: number): boolean {
  const words = [...svg.querySelectorAll<SVGGraphicsElement>('.abcjs-lyric')].map((word) => word.getBBox()).filter((box) => box.width > 0);
  return words.some((word, i) => i > 0 && word.x > words[i - 1].x && (word.x - words[i - 1].x - words[i - 1].width) * scale < 5);
}

/** Draws bars from..to on one line that is `width` pixels wide. At scale 1 the staff is 31 pixels high. */
export function drawStaff(host: HTMLElement, { song, title, bars: count, lead }: { song: PianoSong; title: string; bars: number; lead: number }, level: number, sounds: Sounding[], from: number, to: number, { width, scale, words = true }: { width: number; scale: number; words?: boolean }): Drawn {
  const { abc, afterParsing } = rowOf(song, level, { first: from, last: to, words });
  renderAbc(host, abc, {
    afterParsing,
    add_classes: true,
    staffwidth: width - 3,
    scale,
    paddingleft: 0,
    paddingright: 0,
    paddingtop: 0,
    paddingbottom: 0,
    foregroundColor: 'currentColor',
    format: { vocalfont: `"${WORDS}" 13`, gchordfont: '"Space Grotesk" 15 bold', annotationfont: 'Inter 10 bold', stretchlast: 1 },
  });
  group(host);
  const svg = host.querySelector('svg')!;
  const ink = svg.getBBox();
  // abcjs enlarges with a transform, which leaves the layout box small. Here the drawing is enlarged by its viewBox instead.
  svg.removeAttribute('style');
  svg.classList.add('p-staff');
  const height = Math.ceil((ink.height + 6) * scale);
  svg.setAttribute('viewBox', `0 ${(ink.y - 3).toFixed(1)} ${(width / scale).toFixed(1)} ${(ink.height + 6).toFixed(1)}`);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${title}, bars ${from + 1} to ${to + 1}`);
  // Where words nearly touch, all of them are first set a little narrower.
  const tight = touching(svg, scale);
  if (tight) svg.classList.add('p-tight');
  const full = (ink.x + ink.width) * scale > width + 2 || (tight && touching(svg, scale));

  const frame = svg.getBoundingClientRect();
  const signs = new Map<string, Element>();
  const places: Drawn['places'] = [];
  const here = sounds.filter((sound) => !sound.hidden && ((sound.bar >= from && sound.bar <= to) || (from === 0 && sound.bar === -1)));
  for (const [hand, voice] of [['r', 0], ['l', 1]] as const) {
    const drawn = host.querySelectorAll(`.abcjs-note.abcjs-v${voice}`);
    here.filter((sound) => sound.hand === hand).forEach((sound, i) => {
      const sign = drawn[i];
      if (!sign) return;
      signs.set(sound.id, sign);
      const head = (sign.querySelector('.abcjs-notehead') ?? sign).getBoundingClientRect();
      places.push({ at: sound.at, x: head.left - frame.left + head.width / 2 });
    });
  }
  places.sort((a, b) => a.at - b.at);

  // Each staff has a bar line of its own at the same place, and the last one is drawn double.
  const lines = [...new Set([...host.querySelectorAll('.abcjs-bar')].map((bar) => Math.round(bar.getBoundingClientRect().left - frame.left)))].sort((a, b) => a - b).filter((x, i, all) => i === 0 || x - all[i - 1] > 12);
  const bars: Drawn['bars'] = [];
  const first = from - (from === 0 && lead > 0 ? 1 : 0);
  let left = 0;
  lines.forEach((x, i) => {
    if (first + i <= Math.min(to, count - 1)) bars.push({ bar: first + i, x: left, width: x - left });
    left = x;
  });
  return { height, crowded: full, signs, places, bars };
}
