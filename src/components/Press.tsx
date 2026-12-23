import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { hapticLong } from '../haptics';

/** A button that dims under the finger, with a tick when it is held. */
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onLongPress={
        onLongPress &&
        (() => {
          hapticLong();
          onLongPress();
        })
      }
      delayLongPress={350}
      style={({ pressed }) => [styles.center, style, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  pressed: { opacity: 0.6 },
});
