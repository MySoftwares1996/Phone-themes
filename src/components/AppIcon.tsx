import { Image, StyleSheet } from 'react-native';

import { openShortcut, type Shortcut } from '../apps';
import { glassPicture } from '../icons/glassIcons';
import { Press } from './Press';

/** A dock icon until the phone's own app for the job is known. */
export function AppIcon({ shortcut, tileSize: tile }: { shortcut: Shortcut; tileSize: number }) {
  return (
    <Press accessibilityLabel={shortcut.label} onPress={() => openShortcut(shortcut)} style={styles.full}>
      <Image source={{ uri: glassPicture(shortcut.key) }} style={{ width: tile, height: tile }} />
    </Press>
  );
}

const styles = StyleSheet.create({
  full: { width: '100%', alignItems: 'center' },
});
