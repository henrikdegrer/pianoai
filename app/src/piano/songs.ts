// The songs that come with the app. The file is made by tools/songs/build.mjs.
import data from './data/songs.json';
import type { PianoSong } from './types';

export const pianoSongs = data as unknown as PianoSong[];

export const pianoSong = (id: string) => pianoSongs.find((song) => song.id === id);
