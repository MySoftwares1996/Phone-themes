import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View, type ViewStyle } from 'react-native';

import { feel } from '../design/feel';
import { lasting, reduceMotion } from '../design/motionPrefs';
import { Text } from '../design/systemFont';
import { Soft } from './Soft';

/** The button that clears the Notification Center: at the foot, between Do not disturb and the camera, or beside the title. */
export type ClearStyle = 'cross' | 'two' | 'word' | 'count' | 'ticks' | 'bin' | 'foot';
export const CLEAR_STYLES: { id: ClearStyle; label: string }[] = [
  { id: 'foot', label: 'At the bottom' },
  { id: 'cross', label: 'Cross' },
  { id: 'two', label: 'Two taps' },
  { id: 'word', label: 'Clear' },
  { id: 'count', label: 'With number' },
  { id: 'ticks', label: 'Ticks' },
  { id: 'bin', label: 'Bin' },
];

/** So long the second tap is waited for, in ms. */
const WAITS_MS = 3000;
const OPEN = 86;

/** As on an iPhone: the first tap turns the cross into the word, the second one clears. */
function TwoTaps({ look, onClear }: { look: ViewStyle; onClear: () => void }) {
  const [sure, setSure] = useState(false);
  const [open] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(open, { toValue: sure ? 1 : 0, duration: reduceMotion() ? 0 : lasting(200), useNativeDriver: false }).start();
    if (!sure) return;
    const back = setTimeout(() => setSure(false), WAITS_MS);
    return () => clearTimeout(back);
  }, [sure, open]);
  return (
    <Soft
      accessibilityRole="button"
      accessibilityLabel={sure ? 'Clear all, tap to confirm' : 'Clear all'}
      hitSlop={8}
      onPress={() => {
        if (sure) return onClear();
        feel('tap');
        setSure(true);
      }}
    >
      <Animated.View style={[styles.round, look, { width: open.interpolate({ inputRange: [0, 1], outputRange: [46, OPEN] }) }]}>
        <Animated.View style={[styles.over, { opacity: open.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
          <Ionicons name="close" size={23} color="#FFFFFF" />
        </Animated.View>
        <Animated.View style={[styles.over, { opacity: open.interpolate({ inputRange: [0.4, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
          <Text numberOfLines={1} style={styles.word}>Clear</Text>
        </Animated.View>
      </Animated.View>
    </Soft>
  );
}

/** `count`: how many it takes away. */
export function ClearButton({ kind, count, look, onClear }: { kind: ClearStyle; count: number; look: ViewStyle; onClear: () => void }) {
  if (kind === 'two') return <TwoTaps look={look} onClear={onClear} />;
  const press = { accessibilityRole: 'button', accessibilityLabel: 'Clear all', hitSlop: 8, onPress: onClear } as const;
  if (kind === 'word' || kind === 'count' || kind === 'foot') {
    return (
      <Soft {...press} style={[styles.pill, kind === 'foot' && styles.narrow, look]}>
        {kind !== 'word' && <Ionicons name="close" size={19} color="#FFFFFF" />}
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.word, styles.gives]}>Clear</Text>
        {kind === 'count' && (
          <View style={styles.badge}>
            <Text style={styles.number}>{count}</Text>
          </View>
        )}
      </Soft>
    );
  }
  return (
    <Soft {...press} style={[styles.round, look]}>
      <Ionicons name={kind === 'ticks' ? 'checkmark-done' : kind === 'bin' ? 'trash-outline' : 'close'} size={kind === 'bin' ? 21 : 23} color="#FFFFFF" />
    </Soft>
  );
}

const styles = StyleSheet.create({
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  over: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 46, paddingHorizontal: 18, borderRadius: 23 },
  narrow: { paddingHorizontal: 10 },
  word: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  gives: { flexShrink: 1 },
  badge: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.9)' },
  number: { color: '#1B1A20', fontSize: 13, fontWeight: '700' },
});
