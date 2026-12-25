import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { useAppIcon } from '../components/InstalledAppIcon';
import { Text } from '../design/systemFont';
import { CORNER } from '../settings/homeOptions';
import type { IconName } from './tiles';

export type TileLook = { id: string; name: string; icon: IconName | null; color: string; state: string; on: boolean; dim?: boolean };

type Props = { tile: TileLook; onPress: () => void; onLongPress?: () => void };

/** The glass of the Control Center, and what a switched-on control lights up to. */
export const GLASS = 'rgba(120,190,230,0.2)';
export const RIM = 'rgba(160,220,255,0.28)';
export const LIT = '#E6FBFF';

function AppPicture({ packageName, size }: { packageName: string; size: number }) {
  const icon = useAppIcon(packageName, CORNER.rounded);
  const box = { width: size, height: size };
  return icon ? <Image source={{ uri: icon }} style={box} /> : <View style={box} />;
}

function Picture({ tile, size, color }: { tile: TileLook; size: number; color: string }) {
  return tile.icon ? <Ionicons name={tile.icon} size={size} color={color} /> : <AppPicture packageName={tile.id.slice(4)} size={size + 6} />;
}

const spoken = (tile: TileLook, onPress: () => void, onLongPress?: () => void) => ({
  accessibilityRole: 'button' as const,
  accessibilityLabel: tile.name,
  accessibilityState: { selected: tile.on },
  accessibilityHint: tile.state || undefined,
  onPress,
  onLongPress,
});

/** A round button: only its icon. */
export function RoundTile({ tile, onPress, onLongPress }: Props) {
  return (
    <Pressable {...spoken(tile, onPress, onLongPress)} style={[styles.round, tile.on && styles.lit, tile.dim && styles.dim]}>
      <Picture tile={tile} size={28} color={tile.on ? tile.color : '#FFFFFF'} />
    </Pressable>
  );
}

/** A wide button: icon, name and how it stands. */
export function PillTile({ tile, onPress, onLongPress }: Props) {
  // "Open" and "Press" say nothing that the button does not.
  const state = tile.state === 'Open' || tile.state === 'Press' ? '' : tile.state;
  const ink = tile.on ? '#0D2440' : '#FFFFFF';
  return (
    <Pressable {...spoken(tile, onPress, onLongPress)} style={[styles.pill, tile.on && styles.lit, tile.dim && styles.dim]}>
      <Picture tile={tile} size={26} color={tile.on ? tile.color : '#FFFFFF'} />
      <View style={styles.words}>
        <Text numberOfLines={2} style={[styles.name, { color: ink }]}>{tile.name}</Text>
        {state ? <Text numberOfLines={1} style={[styles.state, tile.on && styles.stateOn]}>{state}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: GLASS, borderWidth: 1, borderColor: RIM },
  pill: { minHeight: 62, borderRadius: 31, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: GLASS, borderWidth: 1, borderColor: RIM },
  lit: { backgroundColor: LIT, borderColor: LIT },
  words: { flex: 1, minWidth: 0 },
  name: { fontSize: 13, fontWeight: '600' },
  state: { fontSize: 11, color: '#8FD0F5' },
  stateOn: { color: '#3C6E8F' },
  dim: { opacity: 0.45 },
});
