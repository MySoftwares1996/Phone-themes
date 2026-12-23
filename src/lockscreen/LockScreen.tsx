import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { BackHandler, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { Text } from '../design/systemFont';
import { loadLock } from './config';
import { LockFace } from './LockFace';

/** The screen Android shows when the phone is woken: the chosen layout, Torch, Camera and swipe up to open. */
export default function LockScreen() {
  const [{ layout, looks }] = useState(loadLock);
  // Glass Glance has see-through buttons with a thin edge.
  const glass = layout === 'glance' && styles.glass;
  const [torch, setTorch] = useState(false);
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
        <SafeAreaView style={styles.foot} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Torch"
            accessibilityState={{ selected: torch }}
            onPress={() => setTorch(!!LauncherKit?.toggleTorch())}
            style={[styles.round, glass, torch && styles.on]}
          >
            <Ionicons name="flashlight" size={22} color={torch ? '#111111' : '#FFFFFF'} />
          </Pressable>
          {/* A tap opens too, for anyone who cannot swipe. */}
          <Pressable accessibilityRole="button" onPress={() => LauncherKit?.unlockLockScreen()} style={styles.hint}>
            {glass && <View style={styles.bar} />}
            <Text style={styles.hintText}>Swipe up to open</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Camera" onPress={() => LauncherKit?.openCamera()} style={[styles.round, glass]}>
            <Ionicons name="camera" size={22} color="#FFFFFF" />
          </Pressable>
        </SafeAreaView>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000000' },
  foot: { position: 'absolute', left: 24, right: 24, bottom: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: '#FFFFFF' },
  glass: { backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  bar: { width: 90, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.6)', alignSelf: 'center', marginBottom: 6 },
  broken: { alignItems: 'center', justifyContent: 'center' },
  hint: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  hintText: { color: 'rgba(255,255,255,0.85)', fontSize: 12 },
});

/** If the design cannot be drawn, never stand in the way: a plain screen that opens the phone. */
export const lockFallback = () => (
  <Pressable accessibilityRole="button" onPress={() => LauncherKit?.unlockLockScreen()} style={[styles.fill, styles.broken]}>
    <Text style={styles.hintText}>Tap to open</Text>
  </Pressable>
);
