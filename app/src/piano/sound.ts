// The piano sound: recorded notes of a grand piano, and a click for the beat. The recordings are three semitones apart;
// the keys between them are the nearest recording played slightly faster or slower.
import { audio } from './host';
import type { Hand } from './types';
import type { Instrument, Voice } from './playing';

const files = import.meta.glob<string>('./recordings/*.mp3', { eager: true, query: '?url', import: 'default' });

interface Recording {
  key: number;
  buffer: AudioBuffer;
}

let recordings: Recording[] = [];
let loading: Promise<void> | null = null;

export const pianoIsLoaded = () => recordings.length > 0;

/** Fetches the recordings, once. Fails when they cannot be read or the browser has no sound; the next call tries again. */
export function loadPiano(): Promise<void> {
  const ctx = audio();
  if (!ctx) return Promise.reject(new Error('This browser has no sound'));
  loading ??= Promise.all(
    Object.entries(files).map(async ([path, url]): Promise<Recording> => {
      const reply = await fetch(url);
      if (!reply.ok) throw new Error(`${path}: ${reply.status}`);
      return { key: Number(path.match(/(\d+)\.mp3$/)![1]), buffer: await ctx.decodeAudioData(await reply.arrayBuffer()) };
    }),
  ).then(
    (all) => {
      recordings = all;
    },
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

let speaker: { ctx: AudioContext; input: AudioNode } | null = null;
/** The last stop before the speaker. It keeps many notes at once from getting too loud. */
function output(ctx: AudioContext): AudioNode {
  if (speaker?.ctx !== ctx) {
    const input = ctx.createDynamicsCompressor();
    input.connect(ctx.destination);
    speaker = { ctx, input };
  }
  return speaker.input;
}

/** How long a note takes to die away when the key is let go, in seconds. */
const FADE = 0.22;
/** How long a sound takes to stop when the player says stop. */
const CUT = 0.08;

/** A piano for one piece of music. Each hand and the click have a way out of their own, so each can fall silent alone. */
export class Piano implements Instrument {
  private readonly ctx: AudioContext;
  private readonly outs = new Map<Hand | 'click', GainNode>();
  private readonly sources = new Set<AudioScheduledSourceNode>();

  /** Wakes the speaker, so the first one has to be made in a tap. */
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
    const { ctx } = this;
    const from = recordings.reduce<Recording | null>((best, one) => (!best || Math.abs(one.key - key) < Math.abs(best.key - key) ? one : best), null);
    if (!from) return { cancel() {} };
    const start = Math.max(at, ctx.currentTime);
    const source = ctx.createBufferSource();
    source.buffer = from.buffer;
    source.playbackRate.value = 2 ** ((key - from.key) / 12);
    const volume = ctx.createGain();
    volume.gain.setValueAtTime(loud, start);
    volume.gain.setValueAtTime(loud, start + length);
    volume.gain.exponentialRampToValueAtTime(0.001, start + length + FADE);
    source.connect(volume).connect(this.out(hand));
    return this.play(source, start, start + length + FADE);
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
    return this.play(tone, start, start + 0.1);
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

  private play(source: AudioScheduledSourceNode, start: number, end: number): Voice {
    source.start(start);
    source.stop(end);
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
/** Sounds one key at once, for the drawn keyboard. Loads the piano first if that has not happened yet. */
export async function pressKey(key: number, hand: Hand = 'r', length = 0.9) {
  fingers ??= new Piano();
  audio(); // still inside the tap
  await loadPiano();
  fingers.note(hand, key, 0, length, 0.75);
}

/** Calls back when the device takes the sound away, as for a phone call. Returns how to stop listening. */
export function onSoundLost(lost: () => void): () => void {
  const ctx = audio();
  if (!ctx) return () => {};
  const changed = () => {
    if (ctx.state !== 'running') lost();
  };
  ctx.addEventListener('statechange', changed);
  return () => ctx.removeEventListener('statechange', changed);
}
