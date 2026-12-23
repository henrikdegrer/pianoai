// The piano for one piece of music, and a click for the beat. The recordings are in voice.ts.
import { audio } from './host';
import type { Instrument, Voice } from './playing';
import type { Hand } from './types';
import { loadRecordings, moves, output, strike } from './voice';

/** Fetches the recordings, once. Fails when they cannot be read or the browser has no sound; the next call tries again. */
export function loadPiano(): Promise<void> {
  const ctx = audio();
  return ctx ? loadRecordings(ctx) : Promise.reject(new Error('This browser has no sound'));
}

/** Waits until the sound can start. Call audio() in the tap before. See moves() for `wanted` and `long`. */
export async function awake(wanted: () => boolean, long: () => void): Promise<boolean> {
  const ctx = audio();
  return ctx !== null && moves(ctx, wanted, long);
}

/** How long a sound takes to stop when the player says stop. */
const CUT = 0.08;

/** A piano for one piece of music. Each hand and the click have a way out of their own, so each can fall silent alone. */
export class Piano implements Instrument {
  private readonly ctx: AudioContext;
  private readonly outs = new Map<Hand | 'click', GainNode>();
  private readonly sources = new Set<AudioScheduledSourceNode>();

  constructor() {
    const ctx = audio();
    if (!ctx) throw new Error('This browser has no sound');
    this.ctx = ctx;
  }

  now() {
    return this.ctx.currentTime;
  }

  late() {
    // Not every browser knows this. With headphones without a wire it can be a fifth of a second.
    return this.ctx.outputLatency || this.ctx.baseLatency || 0;
  }

  note(hand: Hand, key: number, at: number, length: number, loud: number): Voice {
    const struck = strike(this.ctx, this.out(hand), key, at, length, loud);
    return struck ? this.keep(struck.source) : { cancel() {} };
  }

  click(at: number, first: boolean): Voice {
    const { ctx } = this;
    const start = Math.max(at, ctx.currentTime);
    const tone = ctx.createOscillator();
    tone.type = 'triangle';
    tone.frequency.value = first ? 1500 : 1000;
    const volume = ctx.createGain();
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.5, start + 0.002);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.07);
    tone.connect(volume).connect(this.out('click'));
    tone.start(start);
    tone.stop(start + 0.1);
    return this.keep(tone);
  }

  hush(hand: Hand) {
    const out = this.outs.get(hand);
    // What this hand plays later goes through a new way out.
    this.outs.delete(hand);
    out?.gain.setTargetAtTime(0, this.ctx.currentTime, CUT / 4);
  }

  close() {
    const now = this.ctx.currentTime;
    for (const out of this.outs.values()) out.gain.setTargetAtTime(0, now, CUT / 4);
    this.outs.clear();
    for (const source of this.sources) source.stop(now + CUT);
    this.sources.clear();
  }

  private out(what: Hand | 'click'): GainNode {
    let out = this.outs.get(what);
    if (!out) {
      out = this.ctx.createGain();
      out.connect(output(this.ctx));
      this.outs.set(what, out);
    }
    return out;
  }

  private keep(source: AudioScheduledSourceNode): Voice {
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
    return {
      cancel: () => {
        source.stop();
        source.disconnect();
        this.sources.delete(source);
      },
    };
  }
}

let fingers: Piano | null = null;
/** Counts the keys that were tapped, so that only the last one sounds when the speaker wakes up. */
let taps = 0;
/** Sounds one key at once, for the drawn keyboard. Loads the piano first if that has not happened yet. */
export async function pressKey(key: number, hand: Hand = 'r', length = 0.9) {
  const tap = ++taps;
  const ctx = audio(); // still inside the tap
  await loadPiano();
  if (ctx && ctx.state !== 'running' && !await moves(ctx, () => tap === taps)) return;
  fingers ??= new Piano();
  fingers.note(hand, key, 0, length, 0.75);
}

/** Calls back when the device takes the sound away, as for a phone call. Returns how to stop listening. */
export function onSoundLost(lost: () => void): () => void {
  const ctx = audio();
  if (!ctx) return () => {};
  // Sound that wakes up after another app had it goes through "suspended" first. Only what has run can be lost.
  let ran = ctx.state === 'running';
  const changed = () => {
    if (ctx.state === 'running') ran = true;
    else if (ran) lost();
  };
  ctx.addEventListener('statechange', changed);
  return () => ctx.removeEventListener('statechange', changed);
}
