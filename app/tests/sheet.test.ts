import { describe, expect, test } from 'vitest';
import { arrange, levelsOf } from '../src/piano/music/arrange';
import { chordLike } from '../src/piano/music/chords';
import { signature, spell } from '../src/piano/music/keys';
import { musicOf } from '../src/piano/music/timing';
import { write } from '../src/piano/music/written';
import { PIANO_INSTRUCTIONS, PianoSheet, keyOf, musicKey, pianoSheetToSong, toPianoSong, type PianoSheetData } from '../src/piano/sheet';
import { standPiece } from '../src/piano/stand';
import type { Level, PianoSong } from '../src/piano/types';

type Entry = PianoSheetData['pickup_right'][number];
/** "C4+E4:2 -:1 (F4):1" are two keys for two beats, a rest, and a key that is held on. After a slash comes the word, after a comma the fingers. */
const hand = (text: string): Entry[] => text.split(' ').filter(Boolean).map((part) => {
  const [, keys, beats, fingers = '', word = ''] = part.match(/^([^:]+):([\d.]+)(?:,([\d-]+))?(?:\/(.+))?$/)!;
  const names = keys === '-' ? [] : keys.split('+');
  return { keys: names.map((name) => name.replace(/[()]/g, '')).join(' '), held: names.filter((name) => name.startsWith('(')).map((name) => name.replace(/[()]/g, '')).join(' '), beats: Number(beats), fingers: fingers.replaceAll('-', ' '), text: word };
});
const bar = (chords: string, right: string, left = '', why = '') => ({ chords, right: hand(right), left: hand(left), why, unsure: why !== '' });
const sheet = (bars: PianoSheetData['bars'], more: Partial<PianoSheetData> = {}): PianoSheetData => ({
  found: true, title: 'Test', composer: 'Nobody', key: 'C major', beats_per_bar: 4, beat_unit: 'quarter', tempo: 100, pickup_right: [], pickup_left: [], bars, remarks: '', ...more,
});
const song = (bars: PianoSheetData['bars'], more?: Partial<PianoSheetData>) => pianoSheetToSong(sheet(bars, more), 'my-1');
const struck = (one: PianoSong, level: Level) => musicOf(arrange(one, level)).notes.flatMap(({ start, step, struck: keys }) => keys.map(({ key, beats }) => `${step.hand}${key} at ${start} for ${beats}`));

describe('what Claude answers', () => {
  test('the form takes a whole answer', () => {
    expect(PianoSheet.parse(sheet([bar('C', 'C4:4', 'C3+G3:4')])).bars).toHaveLength(1);
  });

  test('the instructions name every field of the form', () => {
    for (const name of [...Object.keys(PianoSheet.shape), 'right', 'left', 'chords', 'keys', 'held', 'beats', 'fingers', 'text', 'why', 'unsure']) expect(PIANO_INSTRUCTIONS).toContain(name);
  });

  test('keys and key signatures', () => {
    expect(['C4', 'F#4', 'Bb3', 'A0', 'C8', 'Cb4', 'B#3'].map(keyOf)).toEqual([60, 66, 58, 21, 108, 59, 60]);
    expect(['H4', 'C9', 'c4', '', 'G0#'].map(keyOf)).toEqual([null, null, null, null, null]);
    expect(['G major', 'A minor', 'B-flat major', 'E♭ major', 'F# minor', 'D sharp major', 'F#m', '', 'Dorian'].map(musicKey)).toEqual(['G', 'Am', 'Bb', 'Eb', 'F#m', 'Eb', 'F#m', 'C', 'C']);
  });

  test('chords are reduced to what a beginner can hold', () => {
    const like = { G: 'G', 'D/F#': 'D', Cmaj9: 'Cmaj7', Am7: 'Am7', G9: 'G7', 'G7(b9)': 'G7', Csus: 'Csus4', 'B♭': 'Bb', 'F#m7b5': 'F#m7b5', Cdim: 'Cdim', 'C°7': 'Cdim7', 'E+': 'Eaug', C5: 'C', 'C6/9': 'C6/9', Cmin: 'Cm', 'G13': 'G7', Dm6: 'Dm6', 'A7sus4': 'A7sus4', D2: 'Dadd9' };
    for (const [name, wanted] of Object.entries(like)) expect(chordLike(name), name).toBe(wanted);
    expect(chordLike('H7')).toBeNull();
    expect(chordLike('Xyz')).toBeNull();
  });
});

