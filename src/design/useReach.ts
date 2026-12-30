import { useRef, useState } from 'react';
import type { Insets, LayoutChangeEvent, PressableProps } from 'react-native';

import { touch } from './tokens';

/** How far a place to touch reaches past what is drawn, at most: further, it would lie over its neighbour. */
const MOST = 16;

/**
 * A button drawn smaller than a fingertip is as easy to hit as a large one: its place to touch grows to 48 dp each way.
 * `given`: the button says itself how far it reaches. Only a small one is drawn a second time for it.
 */
export function useReach(given: PressableProps['hitSlop'], on: boolean) {
  const size = useRef({ width: 0, height: 0 });
  const [reach, setReach] = useState<Insets>();
  const measured = (e: LayoutChangeEvent) => {
    const { width, height } = (size.current = e.nativeEvent.layout);
    if (given != null || !on || !width || !height) return;
    const [across, down] = [width, height].map((n) => Math.min(MOST, Math.max(0, Math.ceil((touch.min - n) / 2))));
    if (across === (reach?.left ?? 0) && down === (reach?.top ?? 0)) return;
    setReach({ left: across, right: across, top: down, bottom: down });
  };
  return { size, measured, hitSlop: given ?? reach };
}
