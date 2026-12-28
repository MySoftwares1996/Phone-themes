import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import { LauncherKit } from '../../modules/launcher-kit';
import { Text } from '../design/systemFont';
import { dialOf, loadEmergency, showsEmergency } from '../emergency';
import { noted } from '../support/errorLog';

/**
 * The lock screen's "Emergency" button and the card behind it, only when the person turned it on. `onDialPad` is for
 * a phone that would not place the call itself: its dial pad then waits behind the lock.
 */
export function EmergencyCard({ top, onDialPad }: { top: number; onDialPad: () => void }) {
  const [card, setCard] = useState(loadEmergency);
  const [open, setOpen] = useState(false);
  // The lock screen stays loaded: read the card again each time it comes back, and start closed.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setCard(loadEmergency());
      setOpen(false);
    });
    return () => sub.remove();
  }, []);
  if (!showsEmergency(card)) return null;

  const number = dialOf(card);
  const call = () => {
    try {
      if (LauncherKit?.placeCall(number) === false) onDialPad();
    } catch (e) {
      noted('Emergency')(e);
    }
  };

  if (!open) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Emergency card" hitSlop={10} onPress={() => setOpen(true)} style={[styles.pill, { top }]}>
        <Ionicons name="medkit" size={14} color="#FFFFFF" />
        <Text style={styles.pillText}>Emergency</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.cover}>
      <Pressable accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
      <View style={styles.card}>
        <Text style={styles.head}>In an emergency</Text>
        {!!card.name.trim() && <Text style={styles.name}>{card.name}</Text>}
        {!!card.blood.trim() && <Text style={styles.line}>Blood group: {card.blood}</Text>}
        {!!(card.contact.trim() || number) && (
          <Text style={styles.line}>Please call: {[card.contact.trim(), card.phone.trim()].filter(Boolean).join(', ')}</Text>
        )}
        {!!number && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Call ${card.contact.trim() || number}`} onPress={call} style={styles.call}>
            <Ionicons name="call" size={18} color="#FFFFFF" />
            <Text style={styles.callText}>Call {card.contact.trim() || number}</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.close}>
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 13,
    backgroundColor: 'rgba(200,30,30,0.75)',
  },
  pillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  cover: { ...StyleSheet.absoluteFill, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.7)' },
  card: { borderRadius: 24, padding: 22, gap: 8, backgroundColor: '#FFFFFF' },
  head: { color: '#C0261F', fontSize: 14, fontWeight: '800' },
  name: { color: '#000000', fontSize: 24, fontWeight: '800' },
  line: { color: '#000000', fontSize: 17 },
  call: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 25, marginTop: 8, backgroundColor: '#1F9D45' },
  callText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  close: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#555555', fontSize: 15, fontWeight: '600' },
});
