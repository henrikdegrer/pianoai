// The recorded piano: loads the recordings and strikes a key. It takes the way to the speaker from whoever calls it, so
// that an app with a clock of its own can use the same piano.
import { recordingFor } from './music/keys';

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

/** Fetches the recordings, once. Fails when they cannot be read; the next call tries again. */
export function loadRecordings(ctx: AudioContext): Promise<void> {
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

/** How long a note takes to die away when the key is let go, in seconds. */
const FADE = 0.22;

/** How loud each hand plays. A chord is several notes at once, so each of them is softer. */
const LOUD = { r: 0.85, l: 0.45 };
export const loudOf = (hand: 'r' | 'l', keys: number) => LOUD[hand] / keys ** 0.4;

/**
 * How long a key is held, for a note that lasts `full` seconds. It is let go a moment early, and a key that comes again
 * at once has to be let go in time, or it is not heard twice.
 */
export const heldFor = (full: number, again: boolean) => full - (again ? Math.min(0.14 * full, 0.12) : Math.min(0.04 * full, 0.04));

/**
 * Strikes a key at a time of the speaker's clock and lets it go `length` seconds later. null while the recordings are not
 * there. The sound stops by itself at `end`.
 */
export function strike(ctx: AudioContext, out: AudioNode, key: number, at: number, length: number, loud: number): { source: AudioBufferSourceNode; end: number } | null {
  if (!recordings.size) return null;
  const { from, speed } = recordingFor(key, [...recordings.keys()]);
  const { buffer, even } = recordings.get(from)!;
  const start = Math.max(at, ctx.currentTime);
  const end = start + length + FADE;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = speed;
  const volume = ctx.createGain();
  volume.gain.setValueAtTime(loud * even, start);
  volume.gain.setValueAtTime(loud * even, start + length);
  volume.gain.exponentialRampToValueAtTime(0.001, end);
  source.connect(volume).connect(out);
  source.start(start);
  source.stop(end);
  return { source, end };
}

let speaker: { ctx: AudioContext; input: AudioNode } | null = null;
/** The last stop before the speaker. It keeps many notes at once from getting too loud. */
export function output(ctx: AudioContext): AudioNode {
  if (speaker?.ctx !== ctx) {
    const input = ctx.createDynamicsCompressor();
    input.connect(ctx.destination);
    speaker = { ctx, input };
  }
  return speaker.input;
}

/** How often to look whether the speaker is awake, and when it is time to say that it takes long. In milliseconds. */
const LOOK = 20;
const LONG = 2000;

/**
 * Waits until the clock of the speaker moves. Resume it in the tap before. After a phone call, or when the app was put
 * away, Safari can leave the clock standing, even in the state "running", and music would never begin. It also says no to
 * waking up while the finger is still on the screen, so it is asked again and again. `wanted` says whether somebody still
 * waits for the sound; otherwise the answer is false. `long` is called once when it takes long.
 */
export async function moves(ctx: AudioContext, wanted: () => boolean, long?: () => void): Promise<boolean> {
  const from = ctx.currentTime;
  for (let look = 1; wanted(); look++) {
    if (ctx.state === 'running' && ctx.currentTime > from) return true;
    if (ctx.state !== 'running') {
      if (look % 5 === 0) void ctx.resume().catch(() => {});
    } else if (look === 15) void ctx.suspend().catch(() => {}); // it says that it runs, but it stands: put it to sleep first
    if (look === LONG / LOOK) long?.();
    await new Promise((done) => setTimeout(done, LOOK));
  }
  return false;
}
