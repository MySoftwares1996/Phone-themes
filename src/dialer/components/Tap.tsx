import React from 'react';
import { Animated, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';

import { useGive } from '../../design/useGive';
import { useReach } from '../../design/useReach';

/**
 * Pressable with a quick spring "press" scale on the native driver (runs on the UI thread,
 * so it stays smooth even while JavaScript is busy). A plain Pressable inside: the soft one shrinks by itself, and
 * the two together made buttons give twice.
 */
export function Tap({style, children, scaleTo = 0.94, hitSlop: given, onLayout, ...rest}: PressableProps & {style?: StyleProp<ViewStyle>; scaleTo?: number; children: React.ReactNode}) {
  const give = useGive(scaleTo);
  const {measured, hitSlop} = useReach(given, true);
  return (
    <Pressable
      hitSlop={hitSlop}
      onLayout={e => {
        measured(e);
        onLayout?.(e);
      }}
      pressRetentionOffset={{top: 24, bottom: 24, left: 24, right: 24}}
      {...rest}
      onPressIn={e => {
        give.onPressIn();
        rest.onPressIn?.(e);
      }}
      onPressOut={e => {
        give.onPressOut();
        rest.onPressOut?.(e);
      }}>
      <Animated.View style={[style, {transform: [{scale: give.scale}]}]}>{children}</Animated.View>
    </Pressable>
  );
}
