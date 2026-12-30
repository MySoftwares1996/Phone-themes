import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '../design/systemFont';
import { useNowPlaying } from '../widgets/useWidgetData';
import { Soft } from './Soft';

/** What is playing, with its buttons. With nothing to control they are dimmed and cannot be pressed. */
export function MusicCard({ look, height, shown, onOpen }: { look: ViewStyle; height: number; shown: boolean; onOpen: () => void }) {
  const { playing, access, control, requestAccess } = useNowPlaying(shown, true);
  const buttons = [
    ['previous', 'play-back', 'Previous'] as const,
    playing?.playing ? (['pause', 'pause', 'Pause'] as const) : (['play', 'play', 'Play'] as const),
    ['next', 'play-forward', 'Next'] as const,
  ];
  // In a low box the cover gives way, not the buttons.
  const cover = height < 150 && styles.small;
  return (
    // Touch and hold, or the cover, opens the large player.
    <Pressable accessible={false} onPress={onOpen} onLongPress={onOpen} style={[styles.card, { height }, look]}>
      {playing?.art ? (
        <Image source={{ uri: playing.art }} style={[styles.art, cover]} />
      ) : (
        <View style={[styles.art, styles.noArt, cover]}>
          <Ionicons name="musical-notes" size={22} color="#FFFFFF" />
        </View>
      )}
      {access === false ? (
        <Soft accessibilityRole="button" onPress={requestAccess}>
          <Text style={styles.title}>Allow to see music</Text>
        </Soft>
      ) : (
        <Text numberOfLines={1} style={[styles.title, !playing && styles.quiet]}>{playing ? playing.title : 'Not playing'}</Text>
      )}
      {playing?.artist ? <Text numberOfLines={1} style={styles.artist}>{playing.artist}</Text> : null}
      <View style={styles.buttons}>
        {buttons.map(([action, icon, label]) => (
          <Soft key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !playing }} disabled={!playing} hitSlop={8} onPress={() => control(action)} style={!playing && styles.off}>
            <Ionicons name={icon} size={action === 'previous' || action === 'next' ? 25 : 32} color="#FFFFFF" />
          </Soft>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // No side padding: it would be added to the shared-out width, and make the box beside it narrower.
  card: { flex: 1, minWidth: 0, borderRadius: 42, alignItems: 'center', justifyContent: 'center', gap: 6 },
  art: { width: 48, height: 48, borderRadius: 16 },
  small: { width: 34, height: 34, borderRadius: 11 },
  noArt: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  title: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', maxWidth: 130 },
  quiet: { fontWeight: '400', opacity: 0.75 },
  artist: { color: '#FFFFFF', opacity: 0.7, fontSize: 13, maxWidth: 130 },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  off: { opacity: 0.4 },
});
