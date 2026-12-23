// "Fix a bar" on the music stand of the shared app: the same page as in the player, in the look of the stand (stand.css).
import { FixBar } from './FixBar';
import { useScreenOn } from './host';
import { onLevel } from './stand';
import type { PianoSong } from './types';
import './piano.css';
import './stand.css';

interface Props {
  song: PianoSong;
  /** What is on the stand: the level, the bar that is marked, from 0, and the tempo. */
  level: number;
  bar: number;
  tempo: number;
  onClose: () => void;
}

export function FixStand({ song, level, bar, tempo, onClose }: Props) {
  useScreenOn(true);
  return <div className="p-stand"><FixBar arrangement={onLevel(song, level)} bar={bar} tempo={Math.min(tempo, song.tempo)} onClose={onClose} /></div>;
}
