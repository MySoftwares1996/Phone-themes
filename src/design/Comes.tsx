import { createContext, useEffect, useState, type ReactNode } from 'react';
import { Animated, AppState, StyleSheet, View } from 'react-native';

import { Arrival } from '../controlcenter/Arrives';
import { reduceMotion } from './motionPrefs';
import { RESTS_PART, soft } from './soft';

/** Whether what is round it is on its way out. */
export const Leaving = createContext(false);

/** How firmly a page is drawn in, and out again. */
const COMES = 13;
const LEAVES = 17;

/** Something that comes and goes: how far it is there (0 to 1), and whether it is still to be drawn. */
export function useComing(open: boolean) {
  const [value] = useState(() => new Animated.Value(0));
  const [here, setHere] = useState(open);
  if (open && !here) setHere(true);
  useEffect(() => {
    if (!here) return;
    const end = () => {
      value.setValue(open ? 1 : 0);
      if (!open) setHere(false);
    };
    if (reduceMotion()) {
      const now = setTimeout(end, 0);
      return () => clearTimeout(now);
    }
    Animated.spring(value, { ...soft(open ? COMES : LEAVES), ...RESTS_PART, toValue: open ? 1 : 0 }).start(({ finished }) => finished && !open && setHere(false));
    if (open) return;
    // Android halts every movement as an app opens: what was going would still be there on the way home.
    const sub = AppState.addEventListener('change', (state) => state !== 'active' && end());
    return () => sub.remove();
  }, [open, here, value]);
  return { value, here };
}

/** Draws it, with the parts in it that unfold (`Arrives`), until it has gone the way it came. */
export function Comes({ open, of, children }: { open: boolean; of: ReturnType<typeof useComing>; children: ReactNode }) {
  if (!of.here) return null;
  return (
    <Arrival value={of.value}>
      <Leaving value={!open}>
        <View style={StyleSheet.absoluteFill} pointerEvents={open ? 'box-none' : 'none'}>
          {children}
        </View>
      </Leaving>
    </Arrival>
  );
}
