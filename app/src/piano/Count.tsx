interface Props {
  /** The beat that sounds now. */
  now: number;
  beats: number;
  /** The beat on which the music begins, marked when it is not the first one. */
  entry?: number | null;
}

/** The count before the music, large enough to read from the piano. The number that sounds is dark, the others are pale. */
export function Count({ now, beats, entry }: Props) {
  return (
    <span className={`piano-count${beats > 4 ? ' p-many' : ''}`} role="img" aria-label={String(now)}>
      {Array.from({ length: beats }, (_, i) => (
        <b key={i} className={[i + 1 === now && 'p-on', i + 1 === entry && 'p-entry'].filter(Boolean).join(' ') || undefined}>{i + 1}</b>
      ))}
    </span>
  );
}
