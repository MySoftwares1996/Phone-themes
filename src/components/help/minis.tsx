import { memo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import type { Backdrop } from '../../scenery';
import { CORNER, type HomeOptions } from '../../settings/homeOptions';
import { HomeBackdrop } from '../HomeBackdrop';

const ICONS = [0, 1, 2, 3];

/** A small home screen: its wallpaper, with the icons as light shapes on it. */
export const HomeMini = memo(function HomeMini({ picture, photo, scale, shape }: Backdrop & { scale: number; shape: HomeOptions['iconShape'] }) {
  const { width, height } = useWindowDimensions();
  const size = width * scale * 0.15;
  const icon = { width: size, height: size, borderRadius: size * CORNER[shape], backgroundColor: 'rgba(255,255,255,0.86)' };
  const row = (key: number) => (
    <View key={key} style={styles.row}>
      {ICONS.map((i) => (
        <View key={i} style={icon} />
      ))}
    </View>
  );
  return (
    <View pointerEvents="none" style={{ width: width * scale, height: height * scale, borderRadius: 44 * scale, overflow: 'hidden' }}>
      <View style={{ width, height, transformOrigin: 'top left', transform: [{ scale }] }}>
        <HomeBackdrop picture={picture} photo={photo} />
      </View>
      <View style={[StyleSheet.absoluteFill, styles.icons, { paddingHorizontal: width * scale * 0.09, gap: size * 0.55, paddingBottom: size * 0.7 }]}>
        {[0, 1].map(row)}
        <View style={[styles.dock, { padding: size * 0.32, marginHorizontal: -size * 0.32, marginTop: size * 0.7, borderRadius: size * 0.7 }]}>{row(2)}</View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  icons: { justifyContent: 'flex-end' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  dock: { backgroundColor: 'rgba(255,255,255,0.22)' },
});
