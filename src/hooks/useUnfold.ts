import { useMemo } from 'react';
import { Animated, useWindowDimensions } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';

/** How round the sheet's top corners are while it is on its way; they end above the screen's edge. */
export const LIP = 40;

/** How long (a part of the whole way) one row takes to come forward, and the latest it may begin. */
const TAKES = 0.45;
const LATEST = 0.7;

/**
 * All that moves with a sheet that comes up from below. Everything hangs on the one value the finger (or the spring after
 * it) moves, so it goes back the same way when the sheet is let down again, and nothing can be left half done.
 */
const between = (y: Animated.Value, height: number) => {
  /** Where `y` stands with this part of the way done: 0 closed, 1 open. */
  const at = (part: number) => height * (1 - part);
  return (parts: readonly number[], values: readonly number[]) =>
    y.interpolate({ inputRange: parts.map(at).reverse(), outputRange: [...values].reverse(), extrapolate: 'clamp' });
};

/** The home screen as a sheet rises over it: its icons step back, the wallpaper comes a little nearer, and it grows darker. */
export function useStepBack(y: Animated.Value) {
  const { height } = useWindowDimensions();
  return useMemo(() => {
    if (reduceMotion()) return { icons: undefined, wallpaper: undefined, shade: undefined };
    const to = between(y, height);
    return {
      icons: { opacity: to([0, 0.75], [1, 0.15]), transform: [{ scale: to([0, 1], [1, 0.88]) }] },
      wallpaper: { transform: [{ scale: to([0, 1], [1, 1.09]) }] },
      shade: { opacity: to([0, 1], [0, 0.45]) },
    };
  }, [y, height]);
}

/** The sheet itself, its search field, and its icons: row after row they rise, grow and gather into their places. */
export function useUnfold(y: Animated.Value, { columns, rowHeight, top }: { columns: number; rowHeight: number; top: number }) {
  const { height } = useWindowDimensions();
  return useMemo(() => {
    const to = between(y, height);
    const sheet = { transform: [{ translateY: to([0, 1], [height + LIP, 0]) }] };
    if (reduceMotion()) return { sheet, search: undefined, cell: () => undefined };
    const cells = Array.from({ length: Math.ceil((height - top) / rowHeight) }, (_, row) => {
      const from = Math.min(LATEST, (top + row * rowHeight) / height);
      const till = Math.min(1, from + TAKES);
      const half = (from + till) / 2;
      return Array.from({ length: columns }, (_, column) => ({
        opacity: to([from, half], [0, 1]),
        transform: [
          { translateY: to([from, till], [56, 0]) },
          { translateX: to([from, till], [(column - (columns - 1) / 2) * 30, 0]) },
          // A touch too large just before it rests.
          { scale: to([from, till - 0.1, till], [0.78, 1.03, 1]) },
        ],
      }));
    });
    return {
      sheet,
      search: { opacity: to([0.05, 0.4], [0, 1]), transform: [{ translateY: to([0.05, 0.7], [24, 0]) }, { scale: to([0.05, 0.6, 0.7], [0.8, 1.02, 1]) }] },
      /** For the icon at this place in the list; none for those below the screen's edge. */
      cell: (index: number) => cells[Math.floor(index / columns)]?.[index % columns],
    };
  }, [y, height, columns, rowHeight, top]);
}
