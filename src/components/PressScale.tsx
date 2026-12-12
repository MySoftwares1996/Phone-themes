import { useRef, type ReactNode } from 'react';
import { Animated, Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { useLauncherSettings } from '../settings/LauncherSettings';

/**
 * A Pressable that sinks and springs back under the finger, like a real
 * button. With animations off it just dims.
 */
export function PressScale({
  onPress,
  style,
  contentStyle,
  children,
  ...rest
}: {
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
  accessibilityRole?: 'button';
  accessibilityLabel?: string;
}) {
  const { animations } = useLauncherSettings().settings;
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: v === 1 ? 14 : 0 }).start();

  return (
    <Pressable
      {...rest}
      onPress={onPress}
      onPressIn={() => animations && to(0.88)}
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
