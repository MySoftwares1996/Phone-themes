import { useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { useGive } from '../design/useGive';
import { hapticLong } from '../haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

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
  const [pressed, setPressed] = useState(false);
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onPressIn={() => {
        setPressed(true);
        onPressIn();
      }}
      onPressOut={() => {
        setPressed(false);
        onPressOut();
      }}
      onLongPress={
        onLongPress &&
        (() => {
          hapticLong();
          onLongPress();
        })
      }
      delayLongPress={350}
      style={[styles.center, style, pressed && styles.pressed, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  pressed: { opacity: 0.75 },
});
