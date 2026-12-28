import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '../design/systemFont';
import { controlCenter } from './native';
import { Soft } from './Soft';
import type { IconName } from './tiles';

/** At the foot of the Notification Center, as on an iPhone: the torch, Do not disturb and the camera. */
export function NcFoot({ look, onOpened }: { look: ViewStyle; onOpened: () => void }) {
  const cc = controlCenter;
  const [state, setState] = useState(() => cc?.getState());
  useEffect(() => {
    const timer = setInterval(() => setState(cc?.getState()), 2000);
    return () => clearInterval(timer);
  }, [cc]);
  if (!cc || !state) return null;
  const read = () => setState(cc.getState());
  const round = (label: string, icon: IconName, on: boolean, onPress: () => void) => (
    <Soft accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} hitSlop={8} onPress={onPress} style={[styles.round, look, on && styles.lit]}>
      <Ionicons name={icon} size={22} color={on ? '#0D2440' : '#FFFFFF'} />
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
        style={[styles.focus, dnd && styles.lit]}
      >
        <Ionicons name="moon" size={15} color={dnd ? '#0D2440' : '#FFFFFF'} />
        <Text style={[styles.words, dnd && styles.ink]}>Do not disturb</Text>
      </Soft>
      {round('Camera', 'camera', false, () => {
        if (cc.action('camera', 0) === 'ok') onOpened();
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Pushed to the bottom when the list is short.
  foot: { marginTop: 'auto', paddingTop: 12, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  lit: { backgroundColor: '#E6FBFF' },
  focus: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: 18 },
  words: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  ink: { color: '#0D2440' },
});
