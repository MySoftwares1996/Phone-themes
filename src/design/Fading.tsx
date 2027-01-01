import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

import { reduceMotion } from './motionPrefs';
import { paced } from './pace';
import { RESTS_PART, soft } from './soft';

/** Comes and goes softly in the place it has, instead of being there and not there. It keeps that place. */
export function Fading({ shown, style, children }: { shown: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const [at] = useState(() => new Animated.Value(shown ? 1 : 0));
  useEffect(() => {
    if (reduceMotion()) at.setValue(shown ? 1 : 0);
    else Animated.spring(at, { ...soft(11), ...RESTS_PART, toValue: shown ? 1 : 0 }).start();
  }, [at, shown]);
  const [scale] = useState(() => at.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }));
  return (
    <Animated.View
      pointerEvents={shown ? 'box-none' : 'none'}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      style={[style, { opacity: at, transform: [{ scale }] }]}
    >
      {children}
    </Animated.View>
  );
}

/** What is new on a page rises a little into its place and fades in. `still`: it came with the page, which has a movement of its own. `soon`: the room for it is there already, and is not to be seen empty. */
export function Rising({ still, soon, style, children }: { still?: boolean; soon?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const [at] = useState(() => new Animated.Value(still || reduceMotion() ? 1 : 0));
  useEffect(() => {
    if (!still && !reduceMotion()) Animated.spring(at, { ...soft(soon ? 24 : 10), ...RESTS_PART, toValue: 1 }).start();
    // Only as it comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  const [look] = useState(() => ({ opacity: at, transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [soon ? 6 : 16, 0] }) }] }));
  return <Animated.View pointerEvents="box-none" style={[style, look]}>{children}</Animated.View>;
}

/** What a thing was drawn at before, for the way from there to its new size. */
class Size {
  readonly scale = new Animated.Value(1);
  constructor(private size: number) {}
  to(size: number) {
    const was = this.size;
    this.size = size;
    if (was === size || reduceMotion()) return;
    this.scale.setValue(was / size);
    Animated.spring(this.scale, { ...soft(12), ...RESTS_PART, toValue: 1 }).start();
  }
}

/** Something drawn larger or smaller than before grows and shrinks to that. */
export function Resizing({ size, children }: { size: number; children: ReactNode }) {
  const [at] = useState(() => new Size(size));
  useLayoutEffect(() => at.to(size), [at, size]);
  const [look] = useState(() => ({ transform: [{ scale: at.scale }] }));
  return <Animated.View style={look}>{children}</Animated.View>;
}

/** For what is swapped as a whole: the old fades out, then `change` is made, and the new fades in. `seen` is its opacity. */
export function useSwap() {
  const [seen] = useState(() => new Animated.Value(1));
  const swap = useCallback(
    (change: () => void) => {
      if (reduceMotion()) return change();
      Animated.timing(seen, { toValue: 0, duration: paced(90), useNativeDriver: true }).start(() => {
        change();
        Animated.spring(seen, { ...soft(12), ...RESTS_PART, toValue: 1 }).start();
      });
    },
    [seen],
  );
  return { seen, swap };
}
