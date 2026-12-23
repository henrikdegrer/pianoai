// Everything a piano player does, without a layout: what is chosen, what sounds, and what every button does. The layout
// in PianoPlayer.tsx uses it, and so can any other.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DOUBLE_TAP, useLatest, usePedal } from './hooks';
import { useScreenOn } from './host';
import { arrange, firstLevel, isChart, levelsOf, plays } from './music/arrange';
import { inOrder, limitTempo, musicOf } from './music/timing';
import type { Counted } from './playing';
import type { ScoreHandle } from './Score';
import { usePlaying } from './usePlaying';
import type { Hand, Level, PianoSong } from './types';

/** What the player chose. An app can keep this and hand it back the next time. */
export interface PlayerSettings {
  level: Level;
  tempo: number;
  words: boolean;
  /** So many steps smaller than the largest notes. An app keeps this for all songs together. */
  smaller: number;
  /** The hands that the player plays. The iPad plays the others. */
  mine: Record<Hand, boolean>;
}

export interface PlayerOptions {
  /** What was kept from the last time. */
  settings?: Partial<PlayerSettings>;
  /** Called after every change of the player's choices. */
  onSettings?: (settings: PlayerSettings) => void;
  /** The whole song was played to its end, with at least one hand by the player. */
  onPlayed?: (settings: PlayerSettings) => void;
}

/** A chord song of a few bars goes round until about so many have been played. */
const LONG_ENOUGH = 16;

/** The hands that are left for the iPad. */
const ipad = (mine: Record<Hand, boolean>) => ({ r: !mine.r, l: !mine.l });

