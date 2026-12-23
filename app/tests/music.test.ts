import { describe, expect, test } from 'vitest';
import { arrange, isChart, levelsOf, plays, rightHandOnly } from '../src/piano/music/arrange';
import { closeShape, leftFingers, readChord, rightFingers, twoOf } from '../src/piano/music/chords';
import { keyName, recordingFor, staffPlace, whiteKeys } from '../src/piano/music/keys';
import { countFrom, musicOf } from '../src/piano/music/timing';
import { write } from '../src/piano/music/written';
import { pianoSong, pianoSongs } from '../src/piano/songs';
import type { PianoSong } from '../src/piano/types';

const song = (id: string) => pianoSong(id)!;
const made = (over: Partial<PianoSong>): PianoSong => ({
  id: 'x', title: 'X', by: '', shelf: 'mine', stage: 1, beats: 4, unit: 4, tempo: 80, learn: 72, key: 'C', chords: ['C'], pickup: [], tune: [[{ keys: [60], beats: 4, fingers: [1] }]], ...over,
});
const row = (abc: string, start: string) => abc.split('\n').find((line) => line.startsWith(start));

describe('keys', () => {
  test('names, white keys and places on the staff', () => {
    expect(keyName(60)).toBe('C');
    expect(keyName(66)).toBe('F♯');
    expect(whiteKeys(60, 72)).toBe(8);
    expect(staffPlace(61, false)).toBe(staffPlace(60, false));
    expect(staffPlace(61, true)).toBe(staffPlace(62, true));
  });
});

test('every key is played from the nearest recording, in tune', () => {
  const recorded = [36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84];
  expect(recordingFor(60, recorded)).toEqual({ from: 60, speed: 1 });
  expect(recordingFor(61, recorded).from).toBe(60);
  expect(recordingFor(61, recorded).speed).toBeCloseTo(1.0595, 4); // a semitone higher runs faster
  expect(recordingFor(62, recorded).from).toBe(63);
  expect(recordingFor(62, recorded).speed).toBeCloseTo(0.9439, 4);
  for (let key = 35; key <= 85; key++) expect(Math.abs(recordingFor(key, recorded).from - key)).toBeLessThanOrEqual(1);
});

describe('chords', () => {
  test('reads the names in the songs, and refuses others', () => {
    expect(readChord('F#m').notes).toEqual([6, 9, 1]);
    expect(readChord('Bb').root).toBe(10);
    expect(() => readChord('H7')).toThrow();
    expect(() => readChord('Cdim9')).toThrow();
  });

  test('the first three chords lie under one hand', () => {
    const c = closeShape(readChord('C'), [48, 52, 55], 46, 59);
    const g7 = closeShape(readChord('G7'), c, 46, 59);
    const f = closeShape(readChord('F'), c, 46, 59);
    expect(c).toEqual([48, 52, 55]);
    expect(g7).toEqual([47, 53, 55]);
    expect(f).toEqual([48, 53, 57]);
    expect([c, g7, f].map(leftFingers)).toEqual([[5, 3, 1], [5, 2, 1], [5, 2, 1]]);
    expect(twoOf(c, readChord('C')).map((i) => c[i])).toEqual([48, 55]);
    expect(twoOf(g7, readChord('G7')).map((i) => g7[i])).toEqual([53, 55]);
    expect(twoOf(f, readChord('F')).map((i) => f[i])).toEqual([53, 57]);
  });

  test('the right hand fingers a chord by its gaps', () => {
    expect(rightFingers([60, 64, 67])).toEqual([1, 3, 5]);
    expect(rightFingers([64, 67, 72])).toEqual([1, 2, 5]);
    expect(rightFingers([59, 65, 67])).toEqual([1, 4, 5]);
    expect(rightFingers([65, 67, 71])).toEqual([1, 2, 4]);
  });
});

