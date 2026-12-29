import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { useIcon } from '../components/InstalledAppIcon';
import { CORNER } from '../settings/homeOptions';

/** The sending app's icon; a soft tile of the same size while it is read, with a bell on it for an app that has none. */
export function AppBadge({ packageName, size = 36 }: { packageName: string; size?: number }) {
  const { icon, none } = useIcon(packageName, CORNER.rounded);
  // Known already it is there with its card; read only now, it fades in.
  const [late] = useState(!icon);
  const box = { width: size, height: size };
  if (icon) return <Image source={{ uri: icon }} fadeDuration={late ? 220 : 0} style={box} />;
  return <View style={[box, styles.tile, { borderRadius: size * CORNER.rounded }]}>{none && <Ionicons name="notifications" size={size * 0.5} color="#FFFFFF" />}</View>;
}

const styles = StyleSheet.create({ tile: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' } });
