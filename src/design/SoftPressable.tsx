import { useState } from 'react';
import { Animated, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { useGive } from './useGive';
import { useReach } from './useReach';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Anything taller than this is a backdrop or a whole area, not a button: it stays still. */
const BUTTON_MAX_HEIGHT = 160;
/** A wide row gives less than a small button, or its ends would jump. */
const WIDE = 200;

/** Pressable, giving softly under the finger. */
export function SoftPressable({ style, onPressIn, onPressOut, onLayout, hitSlop: given, ...props }: PressableProps) {
  // Looked at only when a finger comes down, so being measured does not draw the button (and all in it) again.
  const { size, measured, hitSlop } = useReach(given, !!(props.onPress || props.onLongPress));
  // Only a style that asks about it is worked out again while pressed.
  const asks = typeof style === 'function';
  const [pressed, setPressed] = useState(false);
  const give = useGive();
  const own = (asks ? style({ pressed }) : style) as StyleProp<ViewStyle>;
  const transform = StyleSheet.flatten(own)?.transform;
  return (
    <AnimatedPressable
      {...props}
      hitSlop={hitSlop}
      onLayout={(e) => {
        measured(e);
        onLayout?.(e);
      }}
      onPressIn={(e) => {
        if (asks) setPressed(true);
        const { width, height } = size.current;
        if ((props.onPress || props.onLongPress) && !props.disabled && height <= BUTTON_MAX_HEIGHT) give.onPressIn(width > WIDE ? 0.965 : 0.93);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (asks) setPressed(false);
        give.onPressOut();
        onPressOut?.(e);
      }}
      style={[own, { transform: [...(Array.isArray(transform) ? transform : []), { scale: give.scale }] }]}
    />
  );
}
