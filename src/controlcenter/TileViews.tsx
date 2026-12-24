import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { INK } from '../components/help/ui';
import { useAppIcon } from '../components/InstalledAppIcon';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { CORNER } from '../settings/homeOptions';
import type { IconName } from './tiles';

export type TileLook = { id: string; name: string; label: string; icon: IconName | null; color: string; state: string; on: boolean; dim?: boolean };

type Props = { tile: TileLook; onPress: () => void; onLongPress?: () => void };

function AppPicture({ packageName, size }: { packageName: string; size: number }) {
  const icon = useAppIcon(packageName, CORNER.rounded);
  const box = { width: size, height: size };
  return icon ? <Image source={{ uri: icon }} style={box} /> : <View style={box} />;
}

/** A wide tile: what it is and how it stands. */
export function LargeTile({ tile, onPress, onLongPress }: Props) {
  const ink = tile.on ? '#FFFFFF' : INK;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tile.name}
      accessibilityState={{ selected: tile.on }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={[styles.large, tile.on && { backgroundColor: tile.color }, tile.dim && styles.dim]}
    >
      <View style={[styles.circle, tile.on && styles.circleOn]}>
        {tile.icon ? <Ionicons name={tile.icon} size={20} color={tile.on ? '#FFFFFF' : tile.color} /> : <AppPicture packageName={tile.id.slice(4)} size={30} />}
      </View>
      <View style={styles.words}>
        <Text numberOfLines={2} style={[styles.name, { color: ink }]}>{tile.name}</Text>
        {tile.state ? <Text numberOfLines={1} style={[styles.state, { color: ink }]}>{tile.state}</Text> : null}
      </View>
    </Pressable>
  );
}

/** A small tile: an icon over its short name. */
export function SmallTile({ tile, onPress, onLongPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tile.name}
      accessibilityState={{ selected: tile.on }}
      accessibilityHint={tile.state || undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      style={[styles.small, tile.dim && styles.dim]}
    >
      <View style={[styles.square, tile.on && { backgroundColor: tile.color }]}>
        {tile.icon ? <Ionicons name={tile.icon} size={22} color={tile.on ? '#FFFFFF' : tile.color} /> : <AppPicture packageName={tile.id.slice(4)} size={34} />}
      </View>
      <Text numberOfLines={2} style={styles.label}>{tile.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  large: { width: '48.5%', minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: 34, backgroundColor: '#FFFFFF' },
  circle: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EDEDF2' },
  circleOn: { backgroundColor: 'rgba(255,255,255,0.25)' },
  words: { flex: 1, minWidth: 0 },
  name: { fontSize: 13, fontWeight: '700' },
  state: { fontSize: 11, opacity: 0.75 },
  small: { width: '25%', alignItems: 'center', gap: space.xs, paddingVertical: space.xs },
  square: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF2FD' },
  label: { color: INK, fontSize: 11, textAlign: 'center' },
  dim: { opacity: 0.45 },
});
