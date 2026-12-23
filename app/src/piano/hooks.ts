import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** A second tap that comes this soon was meant for the button that stood there before. In milliseconds. */
export const DOUBLE_TAP = 350;

/** After a tap that closes something: a second tap that comes right after it is not for what stands there now. */
export function ignoreNextTap() {
  const ignore = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener('click', ignore, { capture: true });
  window.setTimeout(() => window.removeEventListener('click', ignore, { capture: true }), DOUBLE_TAP);
}

/** The newest value, for code that runs later than the render that made it. */
export function useLatest<T>(value: T) {
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
}

/** Something has been going on for a while, so it is time to say so. */
export function useSlow(busy: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => setSlow(true), 400);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [busy]);
  return slow;
}

/**
 * A page-turning pedal acts as a keyboard, so it can press the main button while both hands play. press is null when
 * there is nothing to press. A pedal that is held down counts once.
 */
export function usePedal(press: (() => void) | null) {
  const latest = useLatest(press);
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const typing = event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]');
      if (!latest.current || typing || event.defaultPrevented || !['PageDown', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      if (!event.repeat) latest.current();
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, [latest]);
}
