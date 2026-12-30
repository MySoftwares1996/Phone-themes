import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, PixelRatio, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useAppIcon } from '../components/InstalledAppIcon';
import { Text } from '../design/systemFont';
import { CORNER } from '../settings/homeOptions';
import { Soft } from './Soft';
import { PAY_SCANNERS, under, type IconName } from './tiles';

export type TileLook = {
  id: string; name: string; icon: IconName | null; color: string; state: string; on: boolean; dim?: boolean;
  /** What it is joined to, which stands under a round button in place of its own name (the owner, 30 Dec). */
  joined?: string;
};

type Props = { tile: TileLook; onPress: () => void; onLongPress?: () => void };

/** The glass of the Control Center, and what a switched-on control lights up to. */
export const GLASS = 'rgba(96,165,200,0.22)';
export const RIM = 'rgba(160,222,245,0.45)';
/** The edge of the glass: one colour all the way round. Sides in different colours break up on a rounded shape. */
export const SHINE = { borderWidth: 1, borderColor: 'transparent' };
export const LIT = '#E6FBFF';

function AppPicture({ packageName, size }: { packageName: string; size: number }) {
  const icon = useAppIcon(packageName, CORNER.rounded);
  const box = { width: size, height: size };
  return icon ? <Image source={{ uri: icon }} style={box} /> : <View style={box} />;
}

/** The owner's picks for these two, in place of Ionicons: scissors and a leaf from Phosphor Icons (MIT). */
const DRAWN: Record<string, string> = {
  screenshot: 'M236.52,187.09l-143-97.87a36,36,0,1,0-14.38,17.27l21.39,21.69L79.15,149.54l0,0a35.91,35.91,0,1,0,14.38,17.27l26.91-18.41L170,198.64a32.26,32.26,0,0,0,22.7,9.37,31.52,31.52,0,0,0,4.11-.27l.28,0,36.27-6.11a8,8,0,0,0,3.19-14.5Zm-162.38-97A20,20,0,1,1,80,76,20,20,0,0,1,74.14,90.13Zm0,104A20,20,0,1,1,80,180,20,20,0,0,1,74.14,194.15Zm61-101.5L169.94,57.4a32.19,32.19,0,0,1,26.84-9.14l.28,0,36,6.07a8.21,8.21,0,0,1,6.09,4.42,8,8,0,0,1-2.67,10.12l-69.93,47.85a4,4,0,0,1-4.51,0l-26.31-18A4,4,0,0,1,135.18,92.65Z',
  batterySaver: 'M223.45,40.07a8,8,0,0,0-7.52-7.52C139.8,28.08,78.82,51,52.82,94a87.09,87.09,0,0,0-12.76,49A101.72,101.72,0,0,0,46.7,175.2a4,4,0,0,0,6.61,1.43l85-86.3a8,8,0,0,1,11.32,11.32L56.74,195.94,42.55,210.13a8.2,8.2,0,0,0-.6,11.1,8,8,0,0,0,11.71.43l16.79-16.79c14.14,6.84,28.41,10.57,42.56,11.07q1.67.06,3.33.06A86.93,86.93,0,0,0,162,203.18C205,177.18,227.93,116.21,223.45,40.07Z',
};

