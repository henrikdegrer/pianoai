// The piano sound: recorded notes of a grand piano, and a click for the beat. The recordings are three semitones apart;
// the keys between them are the nearest recording played slightly faster or slower.
import { audio, giveUpAudio } from './host';
import { recordingFor } from './music/keys';
import type { Instrument, Voice } from './playing';
import type { Hand } from './types';

const files = import.meta.glob<string>('./recordings/*.mp3', { eager: true, query: '?url', import: 'default' });

interface Recording {
  buffer: AudioBuffer;
  /** What makes it as loud as the others. As they were recorded, C5 is far softer than C4. */
  even: number;
}

/** How loud a recording is where it counts, just after the hammer strikes. */
function loudness(buffer: AudioBuffer): number {
  const start = buffer.getChannelData(0).subarray(0, Math.round(buffer.sampleRate * 0.4));
  return Math.sqrt(start.reduce((sum, x) => sum + x * x, 0) / start.length);
}

/** The recordings by the number of their key. */
let recordings = new Map<number, Recording>();
let loading: Promise<void> | null = null;

/** Fetches the recordings, once. Fails when they cannot be read or the browser has no sound; the next call tries again. */
export function loadPiano(): Promise<void> {
  const ctx = audio();
  if (!ctx) return Promise.reject(new Error('This browser has no sound'));
  loading ??= Promise.all(
    Object.entries(files).map(async ([path, url]) => {
      const reply = await fetch(url);
      if (!reply.ok) throw new Error(`${path}: ${reply.status}`);
      const buffer = await ctx.decodeAudioData(await reply.arrayBuffer());
      return { key: Number(path.match(/(\d+)\.mp3$/)![1]), buffer, loud: loudness(buffer) };
    }),
  ).then(
    (all) => {
      const middle = all.map((one) => one.loud).sort((a, b) => a - b)[Math.floor(all.length / 2)];
      recordings = new Map(all.map(({ key, buffer, loud }) => [key, { buffer, even: middle / loud }]));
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
    if (!recordings.size) return { cancel() {} };
    const { from, speed } = recordingFor(key, [...recordings.keys()]);
    const { buffer, even } = recordings.get(from)!;
    const start = Math.max(at, ctx.currentTime);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = speed;
    const volume = ctx.createGain();
    const level = loud * even;
    volume.gain.setValueAtTime(level, start);
    volume.gain.setValueAtTime(level, start + length);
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

/** The iPad gives no sound right now. */
export class Asleep extends Error {}

/** How long to wait for the sound to wake up, and how often to look. In milliseconds. */
const PATIENCE = 2000;
const LOOK = 20;

/**
 * Waits until the clock of the speaker moves. Call audio() in the tap before. After a phone call, or when the app was
 * put away, Safari can leave the clock standing, even in the state "running", and music would wait for ever. It also
 * says no to waking up while the finger is still on the screen, so it is asked again.
 */
export async function awake(): Promise<void> {
  const ctx = audio();
  if (!ctx) throw new Asleep();
  const from = ctx.currentTime;
  for (let look = 1; look <= PATIENCE / LOOK; look++) {
    if (ctx.state === 'running' && ctx.currentTime > from) return;
    if (ctx.state !== 'running') {
      if (look % 5 === 0) void ctx.resume().catch(() => {});
    } else if (look === 15) void ctx.suspend().catch(() => {}); // it says that it runs, but it stands: put it to sleep first
    await new Promise((done) => setTimeout(done, LOOK));
  }
  giveUpAudio();
  fingers = null;
  throw new Asleep();
}

let fingers: Piano | null = null;
/** Sounds one key at once, for the drawn keyboard. Loads the piano first if that has not happened yet. */
export async function pressKey(key: number, hand: Hand = 'r', length = 0.9) {
  audio(); // still inside the tap
  await Promise.all([loadPiano(), awake()]);
  fingers ??= new Piano();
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
