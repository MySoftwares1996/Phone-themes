import { useState, type ReactNode } from 'react';
import { feel } from '../design/feel';
import { Animated, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { reduceMotion } from '../design/motionPrefs';
import { useGive } from '../design/useGive';
import { useReach } from '../design/useReach';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** How see-through it is at rest and fully pressed (useGive's depth). */
const DIMMED = { inputRange: [0.905, 1], outputRange: [0.82, 1] };

/** A button that gives softly under the finger, with a tick when it is held. */
export function Press({
  onPress,
  onLongPress,
  style,
  children,
  accessibilityLabel,
}: {
  onPress?: () => void;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  accessibilityLabel?: string;
}) {
  const { scale, onPressIn, onPressOut } = useGive();
  const { measured, hitSlop } = useReach(undefined, !!(onPress || onLongPress));
  // With "Remove animations" on it does not move, so it dims at once instead.
  const [held] = useState(() => new Animated.Value(1));
  // It dims with the same movement, instead of being drawn again (an icon and its picture) for each touch.
  const [opacity] = useState(() => Animated.multiply(held, scale.interpolate(DIMMED)));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={hitSlop}
      onLayout={measured}
      onPressIn={() => {
        if (reduceMotion()) held.setValue(DIMMED.outputRange[0]);
        onPressIn();
      }}
      onPressOut={() => {
        held.setValue(1);
        onPressOut();
      }}
      onLongPress={
        onLongPress &&
        (() => {
          feel('hold');
          onLongPress();
        })
      }
      delayLongPress={350}
      style={[styles.center, style, { opacity, transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
});
