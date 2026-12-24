import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/** The glass look every app icon shares: a pale tile under it, a shine over its top half and a lit edge. */
export function GlassTile({ size, radius, children }: { size: number; radius: number; children: ReactNode }) {
  const shape = { width: size, height: size, borderRadius: radius };
  return (
    <View style={[styles.tile, shape]}>
      {children}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.edge, { borderRadius: radius }]}>
        <LinearGradient colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0.04)']} style={styles.shine} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { overflow: 'hidden', backgroundColor: '#F4F2EF' },
  edge: { overflow: 'hidden', boxShadow: 'inset 0px 1px 1px rgba(255,255,255,0.75), inset 0px 0px 0px 1px rgba(255,255,255,0.35)' },
  shine: { height: '46%' },
});
