// Plays music from a component: loads the sound, plays, and stops when the screen goes away.
import { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from './host';
import type { Music } from './music/timing';
import { Playing, type PlayingOptions } from './playing';
import { Piano, awake, loadPiano, onSoundLost } from './sound';

/** still: nothing plays. loading: the sound is on its way. playing: it counts or plays. */
export type PlayState = 'still' | 'loading' | 'playing';

type Changes = Partial<Pick<PlayingOptions, 'tempo' | 'sounds'>>;

const NOT_LOADED = 'The piano sound could not be loaded. Check the connection and try again.';
const ASLEEP = 'The iPad gives no sound yet. If it stays silent, close the app and open it again.';

export function usePlaying() {
  const [state, setState] = useState<PlayState>('still');
  const [trouble, setTrouble] = useState('');
  const playing = useRef<Playing | null>(null);
  /** What was changed since the tap. While the sound loads there is no clock yet that could be told. */
  const changed = useRef<Changes>({});
  /** Counts every start and stop, so that a stop also counts while the sound loads. */
  const turn = useRef(0);
  const release = useRef(() => {});

  const stop = useCallback(() => {
    turn.current++;
    release.current();
    playing.current?.stop();
    playing.current = null;
    setState('still');
    setTrouble((now) => (now === ASLEEP ? '' : now));
  }, []);

  /** Call this from a tap: the iPad lets sound start only then. */
  const play = useCallback(async (music: Music, options: PlayingOptions) => {
    stop();
    const mine = turn.current;
    changed.current = {};
    setTrouble('');
    setState('loading');
    try {
      audio(); // still inside the tap
      await Promise.all([loadPiano(), awake(() => mine === turn.current, () => setTrouble(ASLEEP))]);
      if (mine !== turn.current) return;
      setTrouble('');
      const next = new Playing(new Piano(), music, {
        ...options,
        ...changed.current,
        onEnd: () => {
          release.current();
          playing.current = null;
          setState('still');
          options.onEnd?.();
        },
      });
      playing.current = next;
      release.current = onSoundLost(stop);
      setState('playing');
      next.start();
    } catch {
      if (mine !== turn.current) return;
      stop();
      setTrouble(NOT_LOADED);
    }
  }, [stop]);

  /** Changes the tempo, or which hands sound, while the music goes on. */
  const change = useCallback((next: Changes) => {
    changed.current = { ...changed.current, ...next };
    if (next.tempo !== undefined) playing.current?.setTempo(next.tempo);
    if (next.sounds) playing.current?.setSounds(next.sounds);
  }, []);

  useEffect(() => {
    // Music that goes on while nobody looks would only lose its place.
    const hide = () => {
      if (document.visibilityState === 'hidden') stop();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      stop();
    };
  }, [stop]);

  return { state, trouble, play, stop, change };
}
