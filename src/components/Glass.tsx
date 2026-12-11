import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../theme/ThemeContext';
import type { Palette } from '../theme/themes';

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
  inset = false,
  style,
  children,
}: {
  radius: number;
  tint?: string;
  /** 0..1.5: how frosted (opaque) the pane looks. */
  intensity?: number;
  /** Pressed into the background instead of raised (soft UI; e.g. while pressed). */
  inset?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const theme = useTheme();
  if (theme.style === 'soft') {
    return (
      <View style={[softSurface(theme.colors, radius, { tint, inset }), style]}>
        {tint && !inset ? (
          // Colored controls: a faint sheen so they read as a raised, rounded button.
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0)']}
            style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
          />
        ) : null}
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
      {/* Rim light: brightest top-left, fading toward bottom-right. */}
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
  rim: {
    borderWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.75)',
    borderLeftColor: 'rgba(255,255,255,0.5)',
    borderRightColor: 'rgba(255,255,255,0.18)',
    borderBottomColor: 'rgba(255,255,255,0.14)',
  },
  rimTinted: {
    borderTopColor: 'rgba(255,255,255,0.8)',
    borderLeftColor: 'rgba(255,255,255,0.55)',
    borderRightColor: 'rgba(255,255,255,0.25)',
    borderBottomColor: 'rgba(255,255,255,0.2)',
  },
});

/**
 * The style of a soft UI surface: the background's own color, raised by a light
 * shadow to the top left and a dark one to the bottom right (or pressed in by
 * the same shadows inside). Usable on any view, e.g. a TextInput.
 */
export function softSurface(
  c: Palette,
  radius: number,
  { tint, inset = false, depth = 1 }: { tint?: string; inset?: boolean; depth?: number } = {}
): ViewStyle {
  // Shadow distance grows with the surface's roundness (a proxy for its size).
  const d = Math.round(Math.max(3, Math.min(9, radius * 0.3)) * depth);
  const boxShadow = inset
    ? `inset ${d * 0.6}px ${d * 0.6}px ${d * 1.2}px ${c.shadowDark}, inset ${-d * 0.6}px ${-d * 0.6}px ${d * 1.2}px ${c.shadowLight}`
    : `${-d}px ${-d}px ${d * 2}px ${c.shadowLight}, ${d}px ${d}px ${d * 2}px ${c.shadowDark}`;
  return {
    borderRadius: radius,
    backgroundColor: tint ?? c.surface,
    boxShadow,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: inset ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.6)',
  };
}
