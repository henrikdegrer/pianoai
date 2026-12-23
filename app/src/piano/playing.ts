// Plays music in time and says what sounds. Sounds are handed to the device a moment before they are due, and can be
// taken back until they start. So the tempo, and who plays which hand, can change while the music goes on, and bars
// can be repeated for as long as the player likes without falling out of time.
import { countFrom, type Music } from './music/timing';
import type { Hand, Step } from './types';

/** A sound that was handed over. It can be taken back until it starts. */
export interface Voice {
  cancel(): void;
}

/** What makes the sound. The tests use one that only writes down what it is asked to play. */
export interface Instrument {
  /** The time in seconds. */
  now(): number;
  /** How much later the player hears what sounds now, in seconds. */
  late(): number;
  note(hand: Hand, key: number, at: number, length: number, loud: number): Voice;
  click(at: number, first: boolean): Voice;
  /** Lets everything that one hand is playing die away. */
  hush(hand: Hand): void;
  /** Stops all sound. */
  close(): void;
}

/** What the count shows. */
export interface Counted {
  /** The beat that sounds now, from 1. */
  now: number;
  /** The beat on which the music begins, if that is inside this bar. 3.5 is between 3 and 4. */
  entry: number | null;
}

export interface PlayingOptions {
  tempo: number;
  /** Which hands the iPad plays. In a bar where it has nothing to play, it clicks on every beat. */
  sounds: Record<Hand, boolean>;
  /** Count before the music begins. */
  count?: boolean;
  /** How often the music goes round. Infinity goes on until stop() is called. */
  rounds?: number;
  /** A beat of the count. It is null when the count is over. */
  onCount?: (count: Counted | null) => void;
  /** A bar begins, from 0. The pickup belongs to the first one. */
  onBar?: (bar: number) => void;
  /** What starts now in both hands, and what comes after it. */
  onNotes?: (now: Step[], next: Step | null) => void;
  /** A hand has let go of its keys and has nothing to play now. */
  onRest?: (hand: Hand) => void;
  /** The music has come to its end. This is not called after stop(). */
  onEnd?: () => void;
}

/** Something that happens at a set beat: a beat of the bar, notes that start, or a hand that comes to rest. */
interface Cue {
  at: number;
  /** The beat of the bar, from 1. */
  beat?: number;
  /** The bar that this beat begins. */
  bar?: number;
  notes?: Step[];
  rest?: Hand;
}

/** A cue that was handed over, with its place on the line of beats that runs through all rounds. */
interface Handed {
  cue: Cue;
  index: number;
  place: number;
  voices: Voice[];
}

/** From pressing play to the first sound, in seconds. */
const SOON = 0.12;
/** How far ahead sounds are handed over. */
const AHEAD = 0.4;
/** A change begins this much later, so that nothing starts in the past. */
const MARGIN = 0.03;
const EVERY = 20; // milliseconds between two looks at the clock

const LOUD: Record<Hand, number> = { r: 0.85, l: 0.45 };
const near = 1e-6;

export class Playing {
  /** What happens in the first round, with the count, and in every round after it. */
  private readonly cues: Cue[];
  private readonly later: Cue[];
  /** The steps whose key comes again right after them. */
  private readonly again: Set<Step>;
  /** What is handed over next: number `index` of all cues, counted through the rounds. */
  private index = 0;
  private handed: Handed[] = [];
  /** At second `time` the music is at `place`, and goes on from there at `tempo`. */
  private anchor: { time: number; place: number; tempo: number };
  private sounds: Record<Hand, boolean>;
  private readonly rounds: number;
  private timer: ReturnType<typeof setInterval> | null = null;
  private counting: 'over' | 'before' | 'entry' = 'before';
  /** The bar that was told last. */
  private bar: number | null = null;
  private over = false;

  constructor(
    private readonly instrument: Instrument,
    private readonly music: Music,
    private readonly options: PlayingOptions,
  ) {
    const from = options.count === false ? music.begin : countFrom(music);
    this.sounds = options.sounds;
    this.rounds = options.rounds ?? 1;
    this.cues = cuesOf(music, from);
    this.later = cuesOf(music, 0);
    this.again = repeatedIn(music);
    this.anchor = { time: instrument.now() + SOON, place: from, tempo: options.tempo };
  }

