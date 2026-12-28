import { type ReactNode } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { useGive } from '../design/useGive';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode };

/** A button that gives under the finger, springs back, and ticks as it does its job. */
export function Soft({ style, children, onPress, onLongPress, ...props }: Props) {
  const { scale, onPressIn, onPressOut } = useGive(0.91);
  return (
    <AnimatedPressable
      {...props}
      onPressIn={() => onPressIn()}
      onPressOut={onPressOut}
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