describe('a sheet becomes a song', () => {
  test('with both hands as printed on level 5, and easier versions below it', () => {
    const { song: one, problems } = song([bar('C', 'C4+E4:2 D4+F4:2', 'C3:1 G3:1 E3:1 G3:1'), bar('G7', 'B3+G4:4', 'G2+F3:4')]);
    expect(problems).toEqual([]);
    expect(levelsOf(one).map((level) => level.name)).toEqual(['Tune', 'One note', 'Two notes', 'Chord', 'As printed']);
    expect(struck(one, 5)).toHaveLength(4 + 4 + 2 + 2);
    // The tune alone is the highest key of every chord.
    expect(struck(one, 1)).toEqual(['r64 at 0 for 2', 'r65 at 2 for 2', 'r67 at 4 for 4']);
    // The easier left hand stays below the tune, which goes down to B3 here.
    for (const level of [2, 3, 4] as Level[]) for (const { step } of musicOf(arrange(one, level)).notes) if (step.hand === 'l') expect(Math.max(...step.keys)).toBeLessThan(59);
  });

  test('a tune with chord names has the usual five levels', () => {
    const { song: one } = song([bar('C', 'C4:1 D4:1 E4:2'), bar('G', 'D4:4')]);
    expect(one.left).toBeUndefined();
    expect(levelsOf(one).map((level) => level.name)).toEqual(['Tune', 'One note', 'Two notes', 'Chord', 'Broken chord']);
  });

  test('only words and chord names make a chart', () => {
    const { song: one, problems } = song([bar('G', ''), bar('', ''), bar('D7 G', '')]);
    expect(one.tune).toEqual([]);
    expect(one.chords).toEqual(['G', 'G', 'D7 G']);
    expect(problems).toEqual([]);
  });

  test('without any chord there is the tune and the sheet as printed', () => {
    const { song: one } = song([bar('', 'C4:4', 'C3:4')]);
    expect(levelsOf(one).map((level) => level.level)).toEqual([1, 5]);
  });

  test('a tie is one long sound, also over a bar line and for one key of a chord', () => {
    const { song: one } = song([bar('C', 'E4:3 G4:1', 'C3+E3:2 (C3)+F3:2'), bar('C', '(G4):2 E4:2', 'C3:4')]);
    expect(struck(one, 5).filter((text) => text.startsWith('r'))).toEqual(['r64 at 0 for 3', 'r67 at 3 for 3', 'r64 at 6 for 2']);
    expect(struck(one, 5).filter((text) => text.startsWith('l'))).toEqual(['l48 at 0 for 4', 'l52 at 0 for 2', 'l53 at 2 for 2', 'l48 at 4 for 4']);
    const [line] = write(arrange(one, 5));
    expect(line.abc).toContain('G2- | "C"G4');
    expect(line.abc).toContain('[C,-E,]4 [C,F,]4');
    // When the practice begins in the middle of a tie, the note is struck there.
    expect(musicOf(arrange(one, 5), { first: 1 }).notes[0].struck.map(({ key }) => key)).toEqual([67]);
    // The stand shows a held note and does not strike it.
    const sounds = standPiece(one).sounds('notes', 5);
    expect(sounds.filter((sound) => sound.silent).map(({ id, pitches }) => [id, pitches])).toEqual([['r192', [67]]]);
    expect(sounds.filter((sound) => sound.hidden).map(({ pitches, beats }) => [pitches, beats])).toEqual([[[52], 2]]);
  });

  test('a chord that begins under a held note has its name over the left hand', () => {
    const { song: one } = song([bar('C G7', 'C4:4', 'C3:2 G3:2')]);
    expect(write(arrange(one, 5))[0].abc).toMatch(/\[V:R\] "C"!1!C8 .*\n\[V:L\] !5!C,4 "G7"G,4/s);
  });

  test('triplets, given as rounded numbers', () => {
    const { song: one, problems } = song([bar('C', 'C4:0.3333 D4:0.3333 E4:0.3333 F4:0.667 G4:0.333 C4:2')]);
    expect(problems).toEqual([]);
    const [line] = write(arrange(one, 1), { fingers: false });
    expect(line.abc).toContain('(3:2:3"C"CDE (3:2:2F2G C4');
    expect(musicOf(arrange(one, 1)).notes.map(({ start }) => Math.round(start * 3))).toEqual([0, 1, 2, 3, 5, 6]);
  });

  test('a length that no single note has becomes two tied ones', () => {
    const { song: one } = song([bar('C', 'C4:2.5 D4:1.5')]);
    expect(struck(one, 1)).toEqual(['r60 at 0 for 2.5', 'r62 at 2.5 for 1.5']);
    expect(write(arrange(one, 1), { fingers: false })[0].abc).toContain('C4- C D3');
  });

  test('a bar that does not add up is made to fit, and told', () => {
    const { song: one, problems } = song([bar('C', 'C4:1 D4:1'), bar('C', 'C4:4 D4:2'), bar('C', 'C4:4')]);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/^Bar 1: 2 beats in the right hand/);
    expect(one.tune.map((notes) => notes.reduce((sum, note) => sum + note.beats, 0))).toEqual([4, 4, 4]);
  });

  test('a pickup, and a last bar that is completed by it', () => {
    const { song: one, problems } = song([bar('C', 'C4:4', 'C3:4'), bar('C', 'C4:3', 'C3:3')], { pickup_right: hand('G3:1/Oh') });
    expect(problems).toEqual([]);
    expect(one.pickup).toEqual([{ keys: [55], beats: 1, word: 'Oh', fingers: [expect.any(Number)] }]);
    const { begin, barLine } = musicOf(arrange(one, 5));
    expect(barLine - begin).toBe(1);
  });

  test('the fingers of the sheet are kept, and a sheet without any gets some', () => {
    const { song: given } = song([bar('C', 'C4:2,1 E4:2')]);
    expect(given.tune[0].map((note) => note.fingers)).toEqual([[1], undefined]);
    const { song: none } = song([bar('C', 'C4:1 D4:1 E4:1 F4:1', 'C3:1 D3:1 E3:1 F3:1'), bar('C', 'G4:4', 'G3:4')]);
    expect(none.tune[0][0].fingers).toEqual([1]);
    expect(none.left![0][0].fingers).toEqual([5]);
  });

  test('what cannot be read is told', () => {
    const { song: one, problems } = song([bar('H7', 'Z4+C4:4', '', 'blurred, line 1')]);
    expect(problems.join(' ')).toMatch(/Z4/);
    expect(problems.join(' ')).toMatch(/H7/);
    expect(one.unsure).toEqual([{ bar: 1, why: 'blurred, line 1' }]);
  });

  test('every metre and key can be arranged and written on every level', () => {
    for (const [top, unit] of [[2, 'quarter'], [3, 'quarter'], [5, 'quarter'], [6, 'eighth'], [9, 'eighth'], [12, 'eighth'], [7, 'eighth']] as const) {
      for (const key of ['C major', 'E major', 'A-flat major', 'C# minor', 'E-flat minor', 'C-flat major']) {
        const { song: one, problems } = song([bar('C G7', `C4:${top}`, `C3+E3:${top}`), bar('Am', `E4:1 F#4:${top - 1}`, `A2:${top}`)], { beats_per_bar: top, beat_unit: unit, key });
        expect(problems).toEqual([]);
        for (const { level } of levelsOf(one)) {
          const arrangement = arrange(one, level);
          for (const { right, left } of arrangement.bars) for (const steps of [right, left]) expect(steps.reduce((sum, step) => sum + step.beats, 0)).toBeCloseTo(top);
          expect(write(arrangement)).toHaveLength(1);
        }
      }
    }
  });
});

