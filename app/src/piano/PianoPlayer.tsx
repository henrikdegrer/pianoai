// One song at the piano: its notes or its chords, on five levels, with a piano that plays one hand or both. This is a
// plain layout for the full width of the iPad. What the buttons do is in usePianoPlayer.ts.
import { useEffect, useState, type ReactNode } from 'react';
import { ChordChart } from './ChordChart';
import { ChordKeys, StartKeys } from './SongKeys';
import { Count } from './Count';
import { FixBar } from './FixBar';
import { Score } from './Score';
import { hasLeftHand } from './music/arrange';
import { TEMPO, beatName, entryOf } from './music/timing';
import { usePianoPlayer, type PlayerOptions } from './usePianoPlayer';
import type { Arrangement, Hand, PianoSong } from './types';

interface Props extends PlayerOptions {
  song: PianoSong;
  /** Buttons of the app: one for the way back, in front of the title, and others at the end of the line. */
  back?: ReactNode;
  actions?: ReactNode;
}

/** Another song starts afresh. */
export const PianoPlayer = (props: Props) => <OneSong key={props.song.id} {...props} />;

const HANDS: [Hand, string][] = [['l', 'Left hand'], ['r', 'Right hand']];

function OneSong({ song, back, actions, ...options }: Props) {
  const player = usePianoPlayer(song, options);
  const { chart, levels, arrangement, music, level, tempo, words, mine, chosen, state, count, here, picking, fixing } = player;
  const [more, setMore] = useState(false);
  if (fixing !== null) return <FixBar arrangement={arrangement} bar={fixing} tempo={Math.min(tempo, song.tempo)} onClose={player.endFix} />;

  const [from, to] = chosen ?? [0, 0];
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
          <div className={`piano-group${chart ? '' : ' p-left'}`} role="group" aria-label={chart ? 'What your hands do' : 'What your left hand does'}>
            {levels.map((one) => (
              <button type="button" key={one.level} aria-pressed={level === one.level} aria-label={`Level ${one.level}, ${one.name}`} onClick={() => player.setLevel(one.level)}>
                {one.level}
              </button>
            ))}
          </div>
          <b className="piano-level">{levels[level - 1].name}</b>
          {hasWords(arrangement) && <button type="button" className="piano-round" aria-pressed={words} onClick={() => player.setWords(!words)}>Words</button>}
          {actions}
        </div>
      </header>

      {chart
        ? <ChordChart arrangement={arrangement} label={`The chords of ${song.title}`} onBar={player.pickBar} chosen={chosen} here={here} />
        // The chord names belong to the chords of the left hand.
        : <Score ref={player.score} arrangement={arrangement} label={`${song.title}, written notes`} words={words} chordNames={level > 2} onBar={player.pickBar} chosen={chosen} here={here} picking={picking} onMore={setMore} opensAt={player.opensAt} />}

      {/* The keyboard goes out of sight and leaves its room, so that the notes do not move when the music starts. */}
      <div className={`piano-under${chart ? ' p-chords' : ''}`} style={{ visibility: chart || still ? undefined : 'hidden' }}>
        <div>
          <p className="piano-soft">{placeText(chart, chosen)}</p>
          {chosen && <button type="button" className="piano-round" onClick={player.wholeSong}>Whole song</button>}
        </div>
        {chart ? <ChordKeys song={song} level={level} chord={player.chord} /> : <StartKeys music={music} />}
        <div>{more && <button type="button" className="piano-round" onClick={() => player.score.current?.more()}>More below ↓</button>}</div>
      </div>

      <footer className="piano-deck">
        <div>
          <div className="piano-group" role="group" aria-label="Tempo">
            <button type="button" aria-label="Slower" onClick={() => player.setTempo(tempo - TEMPO.step)}>−</button>
            <span><b>{tempo}</b>{beatName(song)} a minute</span>
            <button type="button" aria-label="Faster" onClick={() => player.setTempo(tempo + TEMPO.step)}>+</button>
          </div>
          {tempo !== song.tempo && <button type="button" onClick={() => player.setTempo(song.tempo)}>Singing tempo</button>}
        </div>
        <button type="button" className="piano-go" onClick={player.press}>{still ? (chosen ? `Play ${range}` : 'Play') : 'Stop'}</button>
        <div>
          <div className="piano-who" role="group" aria-label="Who plays which hand">
            {HANDS.filter(([hand]) => hand === 'r' || hasLeftHand(arrangement)).map(([hand, name]) => (
              <button type="button" key={hand} className={`p-${hand}`} aria-pressed={mine[hand]} onClick={() => player.changeHand(hand)}>
                <b>{name}</b>
                {mine[hand] ? 'I play' : 'iPad plays'}
              </button>
            ))}
          </div>
          {!chart && <button type="button" aria-pressed={picking} onClick={player.fix}>{picking ? 'Tap the bar' : chosen ? `Fix bar ${from + 1}` : 'Fix a bar'}</button>}
        </div>
      </footer>
      {player.trouble && <p className="piano-trouble" role="alert">{player.trouble}</p>}
    </section>
  );
}

const hasWords = ({ bars }: Arrangement) => bars.some((bar) => bar.right.some((step) => step.word));

function placeText(chart: boolean, chosen: [number, number] | null): string {
  if (chart) return chosen ? 'The chord of the bar you chose' : 'The chord that sounds';
  if (!chosen) return 'Your hands start here';
  return chosen[0] === chosen[1] ? `Bar ${chosen[0] + 1} starts here` : `Bars ${chosen[0] + 1}–${chosen[1] + 1} start here`;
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