/** One song at the piano. Another song needs a new key on the component that calls this. */
export function usePianoPlayer(song: PianoSong, { settings, onSettings, onPlayed }: PlayerOptions = {}) {
  const chart = isChart(song);
  const levels = levelsOf(song);
  // What was kept may be old or damaged, so only values that make sense are taken.
  const [level, setLevel] = useState<Level>(levels.find((one) => one.level === settings?.level)?.level ?? firstLevel(song));
  const [tempo, setTempo] = useState(limitTempo(settings?.tempo || song.learn));
  const [words, setWords] = useState(settings?.words ?? true);
  const [smaller, setSmaller] = useState(settings?.smaller ?? 0);
  const [mine, setMine] = useState(settings?.mine ?? { r: false, l: false });
  /** The first and last chosen bar as they were tapped. null is the whole song. */
  const [choice, setChoice] = useState<[number, number] | null>(null);
  const [picking, setPicking] = useState(false);
  const [fixing, setFixing] = useState<number | null>(null);
  const [fixed, setFixed] = useState(0);
  /** Where the music was stopped. It goes on from there. */
  const [stopped, setStopped] = useState<number | null>(null);
  const [count, setCount] = useState<Counted | null>(null);
  const [here, setHere] = useState<number | null>(null);
  const [chord, setChord] = useState({ bar: 0, at: 0 });
  const score = useRef<ScoreHandle>(null);
  const { state, trouble, play, stop, change } = usePlaying();
  useScreenOn(true);

  const arrangement = useMemo(() => arrange(song, level), [song, level]);
  const chosen = useMemo(() => choice && inOrder(choice), [choice]);
  const [from, to] = chosen ?? [stopped ?? 0, arrangement.bars.length - 1];
  /** A bar in which nobody plays. There is nothing to hear or to fix. */
  const isSilent = (bar: number) => [...arrangement.bars[bar].right, ...arrangement.bars[bar].left].every((step) => step.keys.length === 0);
  const music = useMemo(() => musicOf(arrangement, { first: from, last: to }), [arrangement, from, to]);
  const hands = useMemo(() => ({ r: plays(arrangement, 'r'), l: plays(arrangement, 'l') }), [arrangement]);
  const now = useMemo<PlayerSettings>(() => ({ level, tempo, words, smaller, mine }), [level, tempo, words, smaller, mine]);
  const latest = useLatest({ now, onSettings, onPlayed });

  // Tell the app what was changed, but not what it has just said itself.
  const first = useRef(now);
  useEffect(() => {
    if (now !== first.current) latest.current.onSettings?.(now);
  }, [now, latest]);

  /** A chord song of a few bars goes round, so it always begins at the beginning. */
  const rounds = chart ? Math.max(1, Math.floor(LONG_ENOUGH / arrangement.bars.length)) : 1;
  /** The bar that sounds, to go on from if the music is stopped there. */
  const place = useRef<number | null>(null);

  // Before the page is painted, so that "Play" is not seen for a moment where "Go on" belongs.
  useLayoutEffect(() => {
    if (state !== 'still') return;
    setCount(null);
    setHere(null);
    score.current?.dark();
    if (place.current !== null) setStopped(place.current);
    place.current = null;
  }, [state]);

  const start = () => {
    const whole = !chosen && from === 0;
    setPicking(false);
    score.current?.show(from);
    void play(music, {
      tempo,
      sounds: ipad(mine),
      rounds: chosen ? Infinity : whole ? rounds : 1,
      onCount: setCount,
      onBar: (bar) => {
        setHere(bar);
        // Not from the first bar, which is the beginning anyway, nor from a silent one at the end.
        place.current = !chosen && rounds === 1 && bar > 0 && !isSilent(bar) ? bar : null;
      },
      onNotes: (notes, next) => {
        const [{ bar, at }] = notes;
        // The notes that the player plays are not lit, only the bar they are in.
        if (chart) setChord({ bar, at: arrangement.bars[bar].chords.filter((one) => one.at <= at).at(-1)?.at ?? 0 });
        else score.current?.sounding(notes, next, ipad(latest.current.now.mine));
      },
      onRest: (hand) => score.current?.dark(hand),
      onEnd: () => {
        const { now: played, onPlayed: tell } = latest.current;
        place.current = null;
        setStopped(null);
        // A hand counts only when it had something to play on this level.
        const own = { r: played.mine.r && hands.r, l: played.mine.l && hands.l };
        if (whole && (own.r || own.l)) tell?.({ ...played, mine: own });
      },
    });
  };
  /** When "Fix a bar" was closed. The pedal that closed it must not start the song with a second press. */
  const closed = useRef(-Infinity);
  const press = () => {
    if (performance.now() - closed.current < DOUBLE_TAP) return;
    if (state === 'still') start();
    else stop();
  };
  /** Stops, and does not go on from there. */
  const leave = () => {
    stop();
    place.current = null;
    setStopped(null);
  };
  usePedal(fixing === null ? press : null);

  return {
    song, chart, levels, arrangement, music,
    level, tempo, words, smaller, mine,
    /** The song has words, which can be shown or not. */
    hasWords: arrangement.bars.some((bar) => bar.right.some((step) => step.word)),
    /** The hands that have something to play on this level. */
    hands,
    /** The chosen bars in order, or null for the whole song. While bars are chosen, they go round and round. */
    chosen,
    /** The bar where the music was stopped in the middle, or null. The next Play goes on from there. */
    stopped,
    /** The chosen bars have nothing to play. */
    silent: chosen !== null && Array.from({ length: to - from + 1 }, (_, i) => from + i).every(isSilent),
    /** still, loading or playing. */
    state,
    /** The beat of the count, while it counts. */
    count,
    /** The bar that sounds. */
    here,
    /** In a song with chords only: where the chord stands that sounds, or the first one that will sound. */
    chord: here === null ? { bar: from, at: 0 } : chord,
    /** What went wrong with the sound, in words for the player. */
    trouble,
    /** "Fix a bar" waits for a bar, or this bar is being fixed. */
    picking,
    fixing,
    /** Where the page opens: at the bar that was fixed last. */
    opensAt: fixed,
    /** For the ref of the Score. */
    score,
    /** Plays or stops. The pedal does the same. */
    press,
    stop,
    setLevel: (next: Level) => {
      stop();
      setLevel(next);
    },
    setWords: (next: boolean) => {
      stop();
      setWords(next);
    },
    /** Changes the size of the notes, also while it plays. */
    setSmaller,
    /** Changes the tempo, also while it plays. */
    setTempo: (next: number) => {
      const wanted = limitTempo(next);
      setTempo(wanted);
      change({ tempo: wanted });
    },
    /** Gives a hand to the player or back to the iPad, also while it plays. */
    changeHand: (hand: Hand) => {
      const next = { ...mine, [hand]: !mine[hand] };
      setMine(next);
      change({ sounds: ipad(next) });
      if (next[hand]) score.current?.dark(hand);
    },
    /** The first tap chooses a bar, a tap on another one makes it a range, and the next tap goes back to the whole song. */
    pickBar: (bar: number) => {
      if (picking) {
        if (isSilent(bar)) return;
        setPicking(false);
        setFixing(bar);
        return;
      }
      leave();
      setChoice(!choice ? [bar, bar] : choice[0] === choice[1] && bar !== choice[0] ? [choice[0], bar] : null);
    },
    /** Back to the whole song, from its beginning. */
    wholeSong: () => {
      leave();
      setChoice(null);
    },
    /** Fixes the first chosen bar, or asks for one. */
    fix: () => {
      stop();
      if (chosen) setFixing(chosen[0]);
      else setPicking(!picking);
    },
    endFix: () => {
      closed.current = performance.now();
      setFixed(fixing ?? 0);
      setFixing(null);
    },
  };
}

export type PianoPlayerState = ReturnType<typeof usePianoPlayer>;
