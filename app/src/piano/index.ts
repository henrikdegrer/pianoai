// The songs and what is known about them. This is small, so an app can load it at the start, for its list of songs.
// What draws and plays them is in player.ts.
export { isChart, levelsOf } from './music/arrange';
export { pianoSong, pianoSongs } from './songs';
export type { Hand, Level, PianoSong } from './types';
export type { PlayerSettings } from './usePianoPlayer';