describe('a song in the store', () => {
  test('comes back as it was', () => {
    const { song: one } = song([bar('C', 'C4+E4:2 (E4)+G4:2', 'C3:4'), bar('G7', 'D4:4/Oh', 'G2:4')], { pickup_right: hand('G4:1'), pickup_left: hand('-:1') });
    expect(toPianoSong(JSON.parse(JSON.stringify(one)))).toEqual(one);
  });

  test('is refused when it is damaged', () => {
    const { song: one } = song([bar('C', 'C4:4', 'C3:4')]);
    for (const damage of [null, 7, 'song', {}, { ...one, id: '' }, { ...one, chords: [] }, { ...one, chords: [3] }, { ...one, tune: [[{ keys: [60] }]] }, { ...one, tune: [[], []] }, { ...one, left: [] }, { ...one, beats: 0 }, { ...one, unit: 16 }, { ...one, pickup: 'x' }]) {
      expect(toPianoSong(damage)).toBeNull();
    }
  });

  test('loses only what this version does not know', () => {
    const { song: one } = song([bar('C', 'C4:4')]);
    expect(toPianoSong({ ...one, chords: ['C Quux'], key: 'H', tempo: -3, title: 5 })).toMatchObject({ chords: ['C'], key: 'C', tempo: 80, title: 'Untitled song' });
  });
});

