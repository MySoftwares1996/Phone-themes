import { useCallback, useEffect, useRef } from 'react';

/**
 * A function that stays the same from one drawing to the next and always calls the newest `fn`. For gesture
 * handlers: rebuilt under a finger, they forget how far it has gone and the swipe starts over.
 */
export function useLatest<A extends unknown[]>(fn: (...args: A) => void) {
  const newest = useRef(fn);
  useEffect(() => {
    newest.current = fn;
  });
  return useCallback((...args: A) => newest.current(...args), []);
}
