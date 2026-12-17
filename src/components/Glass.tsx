import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { md, mdDark, usePixel } from '../pixel/md';

/** Turn "#RRGGBB" into rgba() with the given alpha. */
function withAlpha(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * A "liquid glass" pane in the style of iOS 26: a clear body with a soft
 * diagonal sheen, a specular highlight across the top and a light rim that is
 * brightest at the top-left, as if lit from above. Put it over something
 * blurred (or colorful) to read as glass. `tint` gives colored glass, used for
 * active controls.
 */
export function Glass({
  radius,
  tint,
  intensity = 1,
  style,
  children,
  themed,
}: {
  radius: number;
  tint?: string;
  /** 0..1.5: how frosted (opaque) the pane looks. */
  intensity?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** Pixel: follow the light or dark scheme (for screens whose text follows it too). Otherwise always dark, as it
   * sits on the wallpaper with white text. */
  themed?: boolean;
}) {
  const pixel = usePixel();
  const c = themed ? md : mdDark;
  if (pixel) {
    // Pixel: a flat Material surface, no sheen or rim. A tinted (active) pane is the primary container.
    return (
      <View
        style={[
          { borderRadius: radius, overflow: 'hidden', backgroundColor: tint ? c.primaryContainer : intensity < 0.6 ? c.surfaceContainer : c.surfaceContainerHigh },
          style,
        ]}
      >
        {children}
      </View>
    );
  }
  const body: [string, string, string] = tint
    ? [withAlpha(tint, 0.95), withAlpha(tint, 0.78), withAlpha(tint, 0.88)]
    : [
        `rgba(255,255,255,${0.26 * intensity})`,
        `rgba(255,255,255,${0.08 * intensity})`,
        `rgba(255,255,255,${0.15 * intensity})`,
      ];

  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
      <LinearGradient
        pointerEvents="none"
        colors={body}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {/* Specular highlight across the top. */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(255,255,255,0.38)', 'rgba(255,255,255,0)']}
        style={[styles.highlight, { borderTopLeftRadius: radius, borderTopRightRadius: radius }]}
      />
      {/* Rim: a thin line, equally strong on every side. */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.rim,
          { borderRadius: radius },
          tint ? styles.rimTinted : null,
        ]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  highlight: { position: 'absolute', left: 0, right: 0, top: 0, height: '42%' },
  // One thin line, the same strength all the way round (no side fades out).
  rim: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  rimTinted: {
    borderColor: 'rgba(255,255,255,0.55)',
  },
});
