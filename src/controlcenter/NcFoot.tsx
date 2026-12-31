import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '../design/systemFont';
import { controlCenter } from './native';
import { readPhone as read, usePhoneState } from './phoneState';
import { Soft } from './Soft';
import type { IconName } from './tiles';

/** At the foot of the Notification Center: the torch, Do not disturb, the button that clears all, and the camera. */
export function NcFoot({ look, onOpened, clear }: { look: ViewStyle; onOpened: () => void; clear?: ReactNode }) {
  const cc = controlCenter;
  const state = usePhoneState();
  if (!cc || !state) return null;
  const round = (label: string, icon: IconName, on: boolean, onPress: () => void) => (
    <Soft accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} hitSlop={8} onPress={onPress} style={[styles.round, look, on && styles.lit]}>
      <Ionicons name={icon} size={24} color={on ? '#0D2440' : '#FFFFFF'} />
    </Soft>
  );
  const dnd = !!state.dnd;
  return (
    <View style={styles.foot}>
      {state.hasTorch ? round('Torch', 'flashlight', state.torch, () => {
        cc.set('torch', state.torch ? 0 : 1);
        read();
      }) : <View style={styles.round} />}
      <Soft
        accessibilityRole="button"
        accessibilityLabel="Do not disturb"
        accessibilityState={{ selected: dnd }}
        hitSlop={8}
        onPress={() => {
          // Not allowed yet: Android's own page for allowing it is opened.
          if (cc.set('dnd', dnd ? 0 : 1) === 'needs_dnd') {
            cc.openAccess('dnd');
            onOpened();
          }
          read();
        }}
        style={[styles.focus, look, !!clear && styles.wide, dnd && styles.lit]}
      >
        <Ionicons name="moon" size={17} color={dnd ? '#0D2440' : '#FFFFFF'} />
        <Text numberOfLines={1} style={[styles.words, dnd && styles.ink]}>DND</Text>
      </Soft>
      {!!clear && <View style={styles.wide}>{clear}</View>}
      {round('Camera', 'camera', false, () => {
        if (cc.action('camera', 0) === 'ok') onOpened();
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  foot: { paddingTop: 12, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  round: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  lit: { backgroundColor: '#E6FBFF' },
  focus: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, paddingHorizontal: 18, borderRadius: 23 },
  // Two between the round ones share the room evenly.
  wide: { flex: 1, paddingHorizontal: 0 },
  words: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  ink: { color: '#0D2440' },
});
