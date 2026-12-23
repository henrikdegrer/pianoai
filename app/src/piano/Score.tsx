// The written notes. They fill their frame with whole lines, show what sounds, and turn the page by themselves.
import { useCallback, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { engrave, type Drawing } from './engrave';
import { useLatest } from './hooks';
import { plays } from './music/arrange';
import { wordsReady } from './typeface';
import type { Arrangement, Hand, Step } from './types';

export interface ScoreHandle {
  /**
   * Says what starts now and what comes after it. Lights the notes of the hands that are shown, and turns the page while
   * the last note of a line still sounds.
   */
  sounding(now: Step[], next: Step | null, shown: Record<Hand, boolean>): void;
  /** Puts the lights of one hand out, or all of them. */
  dark(hand?: Hand): void;
  /** Brings a bar into view, with a whole line below it. */
  show(bar: number): void;
  /** Brings the first line that does not fit to the top. */
  more(): void;
}

interface Props {
  arrangement: Arrangement;
  /** What the picture is, for a screen reader. */
  label: string;
  first?: number;
  last?: number;
  words?: boolean;
  chordNames?: boolean;
  pickup?: boolean;
  /** The beat of the first bar where the player begins. */
  begins?: number;
  /** The largest and smallest size of the notes, and how many whole lines have to fit. 0: all of them. */
  max?: number;
  min?: number;
  lines?: number;
  /** So many steps smaller, to see more bars at once. */
  smaller?: number;
  /** The frame is so many pixels higher when the notes are smaller, and whether it is that high now. */
  spare?: number;
  roomy?: boolean;
  /** Notes that wait turn pale, and stay in their place. */
  pale?: (step: Step) => boolean;
  /** Makes every bar a button. */
  onBar?: (bar: number) => void;
  /** The chosen bars, and the bar that sounds. */
  chosen?: [number, number] | null;
  here?: number | null;
  /** A bar is asked for, so every bar shows that it can be tapped. */
  picking?: boolean;
  /** Says whether there is more music below. */
  onMore?: (more: boolean) => void;
  /** Says at which step the notes are drawn, which can be fewer than was asked for, and whether it is the smallest. */
  onSize?: (size: { smaller: number; smallest: boolean }) => void;
  /** The bar that is in sight at first. */
  opensAt?: number;
  ref?: Ref<ScoreHandle>;
}

/** Whether a line of notes stands whole in its frame. */
const wholeLine = (line: HTMLElement, frame: HTMLElement) =>
  line.offsetTop >= frame.scrollTop - 2 && line.offsetTop + line.offsetHeight <= frame.scrollTop + frame.clientHeight + 2;

export function Score(props: Props) {
  const { arrangement, label, first, last, words, chordNames, pickup, begins, max = 1.95, min = 1.3, lines = 2, smaller = 0, spare = 0, roomy = false, pale, onBar, chosen, here, picking, onMore, onSize, opensAt = 0, ref } = props;
  const frame = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const [below, setBelow] = useState(0);
  /** Two staves on every line, so the lines may stand a little closer. */
  const two = plays(arrangement, 'l');
  const latest = useLatest({ onMore, onSize });
  /** The first bar in sight. Notes that are drawn again, for another level or window, open there. */
  const place = useRef(opensAt);

  /** The room for the notes. Measured before the first paint, so nothing jumps. */
  const measure = useCallback(() => {
    const element = frame.current!;
    const style = getComputedStyle(element);
    const width = Math.floor(element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
    const height = Math.floor(element.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom));
    setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    return { width, height };
  }, []);
  useLayoutEffect(() => {
    measure();
    // Drawn again before the changed frame is painted, so that no notes are seen in the wrong place.
    const observer = new ResizeObserver(() => flushSync(measure));
    observer.observe(frame.current!);
    void wordsReady.then(() => setReady(true));
    return () => observer.disconnect();
  }, [measure]);

  useLayoutEffect(() => {
    if (!ready) return;
    // The frame may have changed together with what is drawn. Then it is drawn once, in the new frame.
    const { width, height } = measure();
    if (width !== size.width || height !== size.height || width < 40 || height < 40) return;
    const next = engrave(table.current!, arrangement, { first, last, words, chordNames, pickup, begins }, { width, height, gaps: two ? [20, 12] : [22, 12], max, min, lines, smaller, spare, roomy });
    if (next.trouble.length) console.warn(`${label}: ${next.trouble.join('; ')}`);
    setDrawing(next);
    latest.current.onSize?.({ smaller: next.smaller, smallest: next.smallest });
  }, [arrangement, label, first, last, words, chordNames, pickup, begins, size, ready, two, max, min, lines, smaller, spare, roomy, latest, measure]);

  /** Hides a line that is only partly in the frame, and says whether there is more below. */
  const trim = useCallback(() => {
    const view = frame.current;
    if (!view || !page.current) return;
    const all = [...page.current.children] as HTMLElement[];
    const top = all.findIndex((line) => wholeLine(line, view));
    for (const line of all) line.classList.toggle('p-cut', top >= 0 && !wholeLine(line, view));
    latest.current.onMore?.(all.some((line) => line.offsetTop + line.offsetHeight > view.scrollTop + view.clientHeight + 2));
  }, [latest]);

  // Room is left below the last line, so that the page can be turned to the end with a whole line at the top.
  useLayoutEffect(() => {
    const view = frame.current!;
    const all = [...page.current!.children] as HTMLElement[];
    const end = all.at(-1);
    let room = 0;
    if (end) {
      const bottom = end.offsetTop + end.offsetHeight;
      const tail = all.find((line) => bottom - line.offsetTop <= size.height);
      if (bottom - all[0].offsetTop > size.height && tail) room = Math.max(0, size.height - (bottom - tail.offsetTop));
    }
    setBelow(room);
  }, [drawing, size.height]);

  useLayoutEffect(() => {
    if (!drawing || !pale) return;
    for (const [step, note] of drawing.notes) (note as SVGElement).style.opacity = pale(step) ? '0.2' : '';
  }, [drawing, pale]);

  const turnTo = useCallback((line: HTMLElement | undefined, atOnce = false) => {
    const view = frame.current;
    if (!view || !line) return;
    const calm = atOnce || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    view.scrollTo({ top: line.offsetTop - parseFloat(getComputedStyle(view).paddingTop), behavior: calm ? 'instant' : 'smooth' });
  }, []);

  const lastChosen = chosen?.[1];
  const show = useCallback((bar: number, atOnce = false) => {
    const view = frame.current;
    const at = drawing?.lineOf.get(bar);
    if (!view || at === undefined || view.scrollHeight <= view.clientHeight + 4) return;
    const all = [...page.current!.children] as HTMLElement[];
    // The player always sees what comes next: a line without a whole line below it moves to the top. When chosen bars go
    // round, nothing comes after their last line.
    const end = lastChosen === undefined ? all.length - 1 : drawing?.lineOf.get(lastChosen) ?? at;
    if (wholeLine(all[at], view) && wholeLine(all[Math.max(at, Math.min(at + 1, end))], view)) return;
    turnTo(all[at], atOnce);
  }, [drawing, turnTo, lastChosen]);

  // New notes open at the top, or where the player was.
  const newest = useLatest(show);
  useLayoutEffect(() => {
    const view = frame.current!;
    const bar = place.current;
    view.scrollTop = 0;
    newest.current(bar, true);
    trim();
    // A page turn that was still running moves the new page a little in the next frames. It is put back.
    const top = view.scrollTop;
    let looks = 4;
    let frameId = requestAnimationFrame(function again() {
      if (view.scrollTop !== top) view.scrollTop = top;
      if (--looks) frameId = requestAnimationFrame(again);
    });
    return () => cancelAnimationFrame(frameId);
  }, [drawing, newest, trim, below]);
  const scrolled = () => {
    trim();
    const view = frame.current!;
    const top = ([...page.current!.children] as HTMLElement[]).findIndex((line) => wholeLine(line, view));
    if (top >= 0) place.current = drawing?.lines[top].bars[0]?.bar ?? 0;
  };

  /** What is lit now in each hand. */
  const lit = useRef<Record<Hand, Step | null>>({ r: null, l: null });
  const light = useCallback((hand: Hand, on: boolean) => {
    const step = lit.current[hand];
    const note = step && drawing?.notes.get(step);
    note?.classList.toggle('p-now', on);
    note?.classList.toggle('p-left', on && hand === 'l');
  }, [drawing]);
  const dark = useCallback((hand?: Hand) => {
    for (const one of hand ? [hand] : (['r', 'l'] as const)) {
      light(one, false);
      lit.current[one] = null;
    }
  }, [light]);
  // Notes that are drawn again while they sound are lit again.
  useLayoutEffect(() => {
    light('r', true);
    light('l', true);
  }, [light]);

  useImperativeHandle(ref, () => ({
    dark,
    show,
    sounding(now, next, shown) {
      if (!drawing || !now.length) return;
      for (const step of now) {
        dark(step.hand);
        if (!shown[step.hand]) continue;
        lit.current[step.hand] = step;
        light(step.hand, true);
      }
      const { bar } = now[0];
      show(next && drawing.lineOf.get(next.bar) !== drawing.lineOf.get(bar) ? next.bar : bar);
    },
    more() {
      const view = frame.current!;
      const all = [...page.current!.children] as HTMLElement[];
      turnTo(all.find((line) => line.offsetTop + line.offsetHeight > view.scrollTop + view.clientHeight + 2));
    },
  }), [dark, drawing, light, show, turnTo]);

  const inChoice = (bar: number) => Boolean(chosen && bar >= chosen[0] && bar <= chosen[1]);
  return (
    <div className="piano-score" ref={frame} onScroll={scrolled}>
      <div className="piano-table piano-notes" ref={table} style={{ width: size.width }} aria-hidden="true" />
      <div className={`piano-page${typeof here === 'number' ? ' p-playing' : ''}`} ref={page} role={onBar ? 'group' : 'img'} aria-label={label} style={{ gap: drawing?.smaller ? 12 : two ? 20 : 22, paddingBottom: below }}>
        {drawing?.lines.map((line, i) => (
          <div className="piano-line" key={i}>
            <Picture of={line.picture} />
            {line.bars.map(({ bar, left, width }) => {
              const box = { left: `${left}%`, width: `${width}%` };
              const look = `piano-bar${here === bar ? ' p-here' : ''}${picking ? ' p-pick' : ''}`;
              return onBar
                ? <button type="button" key={bar} className={look} style={box} aria-label={`Bar ${bar + 1}`} aria-pressed={inChoice(bar)} onClick={() => onBar(bar)}>{picking && <small>{bar + 1}</small>}</button>
                : <span key={bar} className={look} style={box} />;
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Puts a finished drawing on the page. */
function Picture({ of }: { of: SVGSVGElement }) {
  const place = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    place.current!.replaceChildren(of);
  }, [of]);
  return <div className="piano-notes" ref={place} />;
}
