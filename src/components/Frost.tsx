import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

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
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: radius,
            borderWidth: 1,
            borderTopColor: 'rgba(255,255,255,0.34)',
            borderLeftColor: 'rgba(255,255,255,0.22)',
            borderRightColor: 'rgba(255,255,255,0.10)',
            borderBottomColor: 'rgba(255,255,255,0.08)',
          },
        ]}
      />
      {children}
    </View>
  );
}
