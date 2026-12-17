import { useRef, type ReactNode } from 'react';
import { Animated, Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { haptic } from '../haptics';
import { useMotion } from '../hooks/useMotion';

/**
 * A Pressable that sinks and springs back under the finger, like a real
 * button. With animations off it just dims.
 */
export function PressScale({
  onPress,
  onLongPress,
  style,
  contentStyle,
  children,
  ...rest
}: {
  onPress?: () => void;
  onLongPress?: () => void;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
  accessibilityRole?: 'button';
  accessibilityLabel?: string;
}) {
  const { animations } = useMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: v === 1 ? 6 : 0 }).start();

  return (
    <Pressable
      {...rest}
      onPress={onPress}
      onLongPress={
        onLongPress &&
        (() => {
          haptic('long');
          onLongPress();
        })
      }
      delayLongPress={350}
      onPressIn={() => animations && to(0.92)}
      onPressOut={() => animations && to(1)}
      style={style}
    >
      {({ pressed }) => (
        <Animated.View style={[{ alignItems: 'center', transform: [{ scale }], opacity: !animations && pressed ? 0.6 : 1 }, contentStyle]}>
          {children}
        </Animated.View>
      )}
    </Pressable>
  );
}
