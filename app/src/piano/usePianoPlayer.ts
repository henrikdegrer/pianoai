// Everything a piano player does, without a layout: what is chosen, what sounds, and what every button does. The layout
// in PianoPlayer.tsx uses it, and so can any other.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLatest, usePedal } from './hooks';
import { useScreenOn } from './host';
import { arrange, isChart, levelsOf, plays } from './music/arrange';
import { inOrder, limitTempo, musicOf } from './music/timing';
import type { ScoreHandle } from './Score';
import { usePlaying } from './usePlaying';
import type { Hand, Level, PianoSong } from './types';

/** What the player chose. An app can keep this and hand it back the next time. */
export interface PlayerSettings {
  level: Level;
  tempo: number;
  words: boolean;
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

/** The hands that are left for the iPad. */
const ipad = (mine: Record<Hand, boolean>) => ({ r: !mine.r, l: !mine.l });

/** One song at the piano. Another song needs a new key on the component that calls this. */
export function usePianoPlayer(song: PianoSong, { settings, onSettings, onPlayed }: PlayerOptions = {}) {
  const chart = isChart(song);
  const levels = levelsOf(song);
  // What was kept may be old or damaged, so only values that make sense are taken.
  const [level, setLevel] = useState<Level>(levels.find((one) => one.level === settings?.level)?.level ?? 1);
  const [tempo, setTempo] = useState(limitTempo(settings?.tempo || song.learn));
  const [words, setWords] = useState(settings?.words ?? true);
  const [mine, setMine] = useState(settings?.mine ?? { r: false, l: false });
  /** The first and last chosen bar as they were tapped. null is the whole song. */
  const [choice, setChoice] = useState<[number, number] | null>(null);
  const [picking, setPicking] = useState(false);
  const [fixing, setFixing] = useState<number | null>(null);
  const [fixed, setFixed] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const [here, setHere] = useState<number | null>(null);
  const [chord, setChord] = useState({ bar: 0, at: 0 });
  const score = useRef<ScoreHandle>(null);
  const { state, trouble, play, stop, playing } = usePlaying();
  useScreenOn();

  const arrangement = useMemo(() => arrange(song, level), [song, level]);
  const chosen = useMemo(() => choice && inOrder(choice), [choice]);
  const [from, to] = chosen ?? [0, arrangement.bars.length - 1];
  const music = useMemo(() => musicOf(arrangement, { first: from, last: to }), [arrangement, from, to]);
  const hands = useMemo(() => ({ r: plays(arrangement, 'r'), l: plays(arrangement, 'l') }), [arrangement]);
  const now = useMemo<PlayerSettings>(() => ({ level, tempo, words, mine }), [level, tempo, words, mine]);
  const latest = useLatest({ now, onSettings, onPlayed });

  // Tell the app what was changed, but not what it has just said itself.
  const first = useRef(now);
  useEffect(() => {
    if (now !== first.current) latest.current.onSettings?.(now);
  }, [now, latest]);

  useEffect(() => {
    if (state !== 'still') return;
    setCount(null);
    setHere(null);
    score.current?.dark();
  }, [state]);

  const start = () => {
    setPicking(false);
    score.current?.show(from);
    void play(music, {
      tempo,
      sounds: ipad(mine),
      round: chosen !== null,
      onCount: setCount,
      onBar: setHere,
      onNotes: (notes, next) => {
        const [{ bar, at }] = notes;
        // The notes that the player plays are not lit, only the bar they are in.
        if (chart) setChord({ bar, at: arrangement.bars[bar].chords.filter((one) => one.at <= at).at(-1)?.at ?? 0 });
        else score.current?.sounding(notes, next, ipad(latest.current.now.mine));
      },
      onRest: (hand) => score.current?.dark(hand),
      onEnd: () => {
        const { now: played, onPlayed: tell } = latest.current;
        // A hand counts only when it had something to play on this level.
        if (!chosen && ((played.mine.r && hands.r) || (played.mine.l && hands.l))) tell?.(played);
      },
    });
  };
  const press = () => (state === 'still' ? start() : stop());
  usePedal(fixing === null ? press : null);

  return {
    song, chart, levels, arrangement, music,
    level, tempo, words, mine,
    /** The hands that have something to play on this level. */
    hands,
    /** The chosen bars in order, or null for the whole song. While bars are chosen, they go round and round. */
    chosen,
    /** still, loading or playing. */
    state,
    /** The beat of the count, while it counts. */
    count,
    /** The bar that sounds. */
    here,
    /** Where the chord stands that sounds, in a song with chords only. */
    chord,
    /** What went wrong with the sound, in words for the player. */
    trouble,
    /** "Fix a bar" waits for a bar, or this bar is being fixed. */
    picking,
    fixing,
    /** Where the page opens: at the chosen bars, or at the bar that was fixed last. */
    opensAt: chosen ? from : fixed,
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
    /** Changes the tempo, also while it plays. */
    setTempo: (next: number) => {
      const wanted = limitTempo(next);
      setTempo(wanted);
      playing.current?.setTempo(wanted);
    },
    /** Gives a hand to the player or back to the iPad, also while it plays. */
    changeHand: (hand: Hand) => {
      const next = { ...mine, [hand]: !mine[hand] };
      setMine(next);
      playing.current?.setSounds(ipad(next));
      if (next[hand]) score.current?.dark(hand);
    },
    /** The first tap chooses a bar, a tap on another one makes it a range, and the next tap goes back to the whole song. */
    pickBar: useCallback((bar: number) => {
      stop();
      setPicking(false);
      if (picking) {
        setFixing(bar);
        return;
      }
      setChoice(!choice ? [bar, bar] : choice[0] === choice[1] && bar !== choice[0] ? [choice[0], bar] : null);
      setChord({ bar, at: 0 });
    }, [choice, picking, stop]),
    wholeSong: () => {
      stop();
      setChoice(null);
      setChord({ bar: 0, at: 0 });
    },
    /** Fixes the first chosen bar, or asks for one. */
    fix: () => {
      stop();
      if (chosen) setFixing(chosen[0]);
      else setPicking(!picking);
    },
    endFix: () => {
      setFixed(fixing ?? 0);
      setFixing(null);
    },
  };
}

export type PianoPlayerState = ReturnType<typeof usePianoPlayer>;
