import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';

const FADE_MS = 550;
/** A picture that does not say that it has been read is not waited for longer. */
const MOST_MS = 900;

const Ready = createContext<(() => void) | undefined>(undefined);
/** For a wallpaper's pictures: to be told as each has been read. */
export const useReady = () => useContext(Ready);

/**
 * Wallpapers that take turns: the next one comes up softly over the one before, once its `parts` pictures have been read, so
 * that nothing bare is seen between them. `through`: the one before goes as the next comes, where something else shows round it.
 */
export function Swap<T>({ id, of, parts, through, draw }: { id: string; of: T; parts: number; through?: boolean; draw: (of: T) => ReactNode }) {
  const [at, setAt] = useState<{ id: string; of: T; old: { id: string; of: T } | null; come: Animated.Value }>(() => ({ id, of, old: null, come: new Animated.Value(1) }));
  if (at.id !== id) setAt({ id, of, old: { id: at.id, of: at.of }, come: new Animated.Value(0) });
  const { old, come } = at;
  const waits = useRef<() => void>(undefined);
  useEffect(() => {
    if (!old) return;
    let left = parts;
    let goes = false;
    const done = () => setAt((a) => (a.come === come ? { ...a, old: null } : a));
    const go = () => {
      if (goes) return;
      goes = true;
      Animated.timing(come, { toValue: 1, duration: reduceMotion() ? 0 : FADE_MS, useNativeDriver: true }).start(done);
    };
    waits.current = () => {
      left -= 1;
      if (left <= 0) go();
    };
    const timer = setTimeout(go, MOST_MS);
    return () => {
      clearTimeout(timer);
      waits.current = undefined;
    };
  }, [old, come, parts]);
  const [ready] = useState(() => () => waits.current?.());
  return (
    <>
      {old && (
        <Animated.View key={old.id} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: through ? come.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) : 1 }]}>
          {draw(old.of)}
        </Animated.View>
      )}
      <Animated.View key={id} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: come }]}>
        <Ready.Provider value={ready}>{draw(of)}</Ready.Provider>
      </Animated.View>
    </>
  );
}
