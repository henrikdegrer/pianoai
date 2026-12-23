// Plays music from a component: loads the sound, plays, and stops when the screen goes away.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Playing, type PlayingOptions } from './playing';
import type { Music } from './music/timing';
import { Piano, loadPiano, onSoundLost } from './sound';

/** still: nothing plays. loading: the sound is on its way. playing: it counts or plays. */
export type PlayState = 'still' | 'loading' | 'playing';

export const NO_SOUND = 'The piano sound could not be loaded. Check the connection and try again.';

export function usePlaying() {
  const [state, setState] = useState<PlayState>('still');
  const [trouble, setTrouble] = useState('');
  const playing = useRef<Playing | null>(null);
  /** Counts every start and stop, so that a stop also counts while the sound loads. */
  const turn = useRef(0);
  const release = useRef(() => {});

  const stop = useCallback(() => {
    turn.current++;
    release.current();
    playing.current?.stop();
    playing.current = null;
    setState('still');
  }, []);

  /** Call this from a tap: the iPad lets sound start only then. */
  const play = useCallback(async (music: Music, options: PlayingOptions) => {
    stop();
    const mine = turn.current;
    setTrouble('');
    setState('loading');
    try {
      const piano = new Piano();
      await loadPiano();
      if (mine !== turn.current) return;
      const next = new Playing(piano, music, {
        ...options,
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
      setState('still');
      setTrouble(NO_SOUND);
    }
  }, [stop]);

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

  return { state, trouble, play, stop, playing };
}
