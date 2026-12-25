import { useState } from 'react';
import { Animated, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { useGive } from './useGive';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Anything taller than this is a backdrop or a whole area, not a button: it stays still. */
const BUTTON_MAX_HEIGHT = 160;
/** A wide row gives less than a small button, or its ends would jump. */
const WIDE = 200;

/** Pressable, giving softly under the finger. */
export function SoftPressable({ style, onPressIn, onPressOut, onLayout, ...props }: PressableProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [pressed, setPressed] = useState(false);
  const still = !(props.onPress || props.onLongPress) || props.disabled || size.height > BUTTON_MAX_HEIGHT;
  const give = useGive(size.width > WIDE ? 0.975 : 0.93);
  const own = (typeof style === 'function' ? style({ pressed }) : style) as StyleProp<ViewStyle>;
  const transform = StyleSheet.flatten(own)?.transform;
  return (
    <AnimatedPressable
      {...props}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize({ width, height });
        onLayout?.(e);
      }}
      onPressIn={(e) => {
        setPressed(true);
        if (!still) give.onPressIn();
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        give.onPressOut();
        onPressOut?.(e);
      }}
      style={[own, { transform: [...(Array.isArray(transform) ? transform : []), { scale: give.scale }] }]}
    />
  );
}
