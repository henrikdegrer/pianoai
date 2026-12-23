import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { heldFor, loudOf, moves } from '../src/piano/voice';

/** A speaker whose clock moves only while it runs, and only when it is not stuck. */
function speaker(state: AudioContextState | 'interrupted', stuck = false) {
  const it = {
    state: state as string,
    stuck,
    asked: 0,
    began: Date.now(),
    get currentTime() { return it.state === 'running' && !it.stuck ? (Date.now() - it.began) / 1000 : 0; },
    resume() { it.asked++; return Promise.resolve(); },
    suspend() { it.state = 'suspended'; it.stuck = false; return Promise.resolve(); },
  };
  return it;
}
const wait = (it: ReturnType<typeof speaker>, wanted = () => true, long?: () => void) => moves(it as unknown as AudioContext, wanted, long);

describe('waiting for the speaker', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  test('a speaker that runs is there at once', async () => {
    const answer = wait(speaker('running'));
    await vi.advanceTimersByTimeAsync(40);
    expect(await answer).toBe(true);
  });

  test('a slow one is asked again, and after two seconds the player is told', async () => {
    const it = speaker('suspended');
    const long = vi.fn();
    const answer = wait(it, () => true, long);
    await vi.advanceTimersByTimeAsync(1900);
    expect(it.asked).toBeGreaterThan(10);
    expect(long).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(long).toHaveBeenCalledTimes(1);
    it.state = 'running';
    await vi.advanceTimersByTimeAsync(60);
    expect(await answer).toBe(true);
  });

  test('one that says it runs but stands still is put to sleep and woken up', async () => {
    const it = speaker('running', true);
    const answer = wait(it);
    await vi.advanceTimersByTimeAsync(320);
    expect(it.state).toBe('suspended');
    it.state = 'running';
    await vi.advanceTimersByTimeAsync(60);
    expect(await answer).toBe(true);
  });

  test('it stops waiting when nobody wants the sound any more', async () => {
    let wanted = true;
    const answer = wait(speaker('interrupted'), () => wanted);
    await vi.advanceTimersByTimeAsync(500);
    wanted = false;
    await vi.advanceTimersByTimeAsync(40);
    expect(await answer).toBe(false);
  });
});

test('a key is let go a little early, and earlier when it comes again', () => {
  expect(heldFor(1, false)).toBeCloseTo(0.96);
  expect(heldFor(4, false)).toBeCloseTo(3.96);
  expect(heldFor(0.5, true)).toBeCloseTo(0.43);
  expect(heldFor(4, true)).toBeCloseTo(3.88);
});

test('the tune is louder than the left hand, and a chord is not louder than one note', () => {
  expect(loudOf('r', 1)).toBeGreaterThan(loudOf('l', 1));
  expect(loudOf('l', 3)).toBeLessThan(loudOf('l', 1));
});
