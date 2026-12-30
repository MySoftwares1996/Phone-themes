import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';

import { feel } from '../design/feel';
import { reduceMotion } from '../design/motionPrefs';
import { atPace } from '../design/pace';

const WIDTH = 66;
const HEIGHT = 32;
const THUMB = 40;

/** The iPhone's wide switch as a picture: the green comes up softly as its long white thumb springs across. */
export function ToggleFace({ value, held }: { value: boolean; /** 0 to 1: a finger lies on it, and its thumb swells. */ held?: Animated.Value }) {
  const [at] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    if (reduceMotion()) at.setValue(value ? 1 : 0);
    else Animated.spring(at, { ...atPace({ stiffness: 170, damping: 24 }), mass: 1, toValue: value ? 1 : 0, useNativeDriver: true }).start();
  }, [at, value]);
  return (
    <Animated.View pointerEvents="none" style={styles.track}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.on, { opacity: at.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }]} />
      <Animated.View style={[styles.thumb, { transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [0, WIDTH - THUMB - 4] }) }, ...(held ? [{ scale: held.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }) }] : [])] }]} />
    </Animated.View>
  );
}

/** The switch by itself. In a list the whole row is one: see SwitchRow. */
export function Toggle({ value, onValueChange, label }: { value: boolean; onValueChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      hitSlop={12}
      onPress={() => {
        feel(value ? 'off' : 'on');
        onValueChange(!value);
      }}
    >
      <ToggleFace value={value} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: WIDTH, height: HEIGHT, borderRadius: HEIGHT / 2, padding: 2, backgroundColor: 'rgba(120,120,128,0.2)' },
  on: { borderRadius: HEIGHT / 2, backgroundColor: '#43CD67' },
  thumb: { width: THUMB, height: HEIGHT - 4, borderRadius: (HEIGHT - 4) / 2, backgroundColor: '#FFFFFF', boxShadow: '0px 3px 10px rgba(0,0,0,0.14)' },
});
