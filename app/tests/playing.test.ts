// The clock, with an instrument that only writes down what it is asked to play.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { arrange } from '../src/piano/music/arrange';
import { musicOf, type Music } from '../src/piano/music/timing';
import { Playing, type Instrument, type PlayingOptions } from '../src/piano/playing';
import { pianoSong } from '../src/piano/songs';
import type { Hand, Level } from '../src/piano/types';

interface Sounded {
  what: Hand | 'click' | 'first click';
  key: number;
  at: number;
  length: number;
  loud: number;
}

/** Remembers every sound that was not taken back before it began. */
class Paper implements Instrument {
  readonly all: (Sounded & { gone?: boolean })[] = [];
  readonly hushed: Hand[] = [];
  closed = false;
  delay = 0;
  now = () => Date.now() / 1000;
  late = () => this.delay;
  private add(sound: Sounded & { gone?: boolean }) {
    this.all.push(sound);
    return {
      cancel: () => {
        // A sound that has begun cannot be taken back; the clock must not try.
        expect(sound.at).toBeGreaterThan(this.now());
        sound.gone = true;
      },
    };
  }
  note(what: Hand, key: number, at: number, length: number, loud: number) {
    return this.add({ what, key, at, length, loud });
  }
  click(at: number, first: boolean) {
    return this.add({ what: first ? 'first click' : 'click', key: 0, at, length: 0, loud: 0 });
  }
  hush(hand: Hand) {
    this.hushed.push(hand);
  }
  close() {
    this.closed = true;
  }
  /** What was heard, with times from the first sound on. */
  heard(what?: Hand | 'click') {
    const kept = this.all.filter((sound) => !sound.gone).sort((a, b) => a.at - b.at || a.key - b.key);
    const start = Math.min(...this.all.map((sound) => sound.at));
    return kept.filter((sound) => !what || sound.what.endsWith(what)).map((sound) => ({ ...sound, at: Number((sound.at - start).toFixed(4)) }));
  }
}

const both = { r: true, l: true };
const bars = (id: string, level: Level, first?: number, last?: number, over = {}): Music => musicOf(arrange(pianoSong(id)!, level), { first, last, ...over });

function play(music: Music, options: Partial<PlayingOptions> = {}) {
  const paper = new Paper();
  const told: string[] = [];
  const playing = new Playing(paper, music, {
    tempo: 60,
    sounds: both,
    onCount: (n) => told.push(n === null ? 'go' : `count ${n.now}${n.entry ? ` in at ${n.entry}` : ''}`),
    onNotes: (now, next) => told.push(`${now.map((step) => step.hand + step.keys.join('+')).join(' ')} then ${next ? next.keys.join('+') : 'nothing'}`),
    onEnd: () => told.push('end'),
    ...options,
  });
  playing.start();
  return { paper, told, playing };
}

const seconds = (s: number) => vi.advanceTimersByTime(s * 1000);

