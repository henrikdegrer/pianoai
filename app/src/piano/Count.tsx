import type { Counted } from './playing';

/** The count before the music, large enough to read from the piano. The number that sounds is dark, the others are pale. */
export function Count({ count: { now, entry }, beats }: { count: Counted; beats: number }) {
  // "and" is said between two beats, and only shown when the music begins there.
  const between = entry !== null && !Number.isInteger(entry) ? Math.floor(entry) : null;
  const look = (on: boolean, marked: boolean) => [on && 'p-on', marked && 'p-entry'].filter(Boolean).join(' ') || undefined;
  return (
    <span className={`piano-count${beats > 4 ? ' p-many' : ''}`} role="img" aria-label={Number.isInteger(now) ? String(now) : 'and'}>
      {Array.from({ length: beats }, (_, i) => i + 1).flatMap((n) => [
        <b key={n} className={look(n === now, n === entry)}>{n}</b>,
        n === between && <b key="and" className={look(now === entry, true)}><small>and</small></b>,
      ])}
    </span>
  );
}
