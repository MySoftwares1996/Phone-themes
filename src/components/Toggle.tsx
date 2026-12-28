import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import { glide } from '../design/glide';
import { reduceMotion } from '../design/motionPrefs';
import { motion } from '../design/tokens';

/** The wide iPhone switch: green when on, with a long white thumb. */
export function Toggle({ value, onValueChange, label }: { value: boolean; onValueChange: (v: boolean) => void; label: string }) {
  const [at] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    if (reduceMotion()) at.setValue(value ? 1 : 0);
    else Animated.timing(at, { toValue: value ? 1 : 0, duration: motion.press, easing: glide, useNativeDriver: true }).start();
  }, [at, value]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={10}
      onPress={() => onValueChange(!value)}
      style={[styles.track, value && styles.on]}
    >
      <Animated.View style={[styles.thumb, { transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: 51, height: 31, borderRadius: 16, padding: 2, backgroundColor: 'rgba(120,120,128,0.32)' },
  on: { backgroundColor: '#34C759' },
  thumb: { width: 27, height: 27, borderRadius: 14, backgroundColor: '#FFFFFF', boxShadow: '0px 2px 4px rgba(0,0,0,0.2)' },
});
