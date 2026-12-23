// One song at the piano: its notes or its chords, on five levels, with a piano that plays one hand or both.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChordChart } from './ChordChart';
import { Count } from './Count';
import { FixBar } from './FixBar';
import { Keyboard, type LitKey } from './Keyboard';
import { Score, type ScoreHandle } from './Score';
import { useLatest, usePedal } from './hooks';
import { useScreenOn } from './host';
import { arrange, hasLeftHand, isChart, levelsOf } from './music/arrange';
import { whiteKeys } from './music/keys';
import { TEMPO, beatName, entryOf, inOrder, limitTempo, musicOf, type Music } from './music/timing';
import { pressKey } from './sound';
import { usePlaying } from './usePlaying';
import type { Arrangement, Hand, Level, PianoSong, Step } from './types';

/** What the player chose. An app can keep this and hand it back the next time. */
export interface PlayerSettings {
  level: Level;
  tempo: number;
  words: boolean;
  /** The hands that the player plays. The iPad plays the others. */
  mine: Record<Hand, boolean>;
}

interface Props {
  song: PianoSong;
  settings?: Partial<PlayerSettings>;
  onSettings?: (settings: PlayerSettings) => void;
  /** The whole song was played to its end, with at least one hand by the player. */
  onPlayed?: (settings: PlayerSettings) => void;
  /** Buttons of the app: one for the way back, in front of the title, and others at the end of the line. */
  back?: ReactNode;
  actions?: ReactNode;
}

/** Another song starts afresh. */
export const PianoPlayer = (props: Props) => <OneSong key={props.song.id} {...props} />;

const HANDS: [Hand, string][] = [['l', 'Left hand'], ['r', 'Right hand']];
/** The hands that are left for the iPad. */
const ipad = (mine: Record<Hand, boolean>) => ({ r: !mine.r, l: !mine.l });

function OneSong({ song, settings, onSettings, onPlayed, back, actions }: Props) {
  const chart = isChart(song);
  const levels = levelsOf(song);
  const last = song.chords.length - 1;
  const [level, setLevel] = useState<Level>(settings?.level ?? 1);
  const [tempo, setTempo] = useState(settings?.tempo ?? song.learn);
  const [words, setWords] = useState(settings?.words ?? true);
  const [mine, setMine] = useState(settings?.mine ?? { r: false, l: false });
  /** The first and last chosen bar as they were tapped. null is the whole song. */
  const [choice, setChoice] = useState<[number, number] | null>(null);
  const [picking, setPicking] = useState(false);
  const [fixing, setFixing] = useState<number | null>(null);
  /** The bar that was fixed last. The page opens there afterwards. */
  const [fixed, setFixed] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const [here, setHere] = useState<number | null>(null);
  /** The chord that sounds in a chart. */
  const [chord, setChord] = useState({ bar: 0, at: 0 });
  const [more, setMore] = useState(false);
  const score = useRef<ScoreHandle>(null);
  const { state, trouble, play, stop, playing } = usePlaying();
  useScreenOn();

  const arrangement = useMemo(() => arrange(song, level), [song, level]);
  const chosen = useMemo(() => choice && inOrder(choice), [choice]);
  const [from, to] = chosen ?? [0, last];
  const twoHands = hasLeftHand(arrangement);
  const music = useMemo(() => musicOf(arrangement, { first: from, last: to }), [arrangement, from, to]);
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
      onNotes: (notes, next) => {
        const [{ bar, at }] = notes;
        setHere(Math.max(0, bar));
        // The notes that the player plays are not lit, only the bar they are in.
        if (chart) setChord({ bar, at: arrangement.bars[bar].chords.filter((c) => c.at <= at).at(-1)?.at ?? 0 });
        else score.current?.sounding(notes, next, ipad(latest.current.now.mine));
      },
      onRest: (hand) => score.current?.dark(hand),
      onEnd: () => {
        const { now: settings, onPlayed: tell } = latest.current;
        if (!chosen && (settings.mine.r || settings.mine.l)) tell?.(settings);
      },
    });
  };
  const press = () => (state === 'still' ? start() : stop());
  usePedal(fixing === null ? press : null);

  const changeTempo = (next: number) => {
    const wanted = limitTempo(next);
    setTempo(wanted);
    playing.current?.setTempo(wanted);
  };
  const changeHand = (hand: Hand) => {
    const next = { ...mine, [hand]: !mine[hand] };
    setMine(next);
    playing.current?.setSounds(ipad(next));
    if (next[hand]) score.current?.dark(hand);
  };

  // The first tap chooses a bar, a tap on another one makes it a range, and the next tap goes back to the whole song.
  const pickBar = (bar: number) => {
    stop();
    if (picking) setFixing(bar);
    else if (!choice) setChoice([bar, bar]);
    else if (choice[0] === choice[1] && bar !== choice[0]) setChoice([choice[0], bar]);
    else setChoice(null);
    setPicking(false);
    if (chart) setChord({ bar, at: 0 });
  };
  const wholeSong = () => {
    stop();
    setChoice(null);
    setChord({ bar: 0, at: 0 });
  };
  const fix = () => {
    stop();
    if (chosen) setFixing(chosen[0]);
    else setPicking(!picking);
  };
  const toMore = useCallback(() => score.current?.more(), []);

  if (fixing !== null) return <FixBar arrangement={arrangement} bar={fixing} tempo={Math.min(tempo, song.tempo)} onClose={() => { setFixed(fixing); setFixing(null); }} />;

  const range = from === to ? `bar ${from + 1}` : `bars ${from + 1}–${to + 1}`;
  const still = state === 'still';
  return (
    <section className="piano piano-player" aria-label={song.title}>
      <header className="piano-top">
        {back}
        <div className="piano-title" hidden={count !== null}>
          <h2>{song.title}</h2>
          <p>{chart ? `Chords, in ${song.key}` : song.by}</p>
        </div>
        {count !== null && <Count now={count} beats={song.beats} entry={entryOf(music)} />}
        {state === 'loading' && <Loading />}
        <div className="piano-end">
          <span className="piano-soft">{chart ? 'Hands' : 'Left hand'}</span>
          <div className={`piano-group${chart ? '' : ' left'}`} role="group" aria-label={chart ? 'What your hands do' : 'What your left hand does'}>
            {levels.map((one) => (
              <button type="button" key={one.level} aria-pressed={level === one.level} aria-label={`Level ${one.level}, ${one.name}`} onClick={() => { stop(); setLevel(one.level); }}>
                {one.level}
              </button>
            ))}
          </div>
          <b className="piano-level">{levels[level - 1].name}</b>
          {!chart && hasWords(arrangement) && <button type="button" className="round" aria-pressed={words} onClick={() => { stop(); setWords(!words); }}>Words</button>}
          {actions}
        </div>
      </header>

      {chart
        ? <ChordChart arrangement={arrangement} label={`The chords of ${song.title}`} onBar={pickBar} chosen={chosen} here={here} />
        // The chord names belong to the chords of the left hand.
        : <Score ref={score} arrangement={arrangement} label={`${song.title}, written notes`} words={words} chordNames={level > 2} onBar={pickBar} chosen={chosen} here={here} picking={picking} onMore={setMore} opensAt={chosen ? from : fixed} />}

      {/* The keyboard goes out of sight and leaves its room, so that the notes do not move when the music starts. */}
      <div className={`piano-under${chart ? ' chords' : ''}`} style={{ visibility: chart || still ? undefined : 'hidden' }}>
        <div>
          <p className="piano-soft">{placeText(chart, chosen)}</p>
          {chosen && <button type="button" className="round" onClick={wholeSong}>Whole song</button>}
        </div>
        {chart
          ? <Keyboard from={36} to={74} tall={340} label="The keys of the chord" lit={chordKeys(song, level, chord)} onKey={(key) => void pressKey(key).catch(() => {})} />
          : <StartKeys music={music} />}
        <div>{more && <button type="button" className="round" onClick={toMore}>More below ↓</button>}</div>
      </div>

      <footer className="piano-deck">
        <div>
          <div className="piano-group" role="group" aria-label="Tempo">
            <button type="button" aria-label="Slower" onClick={() => changeTempo(tempo - TEMPO.step)}>−</button>
            <span><b>{tempo}</b>{beatName(song)} a minute</span>
            <button type="button" aria-label="Faster" onClick={() => changeTempo(tempo + TEMPO.step)}>+</button>
          </div>
          {tempo !== song.tempo && <button type="button" onClick={() => changeTempo(song.tempo)}>Singing tempo</button>}
        </div>
        <button type="button" className="go" onClick={press}>{still ? (chosen ? `Play ${range}` : 'Play') : 'Stop'}</button>
        <div>
          <div className="piano-who" role="group" aria-label="Who plays which hand">
            {HANDS.filter(([hand]) => hand === 'r' || twoHands).map(([hand, name]) => (
              <button type="button" key={hand} className={hand} aria-pressed={mine[hand]} onClick={() => changeHand(hand)}>
                <b>{name}</b>
                {mine[hand] ? 'I play' : 'iPad plays'}
              </button>
            ))}
          </div>
          {!chart && <button type="button" aria-pressed={picking} onClick={fix}>{picking ? 'Tap the bar' : chosen ? `Fix bar ${from + 1}` : 'Fix a bar'}</button>}
        </div>
      </footer>
      {trouble && <p className="piano-trouble" role="alert">{trouble}</p>}
    </section>
  );
}

