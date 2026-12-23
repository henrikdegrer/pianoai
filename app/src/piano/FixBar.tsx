// Fixes one bar: hear it, play it, judge it yourself. The rules are in ladder.ts. After three good tries in a row the
// bar is joined to the one before it, because it often goes wrong where two bars meet.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Count } from './Count';
import { Score, type ScoreHandle } from './Score';
import { DOUBLE_TAP, ignoreNextTap, usePedal, useSlow } from './hooks';
import { START, beatsOf, chose, halvesOf, isEasier, isTired, judged, speedOf, type Can, type Ladder, type News, type Part } from './ladder';
import { rightHandOnly } from './music/arrange';
import { musicOf } from './music/timing';
import type { Counted } from './playing';
import { usePlaying } from './usePlaying';
import type { Arrangement, Step } from './types';

interface Props {
  /** The song on the level that the player has chosen. */
  arrangement: Arrangement;
  /** The bar, from 0. */
  bar: number;
  tempo: number;
  onClose: () => void;
}

/**
 * ready: waits for the player. judge: the player says how it went. rest: a breath between two tries. tired: enough for
 * today, though the player may go on.
 */
type Stage = 'ready' | 'judge' | 'rest' | 'tired';

/** A breath, in seconds. */
const BREATH = 5;

const PART: Record<Part, string> = { whole: 'the whole bar', first: 'the first half', second: 'the second half' };

/** What is played now, in words. The hands are named when the bar has notes for both. */
function how({ part, alone, slow }: Ladder, can: Can): string {
  const text = [alone && 'only the right hand', !alone && can.alone && part === 'whole' && 'both hands', PART[part], slow ? 'slowly' : 'in tempo'].filter(Boolean).join(', ');
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}

/** What to say after a try. An empty second line is filled with how it is played. */
const SAY: Record<Exclude<News, 'done'>, [string, string]> = {
  again: ['Once more', 'Listen for the note that goes wrong.'],
  easier: ['This happens to everyone. So we make it easier', ''],
  'once more like this': ['Good. Once more like this', ''],
  harder: ['Good. A step harder', ''],
  'the whole bar': ['Now the whole bar again', ''],
  'twice more': ['Good. Twice more', 'A few right ones in a row help. The real test is next time.'],
  'once more': ['Good. Once more', 'A few right ones in a row help. The real test is next time.'],
};