beforeEach(() => {
  vi.useFakeTimers({ now: 5_000_000 });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('from beginning to end', () => {
  test('counts a bar, plays in time and says so', () => {
    const { paper, told } = play(bars('jb', 2, 0, 0));
    seconds(20);
    expect(paper.heard('click').map((s) => s.at)).toEqual([0, 1, 2, 3]);
    expect(paper.heard()[0].what).toBe('first click');
    expect(paper.heard('r').map((s) => [s.at, s.key])).toEqual([[4, 64], [5, 64], [6, 64]]);
    expect(paper.heard('l').map((s) => [s.at, s.key])).toEqual([[4, 48]]);
    expect(told).toEqual(['count 1', 'count 2', 'count 3', 'count 4', 'go', 'r64 l48 then 64', 'r64 then 64', 'r64 then nothing', 'end']);
  });

  test('a pickup comes at the end of the count', () => {
    const { paper, told } = play(bars('os', 1, 0, 0));
    seconds(20);
    expect(paper.heard('click').map((s) => s.at)).toEqual([0, 1, 2]);
    expect(paper.heard('r').slice(0, 3).map((s) => [s.at, s.key])).toEqual([[3, 60], [3.5, 62], [4, 64]]);
    // The number of the beat on which the music begins is marked, and lit when it does.
    expect(told.slice(0, 7)).toEqual(['count 1 in at 4', 'count 2 in at 4', 'count 3 in at 4', 'count 4 in at 4', 'r60 then 62', 'r62 then 64', 'go']);
  });

  test('the beat where the music begins is marked in its own bar only', () => {
    // When the Saints begins on the second beat, after a whole bar and one beat.
    const { told } = play(bars('sa', 1, 0, 0));
    seconds(20);
    expect(told.slice(0, 7)).toEqual(['count 1', 'count 2', 'count 3', 'count 4', 'count 1 in at 2', 'count 2 in at 2', 'r60 then 64']);
  });

  test('a pickup of half a beat stands between two beats', () => {
    const { paper } = play(bars('ot', 1, 0, 0));
    seconds(20);
    expect(paper.heard('click').map((s) => s.at)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(paper.heard('r').slice(0, 2).map((s) => s.at)).toEqual([5.5, 6]);
  });

  test('and the count says "and" there', () => {
    const { told } = play(bars('ot', 1, 0, 0));
    seconds(20);
    expect(told.slice(3, 9)).toEqual(['count 1 in at 3.5', 'count 2 in at 3.5', 'count 3 in at 3.5', 'count 3.5 in at 3.5', 'r67 then 72', 'go']);
  });

  test('without a count the music begins at once', () => {
    const { paper, told } = play(bars('jb', 1, 0, 0), { count: false });
    seconds(20);
    expect(paper.heard('click')).toHaveLength(0);
    expect(told[0]).toBe('r64 then 64');
  });

  test('the second half of a bar is counted from the start of the bar', () => {
    const { paper } = play(bars('jb', 1, 2, 2, { from: 2 }));
    seconds(20);
    expect(paper.heard('click').map((s) => s.at)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(paper.heard('r').map((s) => [s.at, s.key])).toEqual([[6, 60], [7.5, 62]]);
  });

  test('a key that comes again is let go in time, and chords are softer than single notes', () => {
    const { paper } = play(bars('jb', 4, 0, 0));
    seconds(20);
    const [first, second, third] = paper.heard('r');
    expect(first.length).toBeCloseTo(1 - 0.12);
    expect(second.length).toBeCloseTo(1 - 0.12);
    expect(third.length).toBeCloseTo(2 - 0.04);
    expect(paper.heard('l')[0].loud).toBeLessThan(first.loud / 2);
  });

  test('what is said waits for what is heard', () => {
    const paper = new Paper();
    paper.delay = 0.2;
    const told: number[] = [];
    new Playing(paper, bars('jb', 1, 0, 0), { tempo: 60, sounds: both, onCount: (n) => n && told.push(paper.now()) }).start();
    seconds(3);
    expect(told[1] - paper.all[1].at).toBeGreaterThan(0.199);
    expect(told[1] - paper.all[1].at).toBeLessThan(0.25);
  });
});

describe('the bar that sounds', () => {
  const told = (music: Music, options: Partial<PlayingOptions> = {}, time = 100) => {
    const out: [number, number][] = [];
    const paper = new Paper();
    const playing = new Playing(paper, music, { tempo: 60, sounds: both, onBar: (bar) => out.push([bar, Math.round(paper.now() - 5000)]), ...options });
    playing.start();
    seconds(time);
    playing.stop();
    return out;
  };

  test('is told when it begins, also when it begins with a rest', () => {
    // When the Saints: bar 2 begins with a rest on level 1.
    expect(told(bars('sa', 1, 0, 2)).slice(0, 3)).toEqual([[0, 5], [1, 12], [2, 16]]);
  });

  test('comes back in every round', () => {
    expect(told(bars('jb', 1, 2, 3), { rounds: Infinity }, 4 + 16.5).map(([bar]) => bar)).toEqual([2, 3, 2, 3, 2]);
  });
});

describe('who plays', () => {
  test('a hand that the player takes is silent, and is still told', () => {
    const { paper, told } = play(bars('jb', 2, 0, 0), { sounds: { r: false, l: true } });
    seconds(20);
    expect(paper.heard('r')).toHaveLength(0);
    expect(paper.heard('l')).toHaveLength(1);
    expect(paper.heard('click')).toHaveLength(4); // the count only
    expect(told).toContain('r64 l48 then 64');
  });

  test('when nothing else would sound, every beat clicks', () => {
    const { paper } = play(bars('jb', 2, 0, 1), { sounds: { r: false, l: false } });
    seconds(20);
    expect(paper.heard('click').map((s) => s.at)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  test('also when the only hand left for the iPad has nothing to play', () => {
    const { paper } = play(bars('jb', 1, 0, 0), { sounds: { r: false, l: true } });
    seconds(20);
    expect(paper.heard('click')).toHaveLength(8);
  });

  test('where the iPad has nothing to play, it clicks until it comes in', () => {
    // Ode to Joy on level 1: the left hand has one note in the whole song, on beat 3 of bar 12.
    const { paper } = play(bars('oj', 1, 10, 12), { sounds: { r: false, l: true }, count: false });
    seconds(20);
    expect(paper.heard('click').map((s) => s.at)).toEqual([0, 1, 2, 3, 4, 5, 8, 9, 10, 11]);
    expect(paper.heard('l').map((s) => [s.at, s.key])).toEqual([[6, 55]]);
  });

  test('a silent bar at the end stays silent when the iPad plays', () => {
    const { paper } = play(bars('sn', 1, 22, 23), { count: false });
    seconds(20);
    expect(paper.heard('click')).toHaveLength(0);
  });

  test('a hand can be taken over and given back while it plays', () => {
    const { paper, playing } = play(bars('jb', 2, 0, 3));
    seconds(0.12 + 5.5); // in the second beat of bar 1
    playing.setSounds({ r: false, l: true });
    seconds(4); // in bar 2
    playing.setSounds(both);
    seconds(20);
    expect(paper.hushed).toEqual(['r']);
    expect(paper.heard('r').map((s) => s.at)).toEqual([4, 5, 10, 12, 13, 14, 15.5, 16]);
    expect(paper.heard('l').map((s) => s.at)).toEqual([4, 8, 12, 16]);
  });
});

describe('changes while it plays', () => {
  test('another tempo goes on from the same place', () => {
    const { paper, playing } = play(bars('jb', 1, 0, 1));
    seconds(0.12 + 5.5);
    playing.setTempo(120);
    seconds(20);
    // Beat 5.53 is where the change takes hold; from there on a beat lasts half a second.
    expect(paper.heard('r').map((s) => s.at)).toEqual([4, 5, 5.765, 6.765, 7.265, 7.765]);
  });

  test('many small changes in a row lose nothing and double nothing', () => {
    const { paper, playing } = play(bars('oj', 5));
    seconds(0.12 + 4);
    for (let tempo = 64; tempo <= 220; tempo += 4) {
      playing.setTempo(tempo);
      seconds(0.137);
    }
    seconds(200);
    const { notes } = bars('oj', 5);
    expect(paper.heard('r')).toHaveLength(notes.filter((n) => n.step.hand === 'r').length);
    expect(paper.heard('l')).toHaveLength(notes.filter((n) => n.step.hand === 'l').reduce((sum, n) => sum + n.step.keys.length, 0));
  });

  test('a change during the count', () => {
    const { paper, playing } = play(bars('jb', 1, 0, 0));
    playing.setTempo(120);
    seconds(20);
    expect(paper.heard('click').map((s) => s.at)).toEqual([0, 0.5, 1, 1.5]);
    expect(paper.heard('r').map((s) => s.at)).toEqual([2, 2.5, 3]);
  });
});

describe('round and round', () => {
  test('bars are repeated without a gap, and the count comes once', () => {
    const { paper, told, playing } = play(bars('jb', 2, 0, 1), { rounds: Infinity });
    seconds(0.12 + 4 + 8 * 20);
    playing.stop();
    expect(paper.heard('click')).toHaveLength(4);
    const right = paper.heard('r').filter((s) => s.at < 4 + 8 * 20);
    expect(right).toHaveLength(6 * 20);
    right.forEach((s, i) => expect(s.at).toBeCloseTo(4 + Math.floor(i / 3) * 4 + (i % 3), 3));
    expect(told).toContain('r64 then 64');
    expect(told).not.toContain('end');
    expect(told.some((line) => line.endsWith('nothing'))).toBe(false);
  });

  test('with both hands mine, every beat of every round clicks, also before a pickup', () => {
    const { paper, playing } = play(bars('os', 1, 0, 0), { rounds: Infinity, sounds: { r: false, l: false } });
    seconds(0.12 + 27);
    playing.stop();
    expect(paper.heard('click').filter((s) => s.at < 27).map((s) => s.at)).toEqual(Array.from({ length: 27 }, (_, i) => i));
  });

  test('so many rounds, and then the end', () => {
    const { paper, told } = play(bars('jb', 1, 0, 0), { rounds: 3 });
    seconds(60);
    expect(paper.heard('r').map((s) => s.at)).toEqual([4, 5, 6, 8, 9, 10, 12, 13, 14]);
    expect(told.at(-1)).toBe('end');
    expect(told.filter((line) => line.endsWith('nothing'))).toHaveLength(1);
  });

  test('a pickup comes back in time with the beat', () => {
    const { paper, playing } = play(bars('os', 1, 0, 0), { rounds: Infinity });
    seconds(0.12 + 30);
    playing.stop();
    // Round 1: the count takes three beats. Every later round is a bar with the pickup at its end and bar 1.
    const starts = paper.heard('r').filter((s) => s.key === 60).map((s) => s.at);
    expect(starts).toEqual([3, 11, 19, 27]);
  });
});

describe('stop', () => {
  test('ends the sound and says nothing more', () => {
    const { paper, told, playing } = play(bars('jb', 1));
    seconds(0.12 + 4.5);
    playing.stop();
    const said = told.length;
    seconds(100);
    expect(paper.closed).toBe(true);
    expect(told).toHaveLength(said);
    playing.setTempo(100); // too late, and harmless
    playing.setSounds({ r: false, l: false });
    seconds(10);
    expect(told).toHaveLength(said);
  });

  test('can be called from what is said', () => {
    const { told } = (() => {
      const out: string[] = [];
      const paper = new Paper();
      const playing: Playing = new Playing(paper, bars('jb', 1), { tempo: 60, sounds: both, onNotes: () => { out.push('note'); playing.stop(); } });
      playing.start();
      return { told: out };
    })();
    seconds(100);
    expect(told).toEqual(['note']);
  });

  test('the last note may ring out when the music ends by itself', () => {
    const { paper, told } = play(bars('jb', 1, 0, 0));
    seconds(20);
    expect(told.at(-1)).toBe('end');
    expect(paper.closed).toBe(false);
  });
});

test('after the page was asleep, what is past makes no sound and the rest is in time', () => {
  const { paper } = play(bars('jb', 1, 0, 3));
  seconds(0.12 + 4);
  vi.setSystemTime(Date.now() + 5000); // five seconds in which no timer ran
  seconds(20);
  const late = paper.heard('r').map((s) => s.at);
  expect(late.filter((at) => at > 4.5 && at < 9)).toEqual([]);
  expect(late).toContain(12);
});
