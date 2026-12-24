import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { openShortcut, type Shortcut } from '../apps';
import { Press } from './Press';

const SYMBOLS = { phone: 'call', messages: 'chatbubble', browser: 'globe', camera: 'camera' } as const;

/** A dock icon until the phone's own app for the job is known: a plain symbol. */
export function AppIcon({ shortcut, tileSize: tile }: { shortcut: Shortcut; tileSize: number }) {
  return (
    <Press accessibilityLabel={shortcut.label} onPress={() => openShortcut(shortcut)} style={styles.full}>
      <View style={[styles.tile, { width: tile, height: tile, borderRadius: tile / 2 }]}>
        <Ionicons name={SYMBOLS[shortcut.key]} size={tile * 0.5} color="#FFFFFF" />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  full: { width: '100%', alignItems: 'center' },
  tile: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
});
