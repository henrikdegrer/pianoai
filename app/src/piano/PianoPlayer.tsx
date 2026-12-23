// One song at the piano: its notes or its chords, on five levels, with a piano that plays one hand or both. This is a
// plain layout for the full width of the iPad. What the buttons do is in usePianoPlayer.ts.
import { useState, type ReactNode } from 'react';
import { ChordChart } from './ChordChart';
import { ChordKeys, StartKeys } from './SongKeys';
import { Count } from './Count';
import { FixBar } from './FixBar';
import { Score } from './Score';
import { useSlow } from './hooks';
import { TEMPO, beatName } from './music/timing';
import { usePianoPlayer, type PianoPlayerState, type PlayerOptions } from './usePianoPlayer';
import type { Hand, PianoSong } from './types';

interface Props extends PlayerOptions {
  song: PianoSong;
  /** Buttons of the app: one for the way back, in front of the title, and others at the end of the line. */
  back?: ReactNode;
  actions?: ReactNode;
}

/** Another song starts afresh. */
export const PianoPlayer = (props: Props) => <OneSong key={props.song.id} {...props} />;

/** So many pixels lower is the line under the notes without the keyboard, see .p-thin in piano.css. */
const THINNER = 52;

const HANDS: [Hand, string][] = [['l', 'Left hand'], ['r', 'Right hand']];

function OneSong({ song: given, back, actions, ...options }: Props) {
  // The app may make a new object of the same song. The notes would then be drawn again and lose their lights.
  const [song] = useState(given);
  const player = usePianoPlayer(song, options);
  const { chart, levels, arrangement, music, level, tempo, words, mine, hands, chosen, stopped, state, count, here, picking, fixing } = player;
  const [more, setMore] = useState(false);
  const [size, setSize] = useState({ smaller: player.smaller, smallest: true });
  /** With smaller notes the drawn keyboard gives its place to the music. */
  const thin = !chart && size.smaller > 0;
  const slowly = useSlow(state === 'loading');
  if (fixing !== null) return <FixBar arrangement={arrangement} bar={fixing} tempo={Math.min(tempo, song.tempo)} onClose={player.endFix} />;

  const still = state === 'still';
  const shown = levels.find((one) => one.level === level);
  const [place, hint] = placeText(player);
  return (
    <section className="piano piano-player" aria-label={song.title}>
      <header className="piano-top">
        {back}
        <div className="piano-title" hidden={count !== null || slowly}>
          <h2>{song.title}</h2>
          <p>{chart ? `Chords, in ${song.key}` : song.by}</p>
        </div>
        {count && <Count count={count} beats={song.beats} />}
        {slowly && <p className="piano-count" role="status">Loading the piano…</p>}
        <div className="piano-end">
          {!count && <span className="piano-soft">{chart ? 'Hands' : 'Left hand'}</span>}
          <div className={`piano-group${chart ? '' : ' p-left'}`} role="group" aria-label={chart ? 'What your hands do' : 'What your left hand does'}>
            {levels.map((one) => (
              <button type="button" key={one.level} aria-pressed={level === one.level} aria-label={`Level ${one.level}, ${one.name}`} onClick={() => player.setLevel(one.level)}>
                {one.level}
              </button>
            ))}
          </div>
          <b className="piano-level">{shown?.hand ?? shown?.name}</b>
          {!chart && (
            <div className="piano-group" role="group" aria-label="Size of the notes">
              <button type="button" aria-label="Smaller notes, more bars" disabled={size.smallest} onClick={() => player.setSmaller(size.smaller + 1)}><NoteSign high={19} /></button>
              <button type="button" aria-label="Larger notes" disabled={size.smaller === 0} onClick={() => player.setSmaller(size.smaller - 1)}><NoteSign high={32} /></button>
            </div>
          )}
          {player.hasWords && <button type="button" className="piano-round" aria-pressed={words} onClick={() => player.setWords(!words)}>Words</button>}
          {actions}
        </div>
      </header>

      {chart
        ? <ChordChart arrangement={arrangement} label={`The chords of ${song.title}`} onBar={player.pickBar} chosen={chosen} here={here} />
        // The chord names belong to the chords of the left hand.
        : <Score ref={player.score} arrangement={arrangement} label={`${song.title}, written notes`} words={words} chordNames={level > 2} onBar={player.pickBar} chosen={chosen} here={here} picking={picking} smaller={player.smaller} spare={THINNER} roomy={thin} onMore={setMore} onSize={setSize} opensAt={player.opensAt} />}

      {/* The keyboard goes out of sight and leaves its room, so that the notes do not move when the music starts. */}
      <div className={`piano-under${chart ? ' p-chords' : thin ? ' p-thin' : ''}`} style={{ visibility: chart || still ? undefined : 'hidden' }}>
        {thin ? <p className="piano-soft">{hint || place}</p> : (
          <>
            <div>
              <p>{place}</p>
              <p className="piano-soft">{hint}</p>
            </div>
            {chart ? <ChordKeys song={song} level={level} chord={player.chord} /> : <StartKeys music={music} />}
          </>
        )}
        <div>
          {(chosen || (stopped !== null && still)) && <button type="button" className="piano-round" onClick={player.wholeSong}>{chosen ? 'Whole song' : 'From the start'}</button>}
          {more && <button type="button" className="piano-round" onClick={() => player.score.current?.more()}>More below ↓</button>}
        </div>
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
        <button type="button" className="piano-go" onClick={player.press}>{still ? (chosen ? `Play ${bars(chosen)}` : stopped !== null ? 'Go on' : 'Play') : 'Stop'}</button>
        <div>
          <div className="piano-who" role="group" aria-label="Who plays which hand">
            {HANDS.filter(([hand]) => hands[hand]).map(([hand, name]) => (
              <button type="button" key={hand} className={`p-${hand}`} aria-pressed={mine[hand]} onClick={() => player.changeHand(hand)}>
                <b>{name}</b>
                {mine[hand] ? 'I play' : 'iPad plays'}
              </button>
            ))}
          </div>
          {!chart && !player.silent && <button type="button" onClick={player.fix}>{picking ? 'Cancel' : chosen ? `Fix bar ${chosen[0] + 1}` : 'Fix a bar'}</button>}
        </div>
      </footer>
      {player.trouble && <p className="piano-trouble" role="alert">{player.trouble}</p>}
    </section>
  );
}

