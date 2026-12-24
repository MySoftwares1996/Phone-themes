import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, type ComponentProps, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '../design/systemFont';
import { describeWeather, useBattery, useNextEvent, useNowPlaying, useWeather } from '../widgets/useWidgetData';
import { cardStyle } from './cardStyle';
import type { Look, Part } from './config';
import { LockNotifications } from './LockNotifications';

export const greeting = (hour: number) => (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');

type Fact = { icon: ComponentProps<typeof Ionicons>['name']; value: string; label: string };

/** Weather, battery and the next event, side by side. */
function Facts({ look, onPress }: { look: Look; onPress?: () => void }) {
  const has = (w: Look['widgets'][number]) => look.widgets.includes(w);
  const weather = useWeather(has('weather')).state;
  const battery = useBattery(has('battery'));
  const event = useNextEvent(has('event')).state;
  const facts: Fact[] = [];
  if (has('weather')) {
    const w = weather.kind === 'ready' ? weather.weather : null;
    const sky = w ? describeWeather(w.code, w.day) : null;
    facts.push({ icon: (sky?.icon ?? 'cloud') as Fact['icon'], value: w ? `${w.temp}°` : '–', label: sky?.label ?? 'Weather' });
  }
  if (has('battery')) {
    facts.push({
      icon: battery?.charging ? 'battery-charging' : 'battery-half',
      value: battery?.batteryLevel != null ? `${battery.batteryLevel}%` : '–',
      label: battery?.charging ? 'Charging' : 'Battery',
    });
  }
  if (has('event')) {
    const e = event.kind === 'ready' ? event.event : null;
    facts.push({
      icon: 'calendar',
      value: e ? (e.allDay ? 'Today' : new Date(e.begin).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) : '–',
      label: e?.title || 'No events',
    });
  }
  if (facts.length === 0) return null;
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={[styles.card, styles.facts, cardStyle(look)]}>
      {facts.map((f) => (
        <View key={f.icon} style={styles.fact}>
          <View style={styles.valueRow}>
            <Ionicons name={f.icon} size={18} color="#FFFFFF" />
            <Text numberOfLines={1} style={styles.value}>
              {f.value}
            </Text>
          </View>
          <Text numberOfLines={1} style={styles.label}>
            {f.label}
          </Text>
        </View>
      ))}
    </Pressable>
  );
}

/** What is playing, with its buttons; nothing at all when nothing is, except in the editor, so adding it shows. */
function Music({ glass, preview }: { glass: ViewStyle; preview: boolean }) {
  const { playing, control } = useNowPlaying(true);
  if (!playing?.title) {
    if (!preview) return null;
    return (
      <View style={[styles.card, styles.music, glass]}>
        <View style={[styles.art, styles.noArt]} />
        <View style={styles.song}>
          <Text style={styles.title}>Music</Text>
          <Text style={styles.label}>Appears here while a song plays</Text>
        </View>
      </View>
    );
  }
  const button = (icon: Fact['icon'], label: string, action: Parameters<typeof control>[0]) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => control(action)} style={styles.button}>
      <Ionicons name={icon} size={22} color="#FFFFFF" />
    </Pressable>
  );
  return (
    <View style={[styles.card, styles.music, glass]}>
      {playing.art ? <Image source={{ uri: playing.art }} style={styles.art} /> : <View style={[styles.art, styles.noArt]} />}
      <View style={styles.song}>
        <Text numberOfLines={1} style={styles.title}>
          {playing.title}
        </Text>
        <Text numberOfLines={1} style={styles.label}>
          {playing.artist}
        </Text>
      </View>
      {button('play-skip-back', 'Previous', 'previous')}
      {button(playing.playing ? 'pause' : 'play', playing.playing ? 'Pause' : 'Play', playing.playing ? 'pause' : 'play')}
      {button('play-skip-forward', 'Next', 'next')}
    </View>
  );
}

/** Everything under the clock, in the chosen order. A layout with its own info cards passes them as `facts`. */
export function Cards({ look, facts, onPick }: { look: Look; facts?: ReactNode; onPick?: () => void }) {
  const glass = cardStyle(look);
  const part: Record<Part, ReactNode> = {
    facts: <Fragment key="facts">{facts ?? <Facts look={look} onPress={onPick} />}</Fragment>,
    music: look.music && <Music key="music" glass={glass} preview={!!onPick} />,
    note: look.noteOn && (!!look.note.trim() || !!onPick) && (
      <View key="note" style={styles.note}>
        <Text style={styles.noteText}>{look.note.trim() || 'Your note appears here'}</Text>
      </View>
    ),
    notifications: <LockNotifications key="notifications" glass={glass} preview={!!onPick} grouped={look.grouped} />,
  };
  return <View style={styles.cards}>{look.order.map((p) => part[p])}</View>;
}

const styles = StyleSheet.create({
  cards: { alignSelf: 'stretch', gap: 8, marginTop: 8 },
  card: { paddingHorizontal: 14, paddingVertical: 11 },
  note: { backgroundColor: '#FFE27A', borderRadius: 6, paddingHorizontal: 16, paddingVertical: 12 },
  noteText: { color: '#3A2F00', fontSize: 15, lineHeight: 22 },
  facts: { flexDirection: 'row' },
  fact: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  value: { color: '#FFFFFF', fontSize: 18 },
  label: { color: 'rgba(255,255,255,0.75)', fontSize: 11 },
  music: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 6 },
  art: { width: 40, height: 40, borderRadius: 10 },
  noArt: { backgroundColor: 'rgba(255,255,255,0.2)' },
  song: { flex: 1 },
  title: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  button: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
});