export function Picture({ tile, size, color }: { tile: TileLook; size: number; color: string }) {
  // A payment scanner wears its app's own icon, so the three can be told apart; the QR sign where it isn't installed.
  const pay = PAY_SCANNERS[tile.id];
  const icon = useAppIcon(pay?.app ?? '', CORNER.rounded);
  if (pay && icon) return <Image source={{ uri: icon }} style={{ width: size + 6, height: size + 6 }} />;
  const path = DRAWN[tile.id];
  if (path) {
    return (
      <Svg width={size + 2} height={size + 2} viewBox="0 0 256 256">
        <Path d={path} fill={color} />
      </Svg>
    );
  }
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

/** The colour a round button takes when it is on, where that is not the control's own. Red is for a recording alone. */
const ON_FILL: Record<string, string> = {
  airplane: '#FF9F0A', wifi: '#0A84FF', mobileData: '#30D158', bluetooth: '#0A84FF', hotspot: '#30D158', location: '#0A84FF', record: '#FF3B30',
  rotation: '#30D158', torch: '#FF9F0A', autoBrightness: '#FF9F0A', nightLight: '#FF9F0A', ringer: '#FF9F0A',
};

/** The phone's large letters make a name only a little larger: it has one line, as wide as its column. */
const NAME_GROWS = 1.2;
/** Beside its sign in a wide button "disturb" has just room enough for this. */
const WIDE_GROWS = 1.1;
/** What a name needs under its button: a little space, and its line. */
export const nameRoom = () => Math.ceil(5 + 17 * Math.min(NAME_GROWS, Math.max(1, PixelRatio.getFontScale())));

/** The name under a button or a bar. `room`: how wide it may be, which is more than the button itself. */
export function NameUnder({ children, room }: { children: string; room: number }) {
  return (
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.86} maxFontSizeMultiplier={NAME_GROWS} style={[styles.under, { width: room }]}>
      {children}
    </Text>
  );
}

/**
 * A round glass button with its name under it. Switched on it takes its colour, each of them as Wi-Fi does (the owner, 30 Dec).
 * `room`: how wide the name may be.
 */
export function RoundTile({ tile, onPress, onLongPress, look, size, room }: Props & { look: ViewStyle; size: number; room: number }) {
  const fill = ON_FILL[tile.id] ?? tile.color;
  return (
    <Soft {...spoken(tile, onPress, onLongPress)} style={[styles.named, { width: room }, tile.dim && styles.dim]}>
      <View
        style={[
          styles.round,
          { width: size, height: size, borderRadius: size / 2 },
          look,
          tile.on && { backgroundColor: fill, borderColor: fill },
        ]}
      >
        <Picture tile={tile} size={Math.round(size * 0.4)} color="#FFFFFF" />
      </View>
      <NameUnder room={room}>{tile.joined ?? under(tile.id, tile.name)}</NameUnder>
    </Soft>
  );
}

/** A wide button: icon, name and how it stands. */
export function PillTile({ tile, onPress, onLongPress, look, badge }: Props & { look?: StyleProp<ViewStyle>; /** The sign in a circle, which takes this colour while the control is on. */ badge?: string }) {
  // "Open" and "Press" say nothing that the button does not.
  const state = tile.state === 'Open' || tile.state === 'Press' ? '' : tile.state;
  const ink = tile.on ? '#0D2440' : '#FFFFFF';
  return (
    <Soft {...spoken(tile, onPress, onLongPress)} style={[styles.pill, look, tile.on && styles.lit, tile.dim && styles.dim]}>
      {badge ? (
        <View style={[styles.badge, tile.on && { backgroundColor: badge }]}>
          <Picture tile={tile} size={24} color="#FFFFFF" />
        </View>
      ) : (
        <Picture tile={tile} size={26} color={tile.on ? tile.color : '#FFFFFF'} />
      )}
      <View style={styles.words}>
        <Text numberOfLines={2} maxFontSizeMultiplier={WIDE_GROWS} style={[styles.name, { color: ink }]}>{tile.name}</Text>
        {state ? <Text numberOfLines={1} maxFontSizeMultiplier={WIDE_GROWS} style={[styles.state, tile.on && styles.stateOn]}>{state}</Text> : null}
      </View>
    </Soft>
  );
}

const styles = StyleSheet.create({
  named: { alignItems: 'center' },
  round: { alignItems: 'center', justifyContent: 'center' },
  under: { marginTop: 5, fontSize: 13, lineHeight: 17, fontWeight: '500', color: '#FFFFFF', textAlign: 'center' },
  pill: { minHeight: 56, borderRadius: 31, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 4, backgroundColor: GLASS, ...SHINE },
  lit: { backgroundColor: LIT, borderColor: LIT },
  badge: { width: 48, height: 48, borderRadius: 24, marginLeft: -6, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  words: { flex: 1, minWidth: 0 },
  name: { fontSize: 13, fontWeight: '600' },
  state: { fontSize: 13, color: '#7FCBEA' },
  stateOn: { color: '#3C6E8F' },
  dim: { opacity: 0.45 },
});