export function FixBar({ arrangement, bar, tempo, onClose }: Props) {
  const { song } = arrangement;
  const [ladder, setLadder] = useState(START);
  const [stage, setStage] = useState<Stage>('ready');
  /** Three good tries: now with the bar before. played: that has been done. */
  const [joining, setJoining] = useState<{ played: boolean } | null>(null);
  const [say, setSay] = useState<[string, string]>([`Only bar ${bar + 1}`, 'Hear it, then play it. You are the judge.']);
  /** What plays now: the iPad, or the player with the clicks. */
  const [turn, setTurn] = useState<'ipad' | 'me' | null>(null);
  const [count, setCount] = useState<Counted | null>(null);
  /** The count is over, and the player plays. */
  const [playing, setPlaying] = useState(false);
  const score = useRef<ScoreHandle>(null);
  const { state, trouble, play, stop } = usePlaying();
  const slowly = useSlow(state === 'loading');

  const can: Can = useMemo(() => {
    const { left, right } = arrangement.bars[bar];
    return { alone: left.some((step) => step.keys.length > 0) && right.some((step) => step.keys.length > 0), halves: cut(right, song.beats) !== null };
  }, [arrangement, bar, song]);
  const alone = useMemo(() => rightHandOnly(arrangement), [arrangement]);
  const shown = ladder.alone ? alone : arrangement;
  const halves = cut(shown.bars[bar].right, song.beats);
  const first = joining ? Math.max(0, bar - 1) : bar;
  const { from, to } = beatsOf(joining ? 'whole' : ladder.part, halves);
  const speed = joining ? tempo : speedOf(ladder, tempo);
  const music = useMemo(() => musicOf(shown, { first, last: bar, pickup: false, from, to }), [shown, first, bar, from, to]);

  useEffect(() => {
    if (state !== 'still') return;
    setTurn(null);
    setCount(null);
    setPlaying(false);
    score.current?.dark();
  }, [state]);

  // Where this page had a button, the app has another one a moment later.
  const close = () => {
    ignoreNextTap();
    onClose();
  };
  const listen = () => {
    score.current?.dark();
    setTurn('ipad');
    void play(music, {
      tempo: speed,
      sounds: { r: true, l: true },
      count: false,
      onNotes: (now, next) => score.current?.sounding(now, next, { r: true, l: true }),
      onRest: (hand) => score.current?.dark(hand),
      onEnd: () => {
        if (stage === 'ready' && !joining) setSay(['Now you', `${how(ladder, can)} The count comes first.`]);
      },
    });
  };
  const tryIt = () => {
    score.current?.dark();
    setPlaying(false);
    setTurn('me');
    void play(music, {
      tempo: speed,
      sounds: { r: false, l: false },
      onCount: (next) => {
        setCount(next);
        // The number of the beat on which the player comes in stays for that beat.
        if (!next || next.now === next.entry) setPlaying(true);
      },
      onEnd: () => {
        if (joining) setJoining({ played: true });
        else setStage('judge');
      },
    });
  };
  const judge = (right: boolean) => {
    const { ladder: next, news } = judged(ladder, right, can);
    setLadder(next);
    if (news === 'done') {
      setJoining({ played: bar === 0 });
      setStage('ready');
      return;
    }
    if (isTired(next)) {
      setSay([right ? 'Good. Enough for today' : 'Leave it for today', 'It often goes better tomorrow.']);
      setStage('tired');
      return;
    }
    const [ask, more] = SAY[news];
    setSay([ask, more || how(next, can)]);
    setStage('rest');
  };
  const choose = (what: Part | 'alone' | 'slow') => {
    stop();
    const next = chose(ladder, what);
    setLadder(next);
    setSay([`Only bar ${bar + 1}`, how(next, can)]);
    setStage('ready');
  };

  useEffect(() => {
    if (stage !== 'rest') return;
    const timer = window.setTimeout(() => setStage('ready'), BREATH * 1000);
    return () => window.clearTimeout(timer);
  }, [stage]);

  // The buttons change places from one step to the next, so the second tap of a double tap is not for the new one.
  const scene = joining ? `join ${joining.played}` : stage;
  const changed = useRef(0);
  useEffect(() => {
    changed.current = performance.now();
  }, [scene, turn]);
  const calm = (act: () => void) => () => {
    if (performance.now() - changed.current >= DOUBLE_TAP) act();
  };

  const [ask, sub, buttons, main] = ((): [string, string, [ReactNode, ReactNode, ReactNode], (() => void) | null] => {
    const go = (name: string, act: () => void) => <button type="button" className="piano-go" onClick={calm(act)}>{name}</button>;
    const quiet = (name: string, act: () => void) => <button type="button" onClick={calm(act)}>{name}</button>;
    if (joining?.played) return ['Enough for this bar today', 'Three in a row. The real test is your first try next time.', [bar > 0 && <>{quiet('Hear it', listen)}{quiet('Count me in', tryIt)}</>, go('Back to the song', close), null], close];
    if (joining) return ['Three in a row. Now with the bar before', 'It often goes wrong where two bars meet.', [quiet('Hear it', listen), go('Count me in', tryIt), quiet('Back to the song', close)], tryIt];
    if (stage === 'tired') return [...say, [<>{quiet('Hear it', listen)}{quiet('Once more', tryIt)}</>, go('Leave it for today', close), null], close];
    if (stage === 'judge') {
      const both = <><button type="button" className="piano-big" onClick={calm(() => judge(false))}>Not yet</button><button type="button" className="piano-big" onClick={calm(() => judge(true))}>Yes, that was it</button></>;
      return ['How was it?', 'Trust your ear.', [null, both, null], null];
    }
    if (stage === 'rest') return [...say, [null, <Breath key={ladder.tries} />, quiet('Go on', () => setStage('ready'))], () => setStage('ready')];
    return [...say, [quiet('Hear it', listen), go('Count me in', tryIt), null], tryIt];
  })();
  /** The player's turn: the count, and then nothing that could distract. */
  const mine = turn === 'me';
  const heading = mine && count ? <Count count={count} beats={song.beats} /> : mine && playing ? 'You play' : ask;
  const task = mine ? (joining ? `Bars ${bar} and ${bar + 1}, in tempo.` : how(ladder, can)) : sub;
  const press = mine ? stop : main;
  usePedal(press && calm(press));

  // While the player plays, the notes that wait turn pale and stay in their place.
  const pale = useCallback((step: Step) => step.bar === bar && (step.at < from || step.at >= to), [bar, from, to]);
  const chip = (name: string, on: boolean, what: Part | 'alone' | 'slow') => <button type="button" className="piano-round" aria-pressed={on} onClick={() => choose(what)}>{name}</button>;
  const easier = isEasier(ladder);
  return (
    <section className="piano piano-fix" aria-label={`Fix bar ${bar + 1} of ${song.title}`}>
      <header className="piano-top">
        <button type="button" className="piano-round" onClick={close}>Back to the song</button>
        <span className="piano-end piano-soft">{song.title}, bar {bar + 1}</span>
      </header>
      <div className="piano-say" aria-live="polite">
        <h2>{heading}</h2>
        <p>{trouble || (slowly ? 'Loading the piano…' : task)}</p>
      </div>
      <Score ref={score} arrangement={shown} label={`Bar ${bar + 1} of ${song.title}`} first={first} last={bar} pickup={false} chordNames={false} begins={joining ? 0 : from} max={3.3} min={1} lines={0} pale={pale} />
      <div className="piano-tries">
        {easier
          ? <p className="piano-soft">{ladder.good ? 'Once more like this, and then a step harder.' : 'Twice like this, and then a step harder.'}</p>
          : <div className="piano-dots" role="img" aria-label={`${ladder.good} of 3 right in a row`}>{[0, 1, 2].map((i) => <i key={i} className={i < ladder.good ? 'p-on' : undefined}>{i < ladder.good ? '✓' : ''}</i>)}</div>}
        {!joining && (
          <div className="piano-chips">
            {can.halves && <>{chip('The whole bar', ladder.part === 'whole', 'whole')}{chip('First half', ladder.part === 'first', 'first')}{chip('Second half', ladder.part === 'second', 'second')}</>}
            {can.alone && chip('Right hand only', ladder.alone, 'alone')}
            {chip('Slower', ladder.slow, 'slow')}
          </div>
        )}
      </div>
      <footer className="piano-foot">
        {(mine ? [null, <button type="button" key="stop" className="piano-big" onClick={calm(stop)}>Stop</button>, null] : buttons).map((part, i) => <div key={i}>{part}</div>)}
      </footer>
    </section>
  );
}

/** Where the notes of a hand can be cut in two. */
const cut = (steps: Step[], beats: number) => halvesOf(steps.filter((step) => step.keys.length > 0).map((step) => step.at), beats);

/** A short rest between two tries. The hands lie in the lap, and there is nothing to do. */
function Breath() {
  return (
    <>
      <svg className="piano-ring" viewBox="0 0 118 118" aria-hidden="true" style={{ animationDuration: `${BREATH}s` }}>
        <circle cx="59" cy="59" r="50" />
        <circle className="p-run" cx="59" cy="59" r="50" />
      </svg>
      <p className="piano-soft">Hands in your lap. One breath.</p>
    </>
  );
}
