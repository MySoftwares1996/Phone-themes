import { type ReactNode } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { feel } from '../design/feel';
import { useGive } from '../design/useGive';
import { useReach } from '../design/useReach';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: ReactNode };

/** A button that gives under the finger, springs back, and ticks as it does its job. */
export function Soft({ style, children, onPress, onLongPress, hitSlop: given, ...props }: Props) {
  const { scale, onPressIn, onPressOut } = useGive(0.92);
  const { measured, hitSlop } = useReach(given, !!(onPress || onLongPress));
  return (
    <AnimatedPressable
      {...props}
      hitSlop={hitSlop}
      onLayout={measured}
      onPressIn={() => onPressIn()}
      onPressOut={onPressOut}
      onPress={
        onPress &&
        ((e) => {
          feel('tap');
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
