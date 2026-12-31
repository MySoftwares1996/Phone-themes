import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { Animated, Image, StyleSheet, View, type ViewStyle } from 'react-native';

import { Slider } from '../components/Slider';
import { Text } from '../design/systemFont';
import { useNowPlaying } from '../widgets/useWidgetData';
import type { Row } from './row';
import { Soft } from './Soft';
import { LIT, Picture, type TileLook } from './TileViews';
import type { IconName } from './tiles';

/** The Control Center's three pages, as on an iPhone: the controls, the music, and the connections. */
export type Face = 'main' | 'music' | 'links';
const FACES: { id: Face; icon: IconName; name: string }[] = [
  { id: 'main', icon: 'heart', name: 'Controls page' },
  { id: 'music', icon: 'musical-note', name: 'Music page' },
  { id: 'links', icon: 'radio', name: 'Connections page' },
];
/** The colour of a connection's circle while it is on. */
const BLUE = '#2F95FF';

/** Which page of the row a face is, after `count` pages of controls. */
export const pageOf = (face: Face, count: number) => (face === 'main' ? 1 : face === 'music' ? count + 1 : count + 2);
export const faceAt = (page: number, count: number): Face => (page <= count ? 'main' : page === count + 1 ? 'music' : 'links');

/** The three pages at the top, between the + and the power button. The light behind the one on show goes along with the finger. */
export function Tabs({ row, count, face, onChange, look }: { row: Row; count: number; face: Face; onChange: (face: Face) => void; look: ViewStyle }) {
  const translateX = useMemo(() => row.at.interpolate({ inputRange: [count, count + 2], outputRange: [0, 2 * TAB], extrapolate: 'clamp' }), [row, count]);
  return (
    <View accessibilityRole="tablist" style={[styles.tabs, look]}>
      <Animated.View style={[styles.light, { transform: [{ translateX }] }]} />
      {FACES.map((f) => (
        <Soft key={f.id} accessibilityRole="tab" accessibilityLabel={f.name} accessibilityState={{ selected: face === f.id }} hitSlop={{ top: 10, bottom: 10 }} onPress={() => onChange(f.id)} style={[styles.tab, face !== f.id && styles.faint]}>
          <Ionicons name={f.icon} size={19} color="#FFFFFF" />
        </Soft>
      ))}
    </View>
  );
}
/** How wide one of the three is. */
const TAB = 56;

/** On a screen that lies on its side, where the top has no room: small signs down the right edge. */
export function Rail({ face, onChange }: { face: Face; onChange: (face: Face) => void }) {
  return (
    <View hitSlop={12} style={styles.rail}>
      {FACES.map((f) => (
        <Soft key={f.id} accessibilityRole="tab" accessibilityLabel={f.name} accessibilityState={{ selected: face === f.id }} hitSlop={10} onPress={() => onChange(f.id)} style={[styles.sign, face !== f.id && styles.faint]}>
          <Ionicons name={f.icon} size={16} color="#FFFFFF" />
        </Soft>
      ))}
    </View>
  );
}

type Link = { tile: TileLook; onPress: () => void; onLongPress: () => void; look: ViewStyle };

function Circle({ tile, size = 52 }: { tile: TileLook; size?: number }) {
  return (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }, tile.on && { backgroundColor: BLUE }]}>
      <Picture tile={tile} size={Math.round(size * 0.46)} color="#FFFFFF" />
    </View>
  );
}

/**
 * A connection: a large square (`big`) or a long pill, with its name and how it stands. `low`: on a screen that lies on its side
 * four squares stand in a row, and two pills.
 */
