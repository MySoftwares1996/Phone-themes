import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { Text } from '../design/systemFont';
import type { Look } from './config';

// Each wake makes a new lock screen; the torch may still be on from the last one.
let torchWasOn = false;

/** The bottom of the lock screen: the two chosen buttons and the way to open the phone. */
export function LockFoot({ look, glass }: { look: Look; glass: boolean }) {
  const [torch, setTorch] = useState(torchWasOn);
  const button = (kind: Look['left']) => {
    if (kind === 'none') return <View style={styles.gap} />;
    const on = kind === 'torch' && torch;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={kind === 'torch' ? 'Torch' : 'Camera'}
        accessibilityState={kind === 'torch' ? { selected: torch } : undefined}
        onPress={() => (kind === 'torch' ? setTorch((torchWasOn = !!LauncherKit?.toggleTorch())) : LauncherKit?.openCamera())}
        style={[styles.round, glass && styles.glass, on && styles.on]}
      >
        <Ionicons name={kind === 'torch' ? 'flashlight' : 'camera'} size={22} color={on ? '#111111' : '#FFFFFF'} />
      </Pressable>
    );
  };
  return (
    <SafeAreaView style={styles.foot} pointerEvents="box-none">
      {button(look.left)}
      {/* A tap opens too, for anyone who cannot swipe; it stays even when the words are hidden. */}
      <Pressable accessibilityRole="button" accessibilityLabel="Open the phone" onPress={() => LauncherKit?.unlockLockScreen()} style={styles.hint}>
        {look.hint !== 'none' && (glass || look.hint === 'bar') && <View style={styles.bar} />}
        {look.hint === 'both' && <Text style={styles.hintText}>Swipe up to open</Text>}
      </Pressable>
      {button(look.right)}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  foot: { position: 'absolute', left: 24, right: 24, bottom: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  glass: { backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  on: { backgroundColor: '#FFFFFF' },
  gap: { width: 52 },
  hint: { minHeight: 48, minWidth: 110, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  bar: { width: 90, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.6)', marginBottom: 6 },
  hintText: { color: 'rgba(255,255,255,0.85)', fontSize: 12 },
});
