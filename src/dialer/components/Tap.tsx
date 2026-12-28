import React, {useRef} from 'react';
import { Animated, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';

import { reduceMotion } from '../../design/motionPrefs';

/**
 * Pressable with a quick spring "press" scale on the native driver (runs on the UI thread,
 * so it stays smooth even while JavaScript is busy). A plain Pressable inside: the soft one shrinks by itself, and
 * the two together made buttons give twice.
 */
export function Tap({style, children, scaleTo = 0.94, ...rest}: PressableProps & {style?: StyleProp<ViewStyle>; scaleTo?: number; children: React.ReactNode}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => !reduceMotion() && Animated.spring(scale, {toValue: v, useNativeDriver: true, speed: 30, bounciness: 0}).start();
  return (
    <Pressable
      hitSlop={6}
      pressRetentionOffset={{top: 24, bottom: 24, left: 24, right: 24}}
      {...rest}
      onPressIn={e => {
        to(scaleTo);
        rest.onPressIn?.(e);
      }}
      onPressOut={e => {
        to(1);
        rest.onPressOut?.(e);
      }}>
      <Animated.View style={[style, {transform: [{scale}]}]}>{children}</Animated.View>
    </Pressable>
  );
}