export function LinkTile({ tile, onPress, onLongPress, look, big, low }: Link & { big?: boolean; low?: boolean }) {
  return (
    <Soft
      accessibilityRole="button"
      accessibilityLabel={tile.name}
      accessibilityState={{ selected: tile.on, disabled: tile.dim }}
      accessibilityHint={tile.state || undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      style={[big ? [styles.square, low ? styles.lowSquare : styles.even] : [styles.pill, low && styles.lowPill], look, tile.dim && styles.faint]}
    >
      <Circle tile={tile} size={big || low ? 52 : 44} />
      <View style={big ? undefined : styles.words}>
        <Text numberOfLines={1} style={styles.name}>{tile.name}</Text>
        <Text numberOfLines={1} style={styles.state}>{tile.state}</Text>
      </View>
    </Soft>
  );
}

/**
 * What is playing, large: the cover, the buttons, the loudness and where the sound goes. `low`: on a screen that lies on its
 * side the cover stands beside the rest, so that all of it is seen at once.
 */
export function MusicPage({ look, low, level, onLevel, onLevelEnd, onOutput }: {
  look: ViewStyle;
  low?: boolean;
  /** The media volume, 0 to 1; missing where the phone does not say. */
  level: number | null;
  onLevel: (v: number) => void;
  onLevelEnd: () => void;
  onOutput: () => void;
}) {
  const { playing, access, control, requestAccess } = useNowPlaying(true);
  const buttons = [
    ['previous', 'play-back', 'Previous', 30] as const,
    playing?.playing ? (['pause', 'pause', 'Pause', 44] as const) : (['play', 'play', 'Play', 44] as const),
    ['next', 'play-forward', 'Next', 30] as const,
  ];
  return (
    <View style={[styles.player, low && styles.aside, look]}>
      {playing?.art ? (
        <Image source={{ uri: playing.art }} style={[styles.cover, low && styles.half]} />
      ) : (
        <View style={[styles.cover, styles.noCover, low && styles.half]}>
          <Ionicons name="musical-notes" size={64} color="rgba(255,255,255,0.5)" />
        </View>
      )}
      <View style={[styles.rest, low && styles.beside]}>
        <View>
          <Text numberOfLines={1} style={styles.title}>{playing ? playing.title : 'Not playing'}</Text>
          {playing?.artist ? <Text numberOfLines={1} style={styles.state}>{playing.artist}</Text> : null}
        </View>
        {access === false && (
          <Soft accessibilityRole="button" onPress={requestAccess} style={styles.chip}>
            <Text style={styles.name}>Allow to see music</Text>
          </Soft>
        )}
        <View style={styles.buttons}>
          {buttons.map(([action, icon, label, size]) => (
            <Soft key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !playing }} disabled={!playing} hitSlop={10} onPress={() => control(action)} style={!playing && styles.faint}>
              <Ionicons name={icon} size={size} color="#FFFFFF" />
            </Soft>
          ))}
        </View>
        {level !== null && (
          <View style={styles.volume}>
            <Ionicons name="volume-low" size={18} color="#FFFFFF" />
            <Slider accessibilityLabel="Music volume" value={level} onChange={onLevel} onEnd={onLevelEnd} icon={() => null} trackColor="rgba(255,255,255,0.22)" fillColor={LIT} style={styles.track} />
            <Ionicons name="volume-high" size={18} color="#FFFFFF" />
          </View>
        )}
        <Soft accessibilityRole="button" accessibilityLabel="Sound output" onPress={onOutput} style={styles.chip}>
          <Ionicons name="headset" size={16} color="#FFFFFF" />
          <Text style={styles.name}>Output</Text>
        </Soft>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { height: 46, borderRadius: 23, padding: 3, flexDirection: 'row' },
  tab: { width: TAB, height: 40, alignItems: 'center', justifyContent: 'center' },
  light: { position: 'absolute', left: 3, top: 3, width: TAB, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.24)' },
  rail: { width: 24, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 8 },
  sign: { width: 24, height: 40, alignItems: 'center', justifyContent: 'center' },
  faint: { opacity: 0.45 },
  circle: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  // Two to a row, as wide as the boxes on the first page.
  square: { flexGrow: 1, borderRadius: 40, padding: 16, justifyContent: 'space-between' },
  even: { flexBasis: '40%', aspectRatio: 1.24 },
  lowSquare: { flexBasis: '20%', height: 122, borderRadius: 34 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 62, borderRadius: 31, paddingHorizontal: 9 },
  lowPill: { flexGrow: 1, flexBasis: '40%', minHeight: 78, borderRadius: 39, paddingHorizontal: 14 },
  words: { flex: 1, minWidth: 0 },
  name: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  state: { color: 'rgba(255,255,255,0.72)', fontSize: 13 },
  player: { borderRadius: 40, padding: 20, gap: 18 },
  rest: { gap: 18 },
  aside: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  beside: { flex: 1, minWidth: 0 },
  half: { width: 210 },
  cover: { width: '100%', aspectRatio: 1, borderRadius: 16 },
  noCover: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  title: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  buttons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 44 },
  volume: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 8, borderRadius: 4 },
  chip: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 46, paddingHorizontal: 20, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.16)' },
});