test('all key signatures spell their own scale without a sign', () => {
  for (const [name, count] of [['C', 0], ['F#', 6], ['Cb', -7], ['C#', 7], ['Eb', -3], ['Em', 1], ['Ebm', -6], ['Ddor', 0]] as const) {
    expect(signature(name)).toBe(count);
    const tonic = (((count * 7) % 12) + 12) % 12;
    const letters = [0, 2, 4, 5, 7, 9, 11].map((step) => spell(60 + ((tonic + step) % 12), name).letter);
    expect(new Set(letters).size, name).toBe(7);
  }
});

// What Claude really answered for twelve pages: made-up ones and three old scores, five of them as tilted, shaded photos.
// Every note was compared with the notes behind the page, and all were right that could be seen.
describe('real answers', () => {
  const answers = Object.entries(import.meta.glob<PianoSheetData>('./sheets/*.json', { eager: true, import: 'default' })).map(([file, answer]) => ({ name: file.slice(9, -5), answer }));

  test('are all here', () => expect(answers).toHaveLength(12));

  test.each(answers)('$name', ({ name, answer }) => {
    const { song: one, problems } = pianoSheetToSong(PianoSheet.parse(answer), 'my-1');
    // Only the page that was cut off at the edge has something to tell.
    expect(problems.length > 0).toBe(name === 'cut');
    expect(one.unsure).toHaveLength(name === 'cut' ? 3 : 0);
    expect(one.chords).toHaveLength(answer.bars.length);

    const keysIn = (entries: Entry[]) => entries.reduce((sum, entry) => sum + entry.keys.split(' ').filter(Boolean).length - entry.held.split(' ').filter(Boolean).length, 0);
    const printed = [answer.pickup_right, answer.pickup_left, ...answer.bars.flatMap((bar) => [bar.right, bar.left])].reduce((sum, entries) => sum + keysIn(entries), 0);
    if (name === 'words') expect(one.tune).toEqual([]);
    else expect(struck(one, one.left ? 5 : 1)).toHaveLength(printed);

    for (const { level } of levelsOf(one)) {
      const { bars } = arrange(one, level);
      for (const [i, bar] of bars.entries()) for (const steps of [bar.right, bar.left]) {
        const long = steps.reduce((sum, step) => sum + step.beats, 0);
        if (steps.length) expect(long, `bar ${i + 1} on level ${level}`).toBeCloseTo(bar.beats, 1);
      }
      expect(() => write(arrange(one, level), { perLine: 4 })).not.toThrow();
      expect(standPiece(one).sounds('notes', level).every(({ beats, pitches }) => beats > 0 && pitches.length > 0)).toBe(true);
    }
    expect(toPianoSong(JSON.parse(JSON.stringify(one)))).toEqual(one);
  });
});
