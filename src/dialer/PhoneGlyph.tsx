import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import type { IconStyle } from '../../modules/launcher-kit';

/**
 * The Phone app's icon in the current icon style: a green tile with a white
 * handset (colorful, original), a green handset (glass, which draws its own
 * glass tile behind), or the theme's tint (tinted).
 */
export function PhoneGlyph({
  size,
  iconStyle,
  radius,
  tint,
}: {
  size: number;
  iconStyle: IconStyle;
  radius: number;
  tint: string;
}) {
  if (iconStyle === 'glass') return <Ionicons name="call" size={size * 0.46} color="#34C759" />;
  if (iconStyle === 'tinted') return <Ionicons name="call" size={size * 0.46} color={tint} />;
  return (
    <View style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden' }}>
      <LinearGradient colors={['#6CF58A', '#1DC943']} style={[StyleSheet.absoluteFill, styles.center]}>
        <Ionicons name="call" size={size * 0.52} color="#FFFFFF" />
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
