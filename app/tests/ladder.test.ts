import { describe, expect, test } from 'vitest';
import { START, chose, halvesOf, isEasier, isTired, judged, type Can, type Ladder } from '../src/piano/ladder';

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

  test('after nine tries a miss ends the day, and a good one does not', () => {
    expect(isTired(tries('-+-+-+-+').ladder)).toBe(false);
    expect(isTired(tries('-+-+-+-+-').ladder)).toBe(true);
    expect(isTired(tries('-+-+-+-++').ladder)).toBe(false);
    expect(isTired(tries('-+-+-+-+-+').ladder)).toBe(false);
  });

  test('a choice of the player starts the row again and keeps the number of tries', () => {
    const { ladder } = tries('++');
    expect(chose(ladder, 'alone')).toMatchObject({ alone: true, good: 0, tries: 2 });
    expect(chose(chose(ladder, 'alone'), 'alone')).toMatchObject({ alone: false });
    expect(chose(ladder, 'second')).toMatchObject({ part: 'second' });
  });
});

test('the halves of a bar share a note', () => {
  expect(halvesOf([0, 1, 2, 3])).toEqual({ end: 2, begin: 1 });
  expect(halvesOf([0, 1, 2])).toEqual({ end: 2, begin: 1 });
  expect(halvesOf([0, 2])).toBeNull();
});
