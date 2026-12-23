import { describe, expect, test } from 'vitest';
import { pianoSongs } from '../src/piano';
import { arrange, isChart } from '../src/piano/music/arrange';
import { musicOf } from '../src/piano/music/timing';
import { canFix, chordKeys, factsOf, repeatedIn, rowOf, standPiece } from '../src/piano/stand';
import type { Level } from '../src/piano/types';

const LEVELS: Level[] = [1, 2, 3, 4, 5];
const song = (id: string) => pianoSongs.find((one) => one.id === id)!;

describe('a song on the music stand', () => {
  test.each(pianoSongs)('$title: the stand plays what the player plays', (one) => {
    const piece = standPiece(one);
    expect(piece.bars).toBe(piece.harmony.length);
    for (const level of LEVELS) {
      const { notes, barLine } = musicOf(arrange(one, level));
      const wanted = notes.map(({ start, step }) => `${(start - barLine).toFixed(3)} ${step.hand} ${step.keys} ${step.beats}`).sort();
      const sounds = piece.sounds(piece.views[0], level);
      expect(sounds.map((sound) => `${sound.at.toFixed(3)} ${sound.hand} ${sound.pitches} ${sound.beats}`).sort()).toEqual(wanted);
      expect(new Set(sounds.map((sound) => sound.id)).size).toBe(sounds.length);
      for (const { at, bar, pitches, fingers } of sounds) {
        expect(fingers).toHaveLength(pitches.length);
        if (bar < 0) expect(at).toBeLessThan(0);
        else expect(Math.floor(at / one.beats + 1e-6)).toBe(bar);
      }
    }
  });

  test.each(pianoSongs.filter((one) => !isChart(one)))('$title: a row has a note for every sound', (one) => {
    const piece = standPiece(one);
    for (const level of LEVELS) {
      const sounds = piece.sounds('notes', level);
      for (let first = 0; first < piece.bars; first += 4) {
        const last = Math.min(piece.bars, first + 4) - 1;
        const { abc } = rowOf(one, level, { first, last });
        const [right, left = ''] = ['R', 'L'].map((voice) => abc.match(new RegExp(`^\\[V:${voice}\\] (.*)$`, 'm'))?.[1]);
        const written = (line = '') => line.replace(/"[^"]*"|![1-5]!/g, '').match(/\[[^\]]+\]|[A-Ga-g]/g)?.length ?? 0;
        const inRow = sounds.filter(({ bar }) => (bar >= first && bar <= last) || (first === 0 && bar < 0));
        expect(written(right)).toBe(inRow.filter(({ hand }) => hand === 'r').length);
        expect(written(left)).toBe(inRow.filter(({ hand }) => hand === 'l').length);
        // The time stands only at the start of the song, and the double line only at its end.
        expect(abc.includes('M:none')).toBe(first > 0);
        expect(abc.includes('|]')).toBe(last === piece.bars - 1);
      }
    }
  });

  test('the names of the chords stand only where the left hand needs them', () => {
    expect(rowOf(song('jb'), 2, { first: 0, last: 3 }).abc).not.toContain('"C"');
    expect(rowOf(song('jb'), 3, { first: 0, last: 3 }).abc).toContain('"C"');
  });

  test('every chord of a chart has its keys', () => {
    for (const one of pianoSongs.filter(isChart)) {
      standPiece(one).harmony.forEach((chords, bar) => chords.forEach((_, i) => {
        const { left, right, deep } = chordKeys({ song: one }, bar, i);
        expect([left.length, right.length]).toEqual([3, 3]);
        expect(deep).toBeLessThan(48);
      }));
    }
  });

  test('a key that comes again at once is let go in time', () => {
    const at = (id: string, start: number, beats: number, pitches: number[], hand: 'l' | 'r' = 'r') => ({ id, at: start, beats, pitches, hand });
    expect([...repeatedIn([at('a', 0, 1, [60]), at('b', 1, 1, [60]), at('c', 2, 1, [62]), at('d', 4, 1, [62])])]).toEqual(['a']);
    // The other hand does not count.
    expect([...repeatedIn([at('a', 0, 1, [60]), at('b', 1, 1, [60], 'l')])]).toEqual([]);
    expect([...repeatedIn([at('a', 0, 2, [48, 55], 'l'), at('b', 2, 2, [53, 55], 'l')])]).toEqual(['a']);
  });

  test('only a bar with music can be fixed', () => {
    expect(canFix(song('sn'), 4, 0)).toBe(true);
    expect(canFix(song('sn'), 4, 23)).toBe(false);
    expect(canFix(song('wc'), 3, 0)).toBe(false);
  });
});

test('what there is to know about a song fits in one line', () => {
  expect(factsOf({ ...song('jb'), swedish: 'Bjällerklang' })).toMatch(/^Bjällerklang · .+ · C major · 4\/4$/);
  expect(factsOf(song('nt'))).toBe('Emmy Köhler, 1898 · C major · 4/4');
  for (const [key, text] of [['Bb', 'B♭ major'], ['F#m', 'F♯ minor'], ['Ddor', 'D Dorian'], ['Am', 'A minor'], ['B', 'B major']]) expect(factsOf({ ...song('jb'), key })).toContain(` · ${text} · `);
});
