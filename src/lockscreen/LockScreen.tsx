import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { BackHandler, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { Text } from '../design/systemFont';
import { loadLock } from './config';
import { LockFace } from './LockFace';
import { LockFoot } from './LockFoot';

/** The screen Android shows when the phone is woken: the chosen layout, Torch, Camera and swipe up to open. */
export default function LockScreen() {
  const [{ layout, looks }] = useState(loadLock);
  const [swipe] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy < -12 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderRelease: (_, g) => {
        if (g.dy < -90 || g.vy < -0.8) LauncherKit?.unlockLockScreen();
      },
    }),
  );
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <View style={styles.fill} {...swipe.panHandlers}>
        <LockFace layout={layout} look={looks[layout]} />
        <LockFoot look={looks[layout]} glass={layout === 'glance'} />
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000000' },
  broken: { alignItems: 'center', justifyContent: 'center' },
  hintText: { color: 'rgba(255,255,255,0.85)', fontSize: 12 },
});

/** If the design cannot be drawn, never stand in the way: a plain screen that opens the phone. */
export const lockFallback = () => (
  <Pressable accessibilityRole="button" onPress={() => LauncherKit?.unlockLockScreen()} style={[styles.fill, styles.broken]}>
    <Text style={styles.hintText}>Tap to open</Text>
  </Pressable>
);
