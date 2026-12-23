// The piano in the forms of the shared app's music stand: a song as a piece with its sounds, and its notes as text for
// the library that draws them. The stand has a page and a clock of its own, so it needs nothing of the player here.
import type { TuneObject } from 'abcjs';
import { arrange, firstLevel, isChart, levelsOf, shapesOf, type Shape } from './music/arrange';
import { strikesOf } from './music/timing';
import { finish, write } from './music/written';
import type { Arrangement, Hand, Level, PianoSong } from './types';

/** What starts at one moment in one hand. */
export interface StandSound {
  /** The hand and the place in the song. The note on the page is found by it. */
  id: string;
  /** Beats from the start of bar 1, so a pickup is negative. */
  at: number;
  beats: number;
  /** From 0. The pickup is -1. */
  bar: number;
  hand: Hand;
  pitches: number[];
  /** One for each pitch, also where no number is printed. */
  fingers: (number | null)[];
  /** The note is held on from the one before: it is on the page, and nothing is struck. */
  silent?: boolean;
  /** Only heard: a part of a chord that sounds longer than the rest. It has no note of its own on the page. */
  hidden?: boolean;
}

const arranged = new WeakMap<PianoSong, Map<number, Arrangement>>();
/** A song on one of its levels. It is worked out once. */
export function onLevel(song: PianoSong, level: number): Arrangement {
  const known = arranged.get(song) ?? new Map<number, Arrangement>();
  arranged.set(song, known);
  const one = known.get(level) ?? arrange(song, Math.max(1, Math.min(5, level)) as Level);
  known.set(level, one);
  return one;
}

function soundsOf(song: PianoSong, level: number): StandSound[] {
  const { pickup, bars } = onLevel(song, level);
  const all = [...(pickup ? [{ bar: pickup, start: -pickup.beats }] : []), ...bars.map((bar, i) => ({ bar, start: i * song.beats }))];
  const placed = all.flatMap(({ bar, start }) => [...bar.right, ...bar.left].filter((step) => step.keys.length > 0).map((step) => ({ start: start + step.at, step })));
  return strikesOf(placed).flatMap(({ start: at, step, struck }): StandSound[] => {
    const { hand, bar, beats, keys, fingers } = step;
    const id = `${hand}${Math.round(at * 48)}`;
    const fingerOf = (key: number) => fingers[keys.indexOf(key)] ?? null;
    // A note that is only held on is shown and not struck. Of a chord some keys may sound longer than the others.
    if (!struck.length) return [{ id, at, beats, bar, hand, pitches: keys, fingers, silent: true }];
    const lengths = [...new Set(struck.map((one) => one.beats))];
    return lengths.map((long, i) => {
      const pitches = struck.filter((one) => one.beats === long).map((one) => one.key);
      return { id: i ? `${id}+${i}` : id, at, beats: long, bar, hand, pitches, fingers: pitches.map(fingerOf), ...(i ? { hidden: true } : {}) };
    });
  });
}

/** The sounds of which a key comes again right after them in the same hand. They have to be let go in time, see voice.ts. */
export function repeatedIn(sounds: { id: string; at: number; beats: number; hand?: Hand; pitches: number[]; silent?: boolean }[]): Set<string> {
  const again = new Set<string>();
  const last: Partial<Record<Hand, (typeof sounds)[number]>> = {};
  for (const sound of [...sounds].sort((a, b) => a.at - b.at)) {
    if (!sound.hand || sound.silent) continue;
    const before = last[sound.hand];
    if (before && sound.at - (before.at + before.beats) < 1e-6 && sound.pitches.some((key) => before.pitches.includes(key))) again.add(before.id);
    last[sound.hand] = sound;
  }
  return again;
}

/** A song as the stand shows and plays it. */
export function standPiece(song: PianoSong) {
  const levels = levelsOf(song).map(({ level, name, text }) => ({ n: level, name, text }));
  const harmony = song.chords.map((bar) => bar.split(' ').filter(Boolean));
  return {
    instrument: 'piano' as const,
    song,
    id: song.id,
    title: song.title,
    by: song.by,
    shelf: song.shelf === 'xmas' ? 'christmas' as const : song.shelf,
    beats: song.beats,
    unit: song.unit,
    tempo: song.tempo,
    bars: song.chords.length,
    lead: song.pickup.reduce((sum, note) => sum + note.beats, 0),
    harmony,
    hard: harmony.map(() => false),
    parts: Object.fromEntries((song.parts ?? []).map(({ bar, name }) => [bar - 1, name])) as Record<number, string>,
    views: [isChart(song) ? 'chords' as const : 'notes' as const],
    levels: { notes: levels, chords: levels },
    sounds: (_view: 'notes' | 'chords', level: number) => soundsOf(song, level),
  };
}

/** What there is to know about a song, in one line: its Swedish name if that is another one, who made it, its key and its time. */
export function factsOf({ title, swedish, by, key, beats, unit }: PianoSong): string {
  const [, note, sign = '', kind] = key.match(/^([A-G])([#b]?)(.*)$/) ?? [, key];
  const mode = kind === 'dor' ? 'Dorian' : kind === 'm' ? 'minor' : 'major';
  return [swedish !== title && swedish, by, `${note}${sign.replace('#', '♯').replace('b', '♭')} ${mode}`, `${beats}/${unit}`].filter(Boolean).join(' · ');
}

/** The level on which a song opens, and its tempo then. */
export const opening = (song: PianoSong) => ({ level: firstLevel(song) as number, tempo: song.learn });

/** Whether there is something to fix in a bar: a tune, and a bar in which somebody plays. */
export const canFix = (song: PianoSong, level: number, bar: number): boolean => {
  if (isChart(song)) return false;
  const { right, left } = onLevel(song, level).bars[bar];
  return [...right, ...left].some((step) => step.keys.length > 0);
};

const shapes = new WeakMap<PianoSong, Shape[][]>();
/** The keys of one chord: three for either hand, and the low one for the bass. */
export function chordKeys({ song }: { song: PianoSong }, bar: number, index: number): { left: number[]; right: number[]; deep: number } {
  const known = shapes.get(song) ?? shapesOf(song);
  shapes.set(song, known);
  return known[bar][index];
}

export interface RowOptions {
  /** The bars of the row, from 0. */
  first: number;
  last: number;
  words?: boolean;
}

/**
 * One row of written notes: the text for abcjs, and what has to be changed after it has read that text (its option
 * afterParsing). The names of the chords stand there when the left hand plays more than one note.
 */
export function rowOf(song: PianoSong, level: number, { first, last, words = true }: RowOptions): { abc: string; afterParsing: (tune: TuneObject) => TuneObject } {
  const arrangement = onLevel(song, level);
  const [line] = write(arrangement, { first, last, perLine: last - first + 1, words, chordNames: level > 2 });
  // The time stands only at the start of the song, and the double line only at its end.
  let { abc } = line;
  if (first > 0) abc = abc.replace(/^M:.*$/m, 'M:none');
  if (last < arrangement.bars.length - 1) abc = abc.replaceAll('|]', '|');
  return { abc, afterParsing: (tune) => finish(tune, line, arrangement.bars, words) };
}
