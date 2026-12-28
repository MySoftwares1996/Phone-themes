import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Image, PanResponder, StyleSheet, View, type ViewStyle } from 'react-native';

import { Slider } from '../components/Slider';
import { Text } from '../design/systemFont';
import { useNowPlaying } from '../widgets/useWidgetData';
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

/** How far apart the signs are. */
const STEP = 40;

/**
 * What the panel needs to know of the pages: `turn` goes one on (1) or back (-1) and says whether there was one to go
 * to; `onRail` while the finger is on the signs, which have a swipe of their own.
 */
export const faces: { onRail: boolean; turn: ((way: 1 | -1) => boolean) | null } = { onRail: false, turn: null };

/** The page `by` places along from `face`, stopping at the first and last. */
export const faceAt = (face: Face, by: number): Face => FACES[Math.max(0, Math.min(FACES.length - 1, FACES.findIndex((f) => f.id === face) + by))].id;

/** The small signs down the right edge: which page is on show. Tap one, or slide a finger along them. */
export function Rail({ face, onChange }: { face: Face; onChange: (face: Face) => void }) {
  // The gesture is made once; it is told the page and what to call each time they change.
  const [now] = useState(() => ({ face, onChange }));
  useEffect(() => {
    Object.assign(now, { face, onChange });
  });
  const [pan] = useState(() => {
    let from: Face = 'main';
    let at: Face = 'main';
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        from = at = now.face;
      },
      onPanResponderMove: (_, g) => {
        const to = faceAt(from, Math.round(g.dy / STEP));
        if (to !== at) now.onChange((at = to));
      },
    });
  });
  const lifted = () => {
    faces.onRail = false;
  };
  return (
    <View
      {...pan.panHandlers}
      hitSlop={12}
      onTouchStart={() => {
        faces.onRail = true;
      }}
      onTouchEnd={lifted}
      onTouchCancel={lifted}
      style={styles.rail}
    >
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

/** A connection: a large square (`big`) or a long pill, with its name and how it stands. */
export function LinkTile({ tile, onPress, onLongPress, look, big }: Link & { big?: boolean }) {
  return (
    <Soft
      accessibilityRole="button"
      accessibilityLabel={tile.name}
      accessibilityState={{ selected: tile.on, disabled: tile.dim }}
      accessibilityHint={tile.state || undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      style={[big ? styles.square : styles.pill, look, tile.dim && styles.faint]}
    >
      <Circle tile={tile} />
      <View style={big ? undefined : styles.words}>
        <Text numberOfLines={1} style={styles.name}>{tile.name}</Text>
        <Text numberOfLines={1} style={styles.state}>{tile.state}</Text>
      </View>
    </Soft>
  );
}

/** What is playing, large: the cover, the buttons, the loudness and where the sound goes. */
export function MusicPage({ look, level, onLevel, onLevelEnd, onOutput }: {
  look: ViewStyle;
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
    <View style={[styles.player, look]}>
      {playing?.art ? (
        <Image source={{ uri: playing.art }} style={styles.cover} />
      ) : (
        <View style={[styles.cover, styles.noCover]}>
          <Ionicons name="musical-notes" size={64} color="rgba(255,255,255,0.5)" />
        </View>
      )}
      <View>
        <Text numberOfLines={1} style={styles.title}>{playing ? playing.title : 'Not Playing'}</Text>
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
  );
}

const styles = StyleSheet.create({
  rail: { width: 22, alignSelf: 'stretch', alignItems: 'center', paddingTop: 210, gap: 18 },
  sign: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  faint: { opacity: 0.45 },
  circle: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  square: { width: '47%', aspectRatio: 1, borderRadius: 40, padding: 16, justifyContent: 'space-between' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 78, borderRadius: 39, paddingHorizontal: 14 },
  words: { flex: 1, minWidth: 0 },
  name: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  state: { color: 'rgba(255,255,255,0.72)', fontSize: 13 },
  player: { borderRadius: 40, padding: 20, gap: 18 },
  cover: { width: '100%', aspectRatio: 1, borderRadius: 16 },
  noCover: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  title: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  buttons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 44 },
  volume: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 8, borderRadius: 4 },
  chip: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 18, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.16)' },
});