describe('levels', () => {
  const left = (id: string, level: 1 | 2 | 3 | 4 | 5, bar: number) => arrange(song(id), level).bars[bar].left.filter((s) => s.keys.length).map((s) => s.keys);

  test('the left hand does a little more on every level', () => {
    expect(left('jb', 1, 0)).toEqual([]);
    expect(left('jb', 2, 0)).toEqual([[48]]);
    expect(left('jb', 3, 0)).toEqual([[48, 55]]);
    expect(left('jb', 4, 0)).toEqual([[48, 52, 55]]);
    expect(left('jb', 5, 0)).toEqual([[48], [55], [52], [55]]);
  });

  test('a chord has one shape in all songs', () => {
    const shapes = new Map<string, string>();
    for (const one of pianoSongs) {
      for (const bar of arrange(one, isChart(one) ? 3 : 4).bars) {
        for (const { at, name } of bar.chords) {
          for (const steps of [bar.left, isChart(one) ? bar.right : []]) {
            const step = steps.find((s) => s.at === at && s.keys.length > 1);
            if (!step) continue;
            const key = `${name} ${step.hand}`;
            const shape = `${step.keys} with ${step.fingers}`;
            expect(shapes.get(key) ?? shape, `${key} in ${one.title}`).toBe(shape);
            shapes.set(key, shape);
          }
        }
      }
    }
    expect(shapes.size).toBeGreaterThan(20);
  });

  test('a broken chord with little time is still that chord', () => {
    // Twinkle, bar 2: F and C, two beats each. Räven raskar, bar 2: F for one beat.
    expect(left('tw', 5, 1)).toEqual([[53], [57], [48], [55]]);
    expect(left('rr', 5, 1)[0]).toEqual([53]);
    // In a chart the bass has the note that names the chord, so the right hand plays the other two.
    const [first] = arrange(song('lb'), 5).bars;
    expect(first.left[0].keys).toEqual([36]);
    expect(first.right.slice(0, 2).map((s) => s.keys)).toEqual([[64], [67]]);
  });

  test('the bass of a chart has fingers', () => {
    for (const one of pianoSongs.filter(isChart)) {
      for (const bar of arrange(one, 1).bars) for (const step of bar.left) if (step.keys.length) expect(step.fingers[0]).toBeGreaterThan(0);
    }
  });

  test('which hand has something to play', () => {
    expect(plays(arrange(song('jb'), 1), 'l')).toBe(false);
    expect(plays(arrange(song('jb'), 2), 'l')).toBe(true);
    expect(plays(arrange(song('wc'), 1), 'r')).toBe(false);
    expect(plays(rightHandOnly(arrange(song('oj'), 3)), 'l')).toBe(false);
  });

  test('a broken chord comes to rest in the last bar', () => {
    expect(left('jb', 5, 15)).toEqual([[48, 52, 55]]);
  });

  test('the left hand takes the low G in Ode to Joy, on every level', () => {
    for (const { level } of levelsOf(song('oj'))) {
      const bar = arrange(song('oj'), level).bars[11];
      expect(bar.left.filter((s) => s.keys.length).map((s) => [s.at, s.keys])).toEqual([[2, [55]]]);
      expect(bar.right.at(-1)?.keys).toEqual([]);
    }
  });

  test('the left hand rests where Beethoven gave it nothing', () => {
    expect(left('fe', 4, 0)).toEqual([]);
    expect(left('fe', 4, 1)).not.toEqual([]);
  });

  test('a finger is known for the notes between two printed numbers', () => {
    const [first] = arrange(song('jb'), 1).bars.slice(2);
    expect(first.right.map((s) => s.fingers[0])).toEqual([3, 5, 1, 2]);
    expect(first.right.map((s) => s.printed)).toEqual([false, true, true, false]);
  });
});

describe('timing', () => {
  test('without a pickup a whole bar is counted', () => {
    const music = musicOf(arrange(song('jb'), 2));
    expect(music).toMatchObject({ begin: 0, barLine: 0, length: 64, beatsPerBar: 4 });
    expect(countFrom(music)).toBe(-4);
  });

  test('a pickup stands at the end of its own bar and eats the end of the count', () => {
    const susanna = musicOf(arrange(song('os'), 1));
    expect(susanna).toMatchObject({ begin: 3, barLine: 4, length: 68 });
    expect(susanna.notes[0].start).toBe(3);
    expect(countFrom(susanna)).toBe(0);
    // Three notes before the bar: one beat would be too short a count.
    const saints = musicOf(arrange(song('sa'), 1));
    expect(saints).toMatchObject({ begin: 1, barLine: 4 });
    expect(countFrom(saints)).toBe(-4);
  });

  test('two bars are counted in two-time', () => {
    expect(countFrom(musicOf(arrange(song('jw'), 1)))).toBe(-4);
  });

  test('some bars only', () => {
    const music = musicOf(arrange(song('os'), 1), { first: 2, last: 3 });
    expect(music).toMatchObject({ begin: 0, barLine: 0, length: 8 });
    expect(music.notes.every((n) => n.step.bar === 2 || n.step.bar === 3)).toBe(true);
  });

  test('half a bar keeps its place in the count', () => {
    const music = musicOf(arrange(song('jb'), 1), { first: 2, last: 2, from: 2 });
    expect(music.notes.map((n) => n.start)).toEqual([2, 3.5]);
    expect(music).toMatchObject({ begin: 2, length: 4 });
    expect(countFrom(music)).toBe(-4);
    expect(musicOf(arrange(song('jb'), 1), { first: 2, last: 2, to: 2 })).toMatchObject({ begin: 0, length: 2 });
  });
});