/** A quarter note. */
const NoteSign = ({ high }: { high: number }) => (
  <svg className="piano-sign" viewBox="0 0 12 28" height={high} aria-hidden="true">
    <ellipse cx="5.2" cy="23.6" rx="5" ry="3.6" transform="rotate(-22 5.2 23.6)" />
    <path d="M9.4 22.4V1" />
  </svg>
);

const bars = ([from, to]: [number, number]) => (from === to ? `bar ${from + 1}` : `bars ${from + 1}–${to + 1}`);

/** What the small keyboard shows, and what can be done with the bars. */
function placeText({ chart, chosen, stopped, silent, picking, here }: PianoPlayerState): [string, string] {
  if (chart && here !== null) return ['The chord that sounds', ''];
  if (chart) return [chosen ? `The chord of bar ${chosen[0] + 1}` : stopped !== null ? `Bar ${stopped + 1} starts here` : 'The first chord', 'Tap a bar to repeat it.'];
  if (picking) return ['Tap the bar that goes wrong', ''];
  if (chosen && silent) return ['This bar is a rest', ''];
  if (chosen && chosen[0] === chosen[1]) return [`Bar ${chosen[0] + 1} starts here`, 'Tap another bar to add it.'];
  if (chosen) return [`Bars ${chosen[0] + 1}–${chosen[1] + 1} start here`, 'They go round until you stop.'];
  return [stopped !== null ? `Bar ${stopped + 1} starts here` : 'Your hands start here', 'Tap a bar to repeat it.'];
}
