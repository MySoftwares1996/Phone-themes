import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { feel } from '../design/feel';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { FOCUS_LOOKS, FOCUSES, turnFocus, untilWords, useFocus } from '../focus';
import { HoldPopup, PopupChoices, PopupLabel, PopupLink } from './HoldPopup';

const LONG = [0, 60, 120] as const;
const WORDS = { 0: 'Until off', 60: '1 hour', 120: '2 hours' };

/** The Focus button: the four of them, as on an iPhone. A tap switches one on, another tap off. */
export function FocusPopup({ onClose, onTurned, onOpened }: { onClose: () => void; onTurned: () => void; onOpened?: () => void }) {
  const on = useFocus();
  const [long, setLong] = useState<(typeof LONG)[number]>(0);
  return (
    <HoldPopup title="Focus" onClose={onClose}>
      {FOCUSES.map((id) => {
        const { name, icon, color } = FOCUS_LOOKS[id];
        const lit = on?.mode === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="switch"
            accessibilityLabel={name}
            accessibilityState={{ checked: lit }}
            onPress={() => {
              feel(lit ? 'off' : 'on');
              turnFocus(lit ? null : id, long);
              onTurned();
            }}
            style={[styles.row, lit && styles.lit]}
          >
            <View style={[styles.sign, { backgroundColor: lit ? color : 'rgba(255,255,255,0.14)' }]}>
              <Ionicons name={icon} size={20} color="#FFFFFF" />
            </View>
            <View style={styles.words}>
              <Text style={[styles.name, lit && styles.dark]}>{name}</Text>
              {lit && <Text style={styles.until}>{untilWords(on)}</Text>}
            </View>
          </Pressable>
        );
      })}
      <PopupLabel>For how long</PopupLabel>
      <PopupChoices options={LONG} value={long} label={(v) => WORDS[v]} onChange={setLong} />
      <PopupLink
        title="Focus settings"
        onPress={() => {
          onClose();
          if (LauncherKit?.openOwnPage?.('focus')) onOpened?.();
        }}
      />
    </HoldPopup>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, paddingHorizontal: 12, borderRadius: 29, backgroundColor: 'rgba(255,255,255,0.1)' },
  lit: { backgroundColor: '#FFFFFF' },
  sign: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  name: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  dark: { color: '#15202B' },
  until: { color: '#4A5A68', fontSize: 13 },
});