  start() {
    this.look();
    this.timer = setInterval(() => this.look(), EVERY);
  }

  stop() {
    if (this.over) return;
    this.finish();
    this.instrument.close();
  }

  setTempo(tempo: number) {
    if (tempo === this.anchor.tempo || this.over) return;
    this.change(() => {
      this.anchor.tempo = tempo;
    });
  }

  /** Says anew which hands the iPad plays. */
  setSounds(sounds: Record<Hand, boolean>) {
    if (this.over) return;
    for (const hand of ['r', 'l'] as const) if (this.sounds[hand] && !sounds[hand]) this.instrument.hush(hand);
    this.change(() => {
      this.sounds = sounds;
    });
  }

  /** Looks at the clock: hands over what is due soon, and says what sounds now. The timer calls it. */
  look() {
    if (this.over) return;
    this.handOver();
    const now = this.placeAt(this.instrument.now() - this.instrument.late());
    while (this.handed.length && this.handed[0].place <= now + near) {
      const { cue, index } = this.handed.shift()!;
      this.tell(cue, index);
      if (this.over) return; // stopped by what was told
    }
    if (now >= this.rounds * this.music.length) {
      this.finish();
      this.options.onEnd?.();
    }
  }

  // ---- Inside ----

  private finish() {
    this.over = true;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.handed = [];
  }

  private placeAt(time: number) {
    return this.anchor.place + ((time - this.anchor.time) * this.anchor.tempo) / 60;
  }

  private timeOf(place: number) {
    return this.anchor.time + ((place - this.anchor.place) * 60) / this.anchor.tempo;
  }

  /** Cue number `index` through all rounds, and its place on the line of beats. Later rounds begin at beat 0. */
  private cueAt(index: number): { cue: Cue; place: number } | null {
    const { cues, later, music, rounds } = this;
    if (index < cues.length) return { cue: cues[index], place: cues[index].at };
    const i = index - cues.length;
    const round = 1 + Math.floor(i / later.length);
    if (round >= rounds) return null;
    const cue = later[i % later.length];
    return { cue, place: round * music.length + cue.at };
  }

  private handOver() {
    const { instrument, music } = this;
    const now = instrument.now();
    for (let next = this.cueAt(this.index); next; next = this.cueAt(this.index)) {
      const { cue, place } = next;
      const at = this.timeOf(place);
      if (at > now + AHEAD) return;
      const voices: Voice[] = [];
      // After a pause of the page some cues are late. Their time has passed, so they make no sound.
      if (at >= now - 0.05) {
        if (cue.beat !== undefined && (place < music.begin || !this.audible(cue.at))) voices.push(instrument.click(at, cue.beat === 1));
        for (const step of cue.notes ?? []) {
          if (!this.sounds[step.hand]) continue;
          const full = (step.beats * 60) / this.anchor.tempo;
          // A key that comes again at once has to be let go in time, or it is not heard twice.
          const early = this.again.has(step) ? Math.min(0.14 * full, 0.12) : Math.min(0.04 * full, 0.04);
          // A chord is several notes at once, so each of them is softer.
          const loud = LOUD[step.hand] / step.keys.length ** 0.4;
          for (const key of step.keys) voices.push(instrument.note(step.hand, key, at, full - early, loud));
        }
      }
      this.handed.push({ cue, index: this.index, place, voices });
      this.index++;
    }
  }

  /** The iPad plays something in the bar of this beat. In a bar without any notes it depends on the whole music. */
  private audible(at: number) {
    const { notes, barLine, beatsPerBar } = this.music;
    const bar = (beat: number) => Math.floor((beat - barLine) / beatsPerBar + near);
    const here = notes.filter(({ start }) => bar(start) === bar(at));
    return (here.length ? here : notes).some(({ step }) => this.sounds[step.hand]);
  }

  private tell(cue: Cue, index: number) {
    if (this.counting !== 'over' && index < this.cues.length && this.count(cue)) return;
    const bar = Math.max(0, cue.bar ?? cue.notes?.[0].bar ?? this.bar ?? this.music.firstBar);
    if (bar !== this.bar) {
      this.bar = bar;
      this.options.onBar?.(bar);
    }
    if (cue.rest) this.options.onRest?.(cue.rest);
    if (cue.notes) this.options.onNotes?.(cue.notes, this.nextNote(index));
  }

