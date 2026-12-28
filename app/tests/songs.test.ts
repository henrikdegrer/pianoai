// Every song on every level: the bars add up, the hands never meet, every note has a finger, and the written notes
// hold as many beats as the music.
import { describe, expect, test } from 'vitest';
import { arrange, isChart, levelsOf } from '../src/piano/music/arrange';
import { musicOf } from '../src/piano/music/timing';
import { write } from '../src/piano/music/written';
import { pianoSongs } from '../src/piano/songs';
import type { Step } from '../src/piano/types';

const beats = (steps: { beats: number }[]) => steps.reduce((sum, step) => sum + step.beats, 0);
/** The length of a bar of ABC in eighth notes. The notes after "(3:2:3" are a triplet: three in the time of two. */
const eighths = (abc: string) => {
  let [sum, inTriplet] = [0, 0];
  for (const [, triplet, over, under] of abc.replace(/"[^"]*"|![^!]*!/g, '').replace(/\[[^\]]*\]/g, 'c').matchAll(/\(3:2:(\d+)|[_^=]*[A-Ga-gz][,']*(\d+)?(?:\/(\d+))?/g)) {
    if (triplet) { inTriplet = Number(triplet); continue; }
    sum += (Number(over ?? 1) / Number(under ?? 1)) * (inTriplet > 0 ? 2 / 3 : 1);
    inTriplet -= 1;
  }
  return sum;
};

test('the ids are unique', () => {
  expect(new Set(pianoSongs.map((song) => song.id)).size).toBe(pianoSongs.length);
});

describe.each(pianoSongs.map((song) => ({ title: song.title, song })))('$title', ({ song }) => {
  test('the bars add up', () => {
    if (isChart(song)) return;
    expect(song.chords).toHaveLength(song.tune.length);
    const lead = beats(song.pickup);
    song.tune.forEach((notes, i) => {
      const short = i === song.tune.length - 1 && beats(notes) + lead === song.beats;
      if (!short) expect(beats(notes), `bar ${i + 1}`).toBeCloseTo(song.beats, 9);
    });
  });

  // The repository is public, so a tune is only here when it is free to share. Everything else is chords only.
  test('a tune is old enough to be free', () => {
    if (isChart(song)) {
      expect(song.pickup).toHaveLength(0);
      return;
    }
    const year = Number(song.by.match(/\b\d{4}\b/)?.[0]);
    expect(/^Traditional/.test(song.by) || year < 1926, song.by).toBe(true);
  });

  test.each(levelsOf(song))('level $level: $name', ({ level }) => {
    const arrangement = arrange(song, level);
    const { notes, length } = musicOf(arrangement);
    expect(notes.length).toBeGreaterThan(0);
    for (const { start, step } of notes) {
      expect(step.beats).toBeGreaterThan(0);
      expect(start + step.beats).toBeLessThanOrEqual(length + 1e-9);
      expect(step.fingers).toHaveLength(step.keys.length);
      expect([...step.keys].sort((a, b) => a - b)).toEqual(step.keys);
    }

    // The left hand stays below the right hand, and both stay where they can play.
    const right = notes.filter((n) => n.step.hand === 'r');
    const left = notes.filter((n) => n.step.hand === 'l');
    for (const { start, step } of right) {
      for (const under of left) {
        const together = start < under.start + under.step.beats - 1e-9 && under.start < start + step.beats - 1e-9;
        if (together) expect(Math.min(...step.keys), `bar ${step.bar + 1}`).toBeGreaterThan(Math.max(...under.step.keys));
      }
    }
    for (const { step } of left) expect(step.keys.every((key) => key >= 36 && key <= 59)).toBe(true);
    for (const { step } of right) expect(step.keys.every((key) => key >= 57 && key <= 84)).toBe(true);

    for (const bar of arrangement.bars) {
      expect(beats(bar.right)).toBeCloseTo(bar.beats, 9);
      expect(beats(bar.left)).toBeCloseTo(bar.beats, 9);
    }
    if (isChart(song)) return;

    // The first note has a printed number, and every note of the tune has a finger.
    const tune = right.map((n) => n.step);
    expect(tune[0].printed).toBe(true);
    for (const step of tune) expect(step.fingers[0], `bar ${step.bar + 1}, key ${step.keys[0]}`).toBeGreaterThanOrEqual(1);

    const lines = write(arrangement, { perLine: 4 });
    const full = song.beats * (song.unit === 8 ? 1 : 2);
    const drawn: Step[] = [];
    for (const line of lines) {
      drawn.push(...[...line.right, ...line.left].filter((step) => step.keys.length > 0));
      for (const voice of ['R', 'L']) {
        const text = line.abc.split('\n').find((row) => row.startsWith(`[V:${voice}]`));
        if (!text) continue;
        const bars = text.slice(6).split(/\|\]?/).map((bar) => bar.trim()).filter(Boolean);
        expect(bars).toHaveLength(line.bars.length);
        bars.forEach((bar, i) => {
          const at = line.bars[i];
          const wanted = at === -1 ? beats(song.pickup) : arrangement.bars[at].beats;
          expect(eighths(bar), `${voice}, bar ${at + 1}`).toBeCloseTo((wanted * full) / song.beats, 9);
        });
      }
      const words = line.abc.split('\n').find((row) => row.startsWith('w: '));
      if (words) {
        const syllables = words.slice(3).replace(/\\-/g, '').match(/[^\s\-_*]+|[_*]/g) ?? [];
        expect(syllables).toHaveLength(line.right.filter((step) => step.keys.length > 0).length);
      }
    }
    // Everything that sounds stands on the page, once.
    expect(new Set(drawn).size).toBe(drawn.length);
    expect(new Set(drawn)).toEqual(new Set(notes.map((n) => n.step)));
  });
});
