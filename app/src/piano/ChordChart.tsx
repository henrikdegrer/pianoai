// A song that has only chords: every bar is a large button with its chords.
import type { CSSProperties } from 'react';
import type { Arrangement } from './types';

interface Props {
  arrangement: Arrangement;
  label: string;
  onBar: (bar: number) => void;
  /** The chosen bars, and the bar that sounds. */
  chosen: [number, number] | null;
  here: number | null;
}

const PER_ROW = 4;

export function ChordChart({ arrangement, label, onBar, chosen, here }: Props) {
  const { bars, song } = arrangement;
  // The longest bar sets the size of the letters, so that no name runs into the next one.
  const long = Math.max(...bars.map(({ chords }) => chords.map((chord) => chord.name).join('  ').length));
  const partAt = new Map((song.parts ?? []).map(({ bar, name }) => [bar - 1, name]));
  return (
    <div className="piano-chart" role="group" aria-label={label} style={{ '--rows': Math.ceil(bars.length / PER_ROW), '--long': long } as CSSProperties}>
      <div>
        {bars.map(({ chords }, bar) => (
          <button
            type="button"
            key={bar}
            className={here === bar ? 'p-here' : undefined}
            aria-label={`Bar ${bar + 1}, ${chords.map((chord) => chord.name).join(' ')}`}
            aria-pressed={Boolean(chosen && bar >= chosen[0] && bar <= chosen[1])}
            onClick={() => onBar(bar)}
          >
            {(bar % PER_ROW === 0 || partAt.has(bar)) && <small>{[bar + 1, partAt.get(bar)].filter(Boolean).join(' ')}</small>}
            {chords.map(({ at, name }) => <span key={at}>{name}</span>)}
          </button>
        ))}
      </div>
    </div>
  );
}