  /**
   * Tells the count. Returns true while only the count sounds. When the music begins inside a bar, the count stays for
   * that one beat, so that its number is lit just when the player comes in.
   */
  private count(cue: Cue): boolean {
    const { begin, barLine, beatsPerBar } = this.music;
    /** The beat of the bar on which the music begins, from 1. Between two beats it is 3.5. */
    const entry = ((((begin - barLine) % beatsPerBar) + beatsPerBar) % beatsPerBar) + 1;
    if (cue.at < begin - near) {
      if (cue.beat === undefined) return true;
      // The number is marked in the bar where the music begins, and not in the bars before it.
      const left = begin - cue.at;
      this.options.onCount?.({ now: cue.beat, entry: entry > 1 && Math.abs(cue.beat + left - entry) < near ? entry : null });
      return true;
    }
    if (entry > 1 && cue.at < Math.floor(begin + near) + 1 - near) {
      if (this.counting === 'before' && this.options.count !== false) this.options.onCount?.({ now: entry, entry });
      this.counting = 'entry';
      return false;
    }
    this.counting = 'over';
    if (this.options.count !== false) this.options.onCount?.(null);
    return false;
  }

  private nextNote(index: number): Step | null {
    for (let i = index + 1, next = this.cueAt(i); next; next = this.cueAt(++i)) if (next.cue.notes) return next.cue.notes[0];
    return null;
  }

  /** Changes something while the music goes on: what has not started yet is taken back and handed over again. */
  private change(apply: () => void) {
    const time = this.instrument.now() + MARGIN;
    const place = this.placeAt(time);
    const back = this.handed.filter((one) => one.place > place);
    for (const { voices } of back) for (const voice of voices) voice.cancel();
    if (back.length) this.index = back[0].index;
    this.handed = this.handed.filter((one) => one.place <= place);
    // Before the first sound there is nothing to go on from: the start stays where it is.
    if (time > this.anchor.time) this.anchor = { ...this.anchor, time, place };
    apply();
    this.look();
  }
}

/** Everything that happens in one round from beat `from` on, in order. */
function cuesOf(music: Music, from: number): Cue[] {
  const cues: Cue[] = [];
  const { barLine, beatsPerBar, firstBar } = music;
  // The beats are counted from the bar line, also when the music begins between two of them.
  for (let at = barLine - Math.ceil((barLine - from) / beatsPerBar) * beatsPerBar; at < music.length - near; at++) {
    const beat = ((((at - barLine) % beatsPerBar) + beatsPerBar) % beatsPerBar) + 1;
    if (at >= from - near) cues.push({ at, beat, bar: at >= barLine && beat === 1 ? firstBar + (at - barLine) / beatsPerBar : undefined });
  }
  const starts = new Map<number, Step[]>();
  for (const { start, step } of music.notes) starts.set(start, [...(starts.get(start) ?? []), step]);
  for (const [at, notes] of starts) cues.push({ at, notes });
  for (const hand of ['r', 'l'] as const) {
    const own = music.notes.filter(({ step }) => step.hand === hand);
    own.forEach(({ start, step }, i) => {
      const end = start + step.beats;
      if (end < (own[i + 1]?.start ?? music.length) - near) cues.push({ at: end, rest: hand });
    });
  }
  // At the same moment the beat comes first and the notes last.
  const order = (cue: Cue) => (cue.beat !== undefined ? 0 : cue.rest ? 1 : 2);
  return cues.sort((a, b) => a.at - b.at || order(a) - order(b));
}

/** The steps after which the same hand strikes one of their keys again without a rest between. */
function repeatedIn({ notes }: Music): Set<Step> {
  const again = new Set<Step>();
  for (const hand of ['r', 'l'] as const) {
    const steps = notes.filter(({ step }) => step.hand === hand);
    steps.forEach(({ start, step }, i) => {
      const next = steps[i + 1];
      if (next && next.start - (start + step.beats) < near && next.step.keys.some((key) => step.keys.includes(key))) again.add(step);
    });
  }
  return again;
}
