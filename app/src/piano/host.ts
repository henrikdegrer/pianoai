// What the piano takes from the app around it. This is the one file to change when the parts move into another app:
// let it hand on what that app already has.
import { useEffect } from 'react';

let shared: AudioContext | null = null;

/**
 * The way to the speaker, woken up if it slept. The browser allows only a few of these, so an app shares one. The first
 * call has to come from a tap, because the iPad lets sound start only then. null if the browser has no sound.
 */
export function audio(): AudioContext | null {
  if (!shared) {
    if (!window.AudioContext) return null;
    shared = new AudioContext();
    // An iPad in silent mode mutes a web page unless the page says that it plays music.
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
  }
  // Safari also has the state "interrupted", after a phone call or when the app was put away.
  if (shared.state !== 'running') void shared.resume().catch(() => {});
  return shared;
}

/** Gives this way to the speaker up, because it stays silent. The next tap makes a new one. */
export function giveUpAudio() {
  const old = shared;
  shared = null;
  void old?.close().catch(() => {});
}

/** Keeps the screen on while this is wanted, the way a music stand does not go dark. */
export function useScreenOn(wanted = true) {
  useEffect(() => {
    if (!wanted) return;
    let lock: WakeLockSentinel | null = null;
    let closed = false;
    const ask = async () => {
      if (closed || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (closed) void next.release().catch(() => {});
        else lock = next;
      } catch {
        // Safari says no until the player has touched the screen, so the next tap asks again.
        if (!closed) document.addEventListener('click', again, { once: true });
      }
    };
    const again = () => void ask();
    void ask();
    // The device lets go of the lock when the app is put away, so it is asked for again on return.
    document.addEventListener('visibilitychange', again);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', again);
      document.removeEventListener('click', again);
      void lock?.release().catch(() => {});
    };
  }, [wanted]);
}
