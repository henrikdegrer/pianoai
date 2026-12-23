// What an app needs from the piano.
import './piano.css';

// The player as it is, in a plain layout.
export { PianoPlayer } from './PianoPlayer';

// Its pieces, for a layout of the app's own.
export { usePianoPlayer, type PianoPlayerState, type PlayerOptions, type PlayerSettings } from './usePianoPlayer';
export { Score, type ScoreHandle } from './Score';
export { ChordChart } from './ChordChart';
export { ChordKeys, StartKeys } from './SongKeys';
export { Keyboard, type LitKey } from './Keyboard';
export { Count } from './Count';
export { FixBar } from './FixBar';
export { TEMPO, beatName, entryOf } from './music/timing';

export { hasLeftHand, isChart, levelsOf } from './music/arrange';
export { loadPiano } from './sound';
export { pianoSong, pianoSongs } from './songs';
export type { Arrangement, Hand, Level, PianoSong } from './types';
