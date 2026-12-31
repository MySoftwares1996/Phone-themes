import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { openShortcut, type Shortcut } from '../apps';
import { CORNER } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { placeOf } from '../startApp';
import { takeOff } from '../takeOff';
import { Press } from './Press';

const SYMBOLS = { phone: 'call', messages: 'chatbubble', browser: 'globe', camera: 'camera' } as const;

/** The two that are drawn as on an iPhone, green: the launcher's own apps stand there (its Messages is in no list of apps). */
const GREEN = { phone: ['#7BF47C', '#0DBB34'], messages: ['#7CF58A', '#0CBD2A'] } as const;

/** A dock icon drawn here: Phone and Messages as on an iPhone, and a plain symbol for the others until their app is known. */
export function AppIcon({ shortcut, tileSize: tile }: { shortcut: Shortcut; tileSize: number }) {
  const corner = CORNER[useLauncherSettings().settings.iconShape];
  const picture = useRef<ComponentRef<typeof View>>(null);
  const own = (shortcut.key === 'phone' || shortcut.key === 'messages') && (
    <LinearGradient colors={GREEN[shortcut.key]} style={[styles.glass, { width: tile, height: tile, borderRadius: tile * corner }]}>
      <Ionicons name={SYMBOLS[shortcut.key]} size={tile * 0.62} color="#FFFFFF" />
    </LinearGradient>
  );
  const open = () => {
    const from = placeOf(picture.current);
    const start = () => void openShortcut(shortcut, from);
    if (own && from) takeOff(start, { place: from, node: own });
    else start();
  };
  if (own) {
    return (
      <Press accessibilityLabel={shortcut.label} onPress={open} style={styles.full}>
        <View ref={picture} collapsable={false}>
          {own}
        </View>
      </Press>
    );
  }
  return (
    <Press accessibilityLabel={shortcut.label} onPress={open} style={styles.full}>
      <View ref={picture} collapsable={false} style={[styles.tile, { width: tile, height: tile, borderRadius: tile / 2 }]}>
        <Ionicons name={SYMBOLS[shortcut.key]} size={tile * 0.5} color="#FFFFFF" />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  full: { width: '100%', alignItems: 'center' },
  // Glass: light caught along the top edge.
  glass: { alignItems: 'center', justifyContent: 'center', boxShadow: 'inset 0px 1.5px 1px rgba(255,255,255,0.65), inset 0px -1px 1px rgba(255,255,255,0.25)' },
  tile: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
});
