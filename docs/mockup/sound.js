// The piano sound: recorded notes from a grand piano, a count-in, and a schedule that tells the
// screen which notes are sounding. The recordings are three semitones apart; the notes between
// them are the nearest recording played slightly faster or slower.

const RECORDED = [36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84];
const AHEAD = 0.12; // seconds between pressing play and the first sound

/** Tells the iPad what kind of sound this is. As "playback" it is also heard when Silent Mode is on. */
export function soundKind(type) {
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* only Safari has this */ }
}

// A page inside another page, such as a private Claude page.
const inside = window !== window.top;

/** One second of silence, over and over. */
function silence() {
  const wav = new Uint8Array(8044).fill(128);
  const head = new DataView(wav.buffer);
  const text = (at, s) => [...s].forEach((c, i) => { wav[at + i] = c.charCodeAt(0); });
  text(0, 'RIFF');
  head.setUint32(4, 8036, true);
  text(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true); // plain sound
  head.setUint16(22, 1, true); // one channel
  head.setUint32(24, 8000, true);
  head.setUint32(28, 8000, true);
  head.setUint16(32, 1, true);
  head.setUint16(34, 8, true);
  text(36, 'data');
  head.setUint32(40, 8000, true);
  const audio = new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })));
  audio.loop = true;
  return audio;
}

export class Piano {
  constructor(folder) {
    this.folder = folder;
    this.ctx = null;
    this.buffers = new Map();
    this.loading = null;
    this.live = new Set();
    this.run = 0;
    this.quiet = null; // the silent sound of wake()
    this.asked = 0; // counts every play and stop, so that a stop also counts while the sound loads
    this.end = 0; // when the music that plays now is over
    this.volume = 1;
  }

  /** Must be called from a tap, because the iPad only lets sound start then. */
  wake() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      soundKind('playback');
      this.ctx = new Ctx();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.volume;
      const soft = this.ctx.createDynamicsCompressor();
      this.out.connect(soft).connect(this.ctx.destination);
    }
    // Inside another page the iPad ignores soundKind(), and Silent Mode would mute the piano. While an
    // ordinary sound plays, even a silent one, it treats everything as music.
    if (inside && (this.quiet ??= silence()).paused) this.quiet.play().catch(() => {});
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  load() {
    const ctx = this.wake();
    if (!ctx) return Promise.reject(new Error('no sound'));
    this.loading ??= Promise.all(RECORDED.map(async (midi) => {
      const reply = await fetch(`${this.folder}/${midi}.mp3`);
      if (!reply.ok) throw new Error(`sound ${midi}`);
      const data = await reply.arrayBuffer();
      // The older callback form also works in every version of Safari.
      this.buffers.set(midi, await new Promise((done, fail) => ctx.decodeAudioData(data, done, fail)));
    })).catch((error) => { this.loading = null; throw error; });
    return this.loading;
  }

  /** One note. when: in seconds on the audio clock, or 0 for now. fade: how long it takes to die away. */
  note(midi, when = 0, length = 0.8, loud = 0.7, ring = false, fade = 0.22) {
    const { ctx } = this;
    if (!ctx) return;
    const from = RECORDED.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a));
    const buffer = this.buffers.get(from);
    if (!buffer) return;
    const at = Math.max(when, ctx.currentTime);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = 2 ** ((midi - from) / 12);
    const end = at + (ring ? Math.max(length, 2.6) : length);
    gain.gain.setValueAtTime(loud, at);
    gain.gain.setValueAtTime(loud, end);
    gain.gain.exponentialRampToValueAtTime(0.001, end + (ring ? 0.9 : fade));
    source.connect(gain).connect(this.out);
    source.start(at);
    source.stop(end + 1);
    this.live.add(source);
    source.onended = () => this.live.delete(source);
  }

  click(when, strong) {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = strong ? 1500 : 1000;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.5, when + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
    osc.connect(gain).connect(this.out);
    osc.start(when);
    osc.stop(when + 0.1);
    this.live.add(osc);
    osc.onended = () => this.live.delete(osc);
  }

  stop() {
    this.run++;
    this.asked++;
    this.end = 0;
    for (const source of this.live) { try { source.stop(); } catch { /* it had not started */ } }
    this.live.clear();
  }

  /**
   * Plays notes and reports back in time with the sound.
   * notes: [{ at, beats, midi, hand }] in beats. mute: { r, l }. countIn: beats to count first.
   * barAt: the beat of the first bar line, which comes later when the tune starts with a pickup.
   * gap: beats of silence before the next note, for separate notes.
   * onBeat(i, count) during the count-in (i is negative) and the music, onNotes(list) when notes start.
   * round: more follows, so the answer comes a little before the end. after: starts exactly where the last
   * music ends, without stopping it. Together they repeat bars without falling out of time.
   * Resolves true when it reached the end and false when it was stopped.
   */
  async play(notes, { tempo = 80, length, countIn = 0, beatsPerBar = 4, barAt = 0, gap = 0, mute = {}, loud = {}, clicks = false, ring = false, round = false, after = false, onBeat, onNotes } = {}) {
    const asked = ++this.asked;
    await this.load();
    if (asked !== this.asked) return false;
    const { ctx } = this;
    const joins = after && this.end > ctx.currentTime;
    const from = joins ? this.end : ctx.currentTime + AHEAD;
    if (!joins) this.stop();
    const mine = this.run;
    const beat = 60 / tempo;
    const start = from + countIn * beat;
    const total = length ?? Math.max(0, ...notes.map((n) => n.at + n.beats));
    const end = start + total * beat;
    this.end = end;
    const marks = [];
    for (let i = -countIn; i < total - 1e-9; i++) {
      const count = Math.round((((i - barAt) % beatsPerBar) + beatsPerBar) % beatsPerBar) % beatsPerBar;
      if (i < 0 || clicks) this.click(start + i * beat, count === 0);
      marks.push({ t: start + i * beat, beat: i, count: count + 1 });
    }
    const groups = new Map();
    for (const n of notes) {
      if (!mute[n.hand]) this.note(n.midi, start + n.at * beat, Math.max(0.12, (gap ? Math.max(n.beats - gap, n.beats * 0.6) : n.beats * 0.96) * beat), (n.hand === 'l' ? 0.42 : 0.85) * (loud[n.hand] ?? 1), ring, gap ? 0.12 : 0.22);
      if (!groups.has(n.at)) groups.set(n.at, []);
      groups.get(n.at).push(n);
    }
    for (const [at, list] of groups) marks.push({ t: start + at * beat, notes: list });
    marks.sort((a, b) => a.t - b.t);
    return new Promise((done) => {
      let i = 0;
      const tick = () => {
        if (mine !== this.run) { done(false); return; }
        while (i < marks.length && marks[i].t <= ctx.currentTime + 0.01) {
          const m = marks[i++];
          if (m.notes) onNotes?.(m.notes);
          else onBeat?.(m.beat, m.count);
        }
        if (round && ctx.currentTime >= end - 0.15) done(true);
        if (ctx.currentTime >= end) { done(true); return; }
        setTimeout(tick, 16);
      };
      tick();
    });
  }
}
