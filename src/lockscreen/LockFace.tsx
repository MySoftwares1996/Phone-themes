import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '../design/systemFont';
import { useMinute } from '../hooks/useMinute';
import { useBattery, useNextEvent, useWeather } from '../widgets/useWidgetData';
import { BACKGROUNDS, SCENES, type Layout, type Look } from './config';
import { cardStyle } from './cardStyle';
import { Clock, timeParts } from './Clock';
import { skyColours } from './sky';
import { useWake } from './useWake';
import { Cards, greeting } from './Glance';

const SIDE = { left: 'flex-start', centre: 'center', right: 'flex-end' } as const;
const ALIGN = { left: 'left', centre: 'center', right: 'right' } as const;

function Pills({ look }: { look: Look }) {
  const has = (w: Look['widgets'][number]) => look.widgets.includes(w);
  const weather = useWeather(has('weather')).state;
  const battery = useBattery(has('battery'));
  const event = useNextEvent(has('event')).state;
  const pills: string[] = [];
  if (has('weather')) pills.push(weather.kind === 'ready' ? `${weather.weather.temp}° ${weather.weather.place ?? ''}`.trim() : 'Weather');
  if (has('battery')) pills.push(battery?.batteryLevel != null ? `Battery ${battery.batteryLevel}%` : 'Battery');
  if (has('event')) pills.push(event.kind === 'ready' ? (event.event?.title ?? 'No events') : 'Next event');
  return (
    <View style={styles.pills}>
      {pills.map((p, i) => (
        <View key={i} style={[styles.pill, cardStyle(look)]}>
          <Text numberOfLines={1} style={styles.pillText}>
            {p}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * The lock screen's picture: background, clock, date and widgets. The editor shows the same thing and passes `onPick`,
 * so tapping a part selects it.
 */
export function LockFace({ layout, look, onPick }: { layout: Layout; look: Look; onPick?: (part: 'clock' | 'widgets') => void }) {
  const now = useMinute();
  const wake = useWake(!onPick);
  const { width } = useWindowDimensions();
  // Clear of the status bar above and of the buttons below, which sit higher on phones with a navigation bar.
  const insets = useSafeAreaInsets();
  // The list scrolls only when it does not fit, so that otherwise a swipe up anywhere opens the phone.
  const [room, setRoom] = useState(0);
  const [needed, setNeeded] = useState(0);
  const scale = 0.5 + look.size * (0.5 / 0.7); // half size to about a fifth bigger; 1 at 0.7
  const round = look.clock === 'dial' || look.clock === 'dots' || look.clock === 'ring';
  const size = Math.min((layout === 'corner' && !round ? 70 : 110) * scale, round ? width * 0.34 : Infinity);
  const date = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const glance = layout === 'glance';
  const hello = look.greetingOn ? look.greeting.trim() || greeting(now.getHours()) : '';
  const dateText = <Text style={[styles.date, { textAlign: ALIGN[look.place] }]}>{hello ? `${hello} · ${date}` : date}</Text>;
  const weather = useWeather(look.sky).state;
  const scene = look.sky
    ? skyColours(now.getHours(), weather.kind === 'ready' ? weather.weather.code : undefined)
    : look.scene == null
      ? BACKGROUNDS[layout]
      : SCENES[look.scene];

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={scene} style={StyleSheet.absoluteFill} />
      {look.photo && <Image source={{ uri: look.photo }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={look.blur * 20} />}
      {look.photo && <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${(look.dim * 0.8).toFixed(2)})` }]} />}
      <View style={[styles.content, glance && styles.glance, { paddingTop: insets.top + (glance ? 24 : 48) + (onPick ? (glance ? 36 : 16) : 0), paddingBottom: insets.bottom + 88 }]}>
        {(layout === 'big' || glance) && dateText}
        <Animated.View style={wake.clock}>
        <Pressable
          accessibilityRole={onPick ? 'button' : undefined}
          accessibilityLabel={onPick ? 'Edit clock' : timeParts(now, look.format).join(':')}
          disabled={!onPick}
          onPress={() => onPick?.('clock')}
          style={[styles.clock, onPick && styles.picked, { alignSelf: SIDE[look.place] }]}
        >
          <Clock finish={look.finish} kind={look.clock} colour={look.colour} now={now} format={look.format} size={size} place={look.place} />
        </Pressable>
        </Animated.View>
        {layout !== 'big' && !glance && dateText}
        <Animated.View style={[styles.list, wake.cards]}>
        <ScrollView
          style={styles.list}
          contentContainerStyle={[styles.listInside, layout === 'corner' && styles.bottom]}
          scrollEnabled={needed > room + 1}
          showsVerticalScrollIndicator={false}
          onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
          onContentSizeChange={(_, h) => setNeeded(h)}
        >
          <Cards look={look} facts={glance ? undefined : <Pills look={look} />} onPick={onPick && (() => onPick('widgets'))} />
        </ScrollView>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: 24 },
  glance: { paddingHorizontal: 16 },
  clock: { borderWidth: 2, borderColor: 'transparent', borderRadius: 18, paddingHorizontal: 8, maxWidth: '100%' },
  picked: { borderColor: '#FFFFFF', borderStyle: 'dashed' },
  date: { color: '#FFFFFF', fontSize: 17, textAlign: 'center', marginVertical: 8 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  pill: { paddingHorizontal: 14, paddingVertical: 9, maxWidth: 260 },
  pillText: { color: '#FFFFFF', fontSize: 13 },
  list: { flex: 1, alignSelf: 'stretch' },
  listInside: { flexGrow: 1 },
  bottom: { justifyContent: 'flex-end' },
});
