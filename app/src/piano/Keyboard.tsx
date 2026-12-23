// A drawing of the keyboard. Colour means a hand: blue is the right one, orange the left one.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { isBlack, keyName, whiteKeys } from './music/keys';
import type { Hand } from './types';

export interface LitKey {
  hand: Hand;
  /** Stands on the key. */
  finger?: number | null;
}

interface Props {
  /** The first and the last white key. */
  from: number;
  to: number;
  label: string;
  lit?: ReadonlyMap<number, LitKey>;
  /** White keys that show their name. */
  names?: number[] | 'all';
  /** How high the keys are, when a white key is 100 wide. */
  tall?: number;
  /** Lets the keys be played with a finger. */
  onKey?: (key: number) => void;
}

const WHITE = 100;
const BLACK = 58;
/** Black keys do not stand exactly between two white ones. */
const SHIFT: Record<number, number> = { 1: -6, 6: -6, 3: 6, 10: 6 };

export function Keyboard({ from, to, label, lit, names = [60], tall = 460, onKey }: Props) {
  const [pressed, setPressed] = useState<number | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const press = (event: PointerEvent<SVGSVGElement>) => {
    const key = (event.target as Element).closest<SVGGElement>('[data-key]')?.dataset.key;
    if (!onKey || key === undefined) return;
    event.preventDefault();
    setPressed(Number(key));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPressed(null), 260);
    onKey(Number(key));
  };

  const keys = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const blackHeight = tall * 0.62;
  const draw = (key: number) => {
    const x = whiteKeys(from, key - 1) * WHITE;
    const on = lit?.get(key) ?? (pressed === key ? { hand: 'r' as const, finger: null } : undefined);
    const look = `${isBlack(key) ? 'piano-black' : 'piano-white'}${on ? ` p-on p-${on.hand}` : ''}`;
    if (isBlack(key)) {
      const left = x - BLACK / 2 + (SHIFT[key % 12] ?? 0);
      return (
        <g className={look} key={key} data-key={key}>
          <rect x={left} y={0} width={BLACK} height={blackHeight} rx={6} />
          <rect className="p-shine" x={left + 8} y={0} width={BLACK - 16} height={blackHeight - 20} rx={5} />
          {on?.finger && <Finger x={left + BLACK / 2} y={blackHeight - 44} r={23} n={on.finger} />}
        </g>
      );
    }
    return (
      <g className={look} key={key} data-key={key}>
        <rect x={x + 1.5} y={0} width={WHITE - 3} height={tall - 4} rx={9} />
        {on?.finger ? <Finger x={x + WHITE / 2} y={tall - 58} r={31} n={on.finger} /> : (names === 'all' || names.includes(key)) && <text className="p-name" x={x + WHITE / 2} y={tall - 34}>{keyName(key)}</text>}
      </g>
    );
  };

  const width = whiteKeys(from, to) * WHITE;
  return (
    <svg className={`piano-keys${onKey ? ' p-tap' : ''}`} viewBox={`0 0 ${width} ${tall}`} role="img" aria-label={label} onPointerDown={onKey && press}>
      {keys.filter((key) => !isBlack(key)).map(draw)}
      {keys.filter(isBlack).map(draw)}
      <rect className="p-felt" x={0} y={0} width={width} height={12} />
    </svg>
  );
}

function Finger({ x, y, r, n }: { x: number; y: number; r: number; n: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={r} />
      <text x={x} y={y + r / 2}>{n}</text>
    </>
  );
}
