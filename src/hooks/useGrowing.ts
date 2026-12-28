import { useEffect, useState } from 'react';

/**
 * How many rows of a long list inside a page to draw: a screenful at once, the rest a few at a time, so that opening it
 * never stops the screen.
 */
export function useGrowing(total: number, step = 20) {
  const [shown, setShown] = useState(step);
  useEffect(() => {
    if (shown >= total) return;
    const next = setTimeout(() => setShown((n) => n + step), 50);
    return () => clearTimeout(next);
  }, [shown, total, step]);
  return Math.min(shown, total);
}
