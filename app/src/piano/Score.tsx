// The written notes. They fill their frame with whole lines, show what sounds, and turn the page by themselves.
import { useCallback, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { engrave, wordsReady, type Drawing } from './engrave';
import { useLatest } from './hooks';
import { hasLeftHand } from './music/arrange';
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
  /** The bar that is in sight at first. */
  opensAt?: number;
  ref?: Ref<ScoreHandle>;
}

/** Whether a line of notes stands whole in its frame. */
const wholeLine = (line: HTMLElement, frame: HTMLElement) =>
  line.offsetTop >= frame.scrollTop - 2 && line.offsetTop + line.offsetHeight <= frame.scrollTop + frame.clientHeight + 2;

export function Score(props: Props) {
  const { arrangement, label, first, last, words, chordNames, pickup, begins, max = 1.95, min = 1.3, lines = 2, pale, onBar, chosen, here, picking, onMore, opensAt = 0, ref } = props;
  const frame = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const [below, setBelow] = useState(0);
  const gap = hasLeftHand(arrangement) ? 20 : 22;
  const latest = useLatest(onMore);
  /** The first bar in sight. Notes that are drawn again, for another level or window, open there. */
  const place = useRef(opensAt);

  // Measured before the first paint, so nothing jumps.
  useLayoutEffect(() => {
    const element = frame.current!;
    const measure = () => {
      const style = getComputedStyle(element);
      const width = Math.floor(element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
      const height = Math.floor(element.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom));
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    // Drawn again before the changed frame is painted, so that no notes are seen in the wrong place.
    const observer = new ResizeObserver(() => flushSync(measure));
    observer.observe(element);
    void wordsReady.then(() => setReady(true));
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!ready || size.width < 40 || size.height < 40) return;
    const next = engrave(table.current!, arrangement, { first, last, words, chordNames, pickup, begins }, { ...size, gap, max, min, lines });
    if (next.trouble.length) console.warn(`${label}: ${next.trouble.join('; ')}`);
    setDrawing(next);
  }, [arrangement, label, first, last, words, chordNames, pickup, begins, size, ready, gap, max, min, lines]);

  /** Hides a line that is only partly in the frame, and says whether there is more below. */
  const trim = useCallback(() => {
    const view = frame.current;
    if (!view || !page.current) return;
    const all = [...page.current.children] as HTMLElement[];
    const top = all.findIndex((line) => wholeLine(line, view));
    for (const line of all) line.classList.toggle('p-cut', top >= 0 && !wholeLine(line, view));
    latest.current?.(all.some((line) => line.offsetTop + line.offsetHeight > view.scrollTop + view.clientHeight + 2));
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

  const show = useCallback((bar: number, atOnce = false) => {
    const view = frame.current;
    const at = drawing?.lineOf.get(bar);
    if (!view || at === undefined || view.scrollHeight <= view.clientHeight + 4) return;
    const all = [...page.current!.children] as HTMLElement[];
    // The player always sees what comes next: a line without a whole line below it moves to the top.
    if (wholeLine(all[at], view) && wholeLine(all[at + 1] ?? all[at], view)) return;
    turnTo(all[at], atOnce);
  }, [drawing, turnTo]);

  // New notes open at the top, or where the player was.
  useLayoutEffect(() => {
    const bar = place.current;
    frame.current!.scrollTop = 0;
    show(bar, true);
    trim();
  }, [show, trim, below]);
  const scrolled = () => {
    trim();
    const view = frame.current!;
    const top = ([...page.current!.children] as HTMLElement[]).findIndex((line) => wholeLine(line, view));
    if (top >= 0) place.current = drawing?.lines[top].bars[0]?.bar ?? 0;
  };

  const lit = useRef<Record<Hand, Element | null>>({ r: null, l: null });
  const dark = useCallback((hand?: Hand) => {
    for (const h of hand ? [hand] : (['r', 'l'] as const)) {
      lit.current[h]?.classList.remove('p-now', 'p-left');
      lit.current[h] = null;
    }
  }, []);

  useImperativeHandle(ref, () => ({
    dark,
    show,
    sounding(now, next, shown) {
      if (!drawing || !now.length) return;
      for (const step of now) {
        dark(step.hand);
        const note = shown[step.hand] ? drawing.notes.get(step) : undefined;
        if (!note) continue;
        note.classList.add('p-now');
        note.classList.toggle('p-left', step.hand === 'l');
        lit.current[step.hand] = note;
      }
      const { bar } = now[0];
      show(next && drawing.lineOf.get(next.bar) !== drawing.lineOf.get(bar) ? next.bar : bar);
    },
    more() {
      const view = frame.current!;
      const all = [...page.current!.children] as HTMLElement[];
      turnTo(all.find((line) => line.offsetTop + line.offsetHeight > view.scrollTop + view.clientHeight + 2));
    },
  }), [dark, drawing, show, turnTo]);

  const inChoice = (bar: number) => Boolean(chosen && bar >= chosen[0] && bar <= chosen[1]);
  return (
    <div className="piano-score" ref={frame} onScroll={scrolled}>
      <div className="piano-table piano-notes" ref={table} style={{ width: size.width }} aria-hidden="true" />
      <div className="piano-page" ref={page} role={onBar ? 'group' : 'img'} aria-label={label} style={{ gap, paddingBottom: below }}>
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
