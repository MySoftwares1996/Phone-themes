import { StyleSheet } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { noted } from '../support/errorLog';

function unlock() {
  try {
    LauncherKit?.unlockLockScreen?.();
  } catch (e) {
    noted('LockScreen')(e);
  }
}

/** If the design cannot be drawn, never stand in the way: a plain screen that opens the phone. */
export const lockFallback = () => (
  <Pressable accessibilityRole="button" onPress={unlock} style={styles.page}>
    <Text style={styles.hint}>Tap to open</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000' },
  hint: { color: 'rgba(255,255,255,0.92)', fontSize: 14, fontWeight: '600' },
});
