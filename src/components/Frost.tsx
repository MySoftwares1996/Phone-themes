import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { md, usePixel } from '../pixel/md';

/**
 * Dark frosted glass, as on the ColorOS control and notification centres: a
 * smoky translucent body, a soft glow along the top-left edge and a thin
 * light rim. Sits over a blurred, darkened home screen.
 * `tone` "white" is the lit state (white disc, dark icon on top); "green" is
 * the tinted "on" state some toggles use.
 */
export function Frost({
  radius,
  tone = 'smoke',
  style,
  children,
}: {
  radius: number;
  tone?: 'smoke' | 'white' | 'green' | 'dim';
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const pixel = usePixel();
  if (pixel) {
    // Pixel: flat tonal surfaces. "white" (lit) is the primary colour, as on Pixel's Quick Settings.
    const bg =
      tone === 'white' ? md.primary : tone === 'green' ? md.primaryContainer : tone === 'dim' ? md.surfaceContainer : md.surfaceContainerHighest;
    return <View style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: bg }, style]}>{children}</View>;
  }
  const colors: [string, string] =
    tone === 'white'
      ? ['rgba(255,255,255,0.98)', 'rgba(236,242,252,0.94)']
      : tone === 'green'
        ? ['rgba(76,150,96,0.62)', 'rgba(40,96,60,0.58)']
        : tone === 'dim'
          ? ['rgba(255,255,255,0.07)', 'rgba(255,255,255,0.04)']
          : ['rgba(255,255,255,0.17)', 'rgba(255,255,255,0.07)'];
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
      <LinearGradient
        pointerEvents="none"
        colors={colors}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {tone !== 'white' && (
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.7, y: 0.7 }}
          style={StyleSheet.absoluteFill}
        />
      )}
      {tone !== 'white' && (
        // Real glass is lit along its top edge and a touch darker at the bottom, which gives it depth.
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.10)']}
          start={{ x: 0.5, y: 0.55 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View pointerEvents="none" style={[styles.edge, { left: radius * 0.5, right: radius * 0.5 }, tone === 'white' && styles.edgeLit]} />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: radius,
            // One thin line, the same strength all the way round.
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: 'rgba(255,255,255,0.3)',
          },
        ]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // The bright line where light catches the top edge of the glass.
  edge: { position: 'absolute', top: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.42)' },
  edgeLit: { backgroundColor: 'rgba(255,255,255,1)' },
});
