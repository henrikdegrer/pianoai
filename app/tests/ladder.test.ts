import { describe, expect, test } from 'vitest';
import { START, beatsOf, chose, halvesOf, isEasier, isTired, judged, speedOf, type Can, type Ladder } from '../src/piano/ladder';

const all: Can = { alone: true, halves: true };
/** Plays a row of tries: + is good, - is not yet. Returns the ladder and what was said. */
function tries(row: string, can = all, from: Ladder = START) {
  let ladder = from;
  const said: string[] = [];
  for (const sign of row) {
    const next = judged(ladder, sign === '+', can);
    ladder = next.ladder;
    said.push(next.news);
  }
  return { ladder, said };
}

describe('fixing a bar', () => {
  test('three good ones in a row are enough', () => {
    expect(tries('+++').said).toEqual(['twice more', 'once more', 'done']);
  });

  test('a miss starts the row again', () => {
    expect(tries('++-+++').said).toEqual(['twice more', 'once more', 'again', 'twice more', 'once more', 'done']);
  });

  test('one miss changes nothing, two in a row make it easier', () => {
    expect(tries('-').ladder).toMatchObject({ part: 'whole', alone: false, slow: false });
    expect(tries('--').ladder).toMatchObject({ alone: true, part: 'whole', slow: false, misses: 0 });
    expect(tries('-+-').ladder).toMatchObject({ alone: false });
  });

  test('easier step by step: one hand, half of the bar, slowly', () => {
    expect(tries('----').ladder).toMatchObject({ alone: true, part: 'first', slow: false });
    expect(tries('------').ladder).toMatchObject({ alone: true, part: 'first', slow: true });
    expect(tries('--------').ladder).toMatchObject({ alone: true, part: 'first', slow: true });
  });

  test('a bar with one hand and few notes only gets slower', () => {
    expect(tries('--', { alone: false, halves: false }).ladder).toMatchObject({ alone: false, part: 'whole', slow: true });
  });

  test('when nothing can be easier, it does not say so', () => {
    expect(tries('------', { alone: false, halves: false }).said).toEqual(['again', 'easier', 'again', 'again', 'again', 'again']);
  });

  test('slower is slower, but not too slow to count', () => {
    expect(speedOf(START, 72)).toBe(72);
    expect(speedOf(chose(START, 'slow'), 100)).toBe(60);
    expect(speedOf(chose(START, 'slow'), 48)).toBe(40);
  });

  test('two good ones make it a step harder, all the way back to the bar as written', () => {
    const low = tries('------').ladder;
    const back = tries('++++++++', all, low);
    expect(back.said).toEqual(['once more like this', 'harder', 'once more like this', 'harder', 'once more like this', 'harder', 'once more like this', 'the whole bar']);
    expect(isEasier(back.ladder)).toBe(false);
    expect(back.ladder.good).toBe(0);
    expect(tries('+++', all, back.ladder).said.at(-1)).toBe('done');
  });

  test('easy ones never count as done', () => {
    expect(tries('++', all, chose(START, 'slow')).said).toEqual(['once more like this', 'the whole bar']);
  });

  test('nine tries are enough for a day, but a row of good ones may go on', () => {
    expect(isTired(tries('-+-+-+-+').ladder)).toBe(false);
    expect(isTired(tries('-+-+-+-+-').ladder)).toBe(true);
    expect(isTired(tries('-+-+-+-++').ladder)).toBe(false);
    expect(isTired(tries('-+-+-+-++-').ladder)).toBe(true);
    // A good try on an easier step does not count for the row.
    expect(isTired(tries('------+++').ladder)).toBe(true);
  });

  test('a choice of the player starts the row again and keeps the number of tries', () => {
    const { ladder } = tries('++');
    expect(chose(ladder, 'alone')).toMatchObject({ alone: true, good: 0, tries: 2 });
    expect(chose(chose(ladder, 'alone'), 'alone')).toMatchObject({ alone: false });
    expect(chose(ladder, 'second')).toMatchObject({ part: 'second' });
  });
});

describe('the halves of a bar', () => {
  test('are the first and the second one', () => {
    const halves = { begin: 2, end: 3 };
    expect(beatsOf('first', halves)).toEqual({ from: 0, to: 3 });
    expect(beatsOf('second', halves)).toEqual({ from: 2, to: Infinity });
    expect(beatsOf('whole', halves)).toEqual({ from: 0, to: Infinity });
    expect(beatsOf('second', null)).toEqual({ from: 0, to: Infinity });
  });

  test('share a note, and the second one begins in the middle', () => {
    expect(halvesOf([0, 1, 2, 3], 4)).toEqual({ begin: 2, end: 3 });
    expect(halvesOf([0, 1, 2], 3)).toEqual({ begin: 1, end: 2 });
    expect(halvesOf([0, 1, 2, 3, 4, 5], 6)).toEqual({ begin: 3, end: 4 });
  });

  test('never begin between two beats', () => {
    expect(halvesOf([0, 0.75, 1, 1.5], 2)).toEqual({ begin: 1, end: 1.5 });
    expect(halvesOf([0, 1.5, 2], 3)).toBeNull();
  });

  test('need a note in between', () => {
    expect(halvesOf([0, 2], 4)).toBeNull();
    expect(halvesOf([], 4)).toBeNull();
  });
});
