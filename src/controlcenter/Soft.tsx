import { useState, type ReactNode } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode };

/** A button that gives under the finger, springs back, and ticks as it does its job. */
export function Soft({ style, children, onPress, onLongPress, ...props }: Props) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (value: number) => Animated.spring(scale, { toValue: value, speed: 30, bounciness: value === 1 ? 10 : 0, useNativeDriver: true }).start();
  return (
    <AnimatedPressable
      {...props}
      onPressIn={() => to(0.92)}
      onPressOut={() => to(1)}
      onPress={
        onPress &&
        ((e) => {
          LauncherKit?.haptic?.();
          onPress(e);
        })
      }
      onLongPress={onLongPress}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}