const hasWords = ({ bars }: Arrangement) => bars.some((bar) => bar.right.some((step) => step.word));

function placeText(chart: boolean, chosen: [number, number] | null): string {
  if (chart) return chosen ? 'The chord of the bar you chose' : 'The chord that sounds';
  if (!chosen) return 'Your hands start here';
  return chosen[0] === chosen[1] ? `Bar ${chosen[0] + 1} starts here` : `Bars ${chosen[0] + 1}–${chosen[1] + 1} start here`;
}

const lightAll = (steps: Step[]) => new Map<number, LitKey>(steps.flatMap(({ hand, keys, fingers }) => keys.map((key, i) => [key, { hand, finger: fingers[i] }] as const)));

/** The keys of one chord in a chart, whole, whatever pattern the level plays it in. */
function chordKeys(song: PianoSong, level: Level, { bar, at }: { bar: number; at: number }) {
  const { left, right } = arrange(song, Math.min(level, 3) as Level).bars[bar];
  return lightAll([...left, ...right].filter((step) => step.at === at));
}

/** A small keyboard that shows where the hands start. The keys are equally large for one hand and for two. */
function StartKeys({ music: { notes } }: { music: Music }) {
  const lit = lightAll((['r', 'l'] as const).flatMap((hand) => notes.find(({ step }) => step.hand === hand)?.step ?? []));
  const keys = [...lit.keys()];
  const from = Math.min(...keys) < 60 ? 45 : 57;
  const to = Math.max(...keys) > 76 ? 84 : 79;
  return <div style={{ maxWidth: whiteKeys(from, to) * 40 }}><Keyboard from={from} to={to} tall={240} label="Where the hands start" lit={lit} /></div>;
}

/** Says that the sound is on its way, if it takes a while. */
function Loading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 400);
    return () => window.clearTimeout(timer);
  }, []);
  return slow ? <p className="piano-count piano-soft" role="status">Loading the piano…</p> : null;
}