describe('written notes', () => {
  test('two staves only when the left hand plays', () => {
    expect(write(arrange(song('jb'), 1))[0].abc).not.toContain('V:L');
    expect(write(arrange(song('jb'), 2))[0].abc).toContain('%%score {R | L}');
  });

  test('the time stands on the first line only', () => {
    const lines = write(arrange(song('jb'), 1));
    expect(lines).toHaveLength(4);
    expect(row(lines[0].abc, 'M:')).toBe('M:4/4');
    expect(row(lines[1].abc, 'M:')).toBe('M:none');
  });

  test('short notes are joined within a beat', () => {
    const [line] = write(arrange(song('jb'), 1), { first: 5, last: 5, chordNames: false });
    expect(row(line.abc, '[V:R]')).toBe('[V:R] !4!F2 E2 E2 EE |]');
  });

  test('a number is printed again where the player begins', () => {
    const at = (begins: number) => row(write(arrange(song('jb'), 1), { first: 1, last: 1, chordNames: false, begins })[0].abc, '[V:R]');
    expect(at(0)).toBe('[V:R] !3!E2 E2 E4 |]');
    expect(at(1)).toBe('[V:R] E2 !3!E2 E4 |]');
  });

  test('the numbers of a chord stand in the order of its notes', () => {
    const [line] = write(arrange(song('jb'), 4), { first: 0, last: 1 });
    expect(row(line.abc, '[V:L]')).toBe('[V:L] !5!!3!!1![C,E,G,]8 | [C,E,G,]8 |]');
  });

  test('a number is printed again when the same key gets another finger', () => {
    // We Three Kings, level 5: E is played by the middle finger in A minor, and by the ring finger in E7.
    const lines = write(arrange(song('wk'), 5), { chordNames: false });
    const numbers = new Map<number, number | null>();
    for (const line of lines) {
      const shown = [...row(line.abc, '[V:L]')!.matchAll(/((?:!\d!)*)[_^=]*[A-G],*/g)].map(([, n]) => n);
      line.left.filter((s) => s.keys.length === 1).forEach((s, i) => {
        if (shown[i]) numbers.set(s.keys[0], s.fingers[0]);
        expect(numbers.get(s.keys[0]), `bar ${s.bar + 1}`).toBe(s.fingers[0]);
      });
    }
  });

  test('sharps and flats stand once in a bar', () => {
    const notes = [61, 61, 60, 61].map((key) => ({ keys: [key], beats: 1 }));
    const [inC] = write(arrange(made({ tune: [notes] }), 1), { chordNames: false, fingers: false });
    expect(row(inC.abc, '[V:R]')).toBe('[V:R] ^C2 C2 =C2 ^C2 |]');
    const flat = [70, 71, 63, 66].map((key) => ({ keys: [key], beats: 1 }));
    const [inF] = write(arrange(made({ key: 'F', chords: ['F'], tune: [flat] }), 1), { chordNames: false, fingers: false });
    expect(row(inF.abc, '[V:R]')).toBe('[V:R] B2 =B2 _E2 ^F2 |]');
  });

  test('words with signs that mean something to ABC stay words', () => {
    const notes = ['Mer-', 'ry', 'Christ-mas', '1 (2)'].map((word) => ({ keys: [60], beats: 1, word }));
    const [line] = write(arrange(made({ tune: [notes] }), 1));
    expect(row(line.abc, 'w:')).toBe('w: Mer-ry Christ\\-mas 1~(2)');
  });
});
