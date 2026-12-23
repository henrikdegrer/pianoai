import { useEffect, useLayoutEffect, useRef } from 'react';

/** The newest value, for code that runs later than the render that made it. */
export function useLatest<T>(value: T) {
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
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
