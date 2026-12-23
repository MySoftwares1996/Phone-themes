import { LinearGradient } from 'expo-linear-gradient';
import { Image, Pressable, StyleSheet, View, useWindowDimensions, type TextStyle } from 'react-native';

import { Text } from '../design/systemFont';
import { shortTime, useMinute } from '../hooks/useMinute';
import { useBattery, useNextEvent, useWeather } from '../widgets/useWidgetData';
import { BACKGROUNDS, SCENES, type Layout, type Look } from './config';
import { GlanceCards, greeting } from './Glance';
import { LockNotifications } from './LockNotifications';

const FACES: Record<Look['font'], TextStyle> = {
  thin: { fontFamily: 'sans-serif-thin' },
  bold: { fontFamily: 'sans-serif', fontWeight: '800' },
  serif: { fontFamily: 'serif' },
  mono: { fontFamily: 'monospace' },
};

/** The time as hour and minute, in the phone's own clock or the chosen one; no AM or PM. */
export function timeParts(now: Date, format: Look['format']): [string, string] {
  if (format === 'auto') return shortTime(now).split(':') as [string, string];
  const hour = format === '24' ? String(now.getHours()).padStart(2, '0') : String(now.getHours() % 12 || 12);
  return [hour, String(now.getMinutes()).padStart(2, '0')];
}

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
        <View key={i} style={styles.pill}>
          <Text numberOfLines={1} style={styles.pillText}>
            {p}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Hand({ angle, length, width, colour, size }: { angle: number; length: number; width: number; colour: string; size: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${angle}deg` }] }]}>
      <View style={{ position: 'absolute', left: size / 2 - width / 2 - 3, top: size / 2 - length - 3, width, height: length, borderRadius: width, backgroundColor: colour }} />
    </View>
  );
}

/**
 * The lock screen's picture: background, clock, date and widgets. The editor shows the same thing and passes `onPick`,
 * so tapping a part selects it.
 */
export function LockFace({ layout, look, onPick }: { layout: Layout; look: Look; onPick?: (part: 'clock' | 'widgets') => void }) {
  const now = useMinute();
  const { width } = useWindowDimensions();
  const scale = 0.65 + look.size * 0.5; // 0.65 to 1.15
  const face = [FACES[look.font], { color: look.colour }];
  const [hour, minute] = timeParts(now, look.format);
  const date = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const glance = layout === 'glance';
  const align = { textAlign: ALIGN[look.place] };
  const hello = look.greetingOn ? look.greeting.trim() || greeting(now.getHours()) : '';
  const dateText = <Text style={[styles.date, align]}>{glance && hello ? `${hello} · ${date}` : date}</Text>;
  const scene = look.scene == null ? BACKGROUNDS[layout] : SCENES[look.scene];
  const dial = Math.min(width * 0.75, 260 * scale);

  const clock =
    layout === 'stacked' ? (
      <View>
        <Text style={[face, styles.centre, { color: '#FFFFFF', fontSize: 140 * scale, lineHeight: 146 * scale }]}>{hour}</Text>
        <Text style={[face, styles.centre, { fontSize: 140 * scale, lineHeight: 146 * scale }]}>{minute}</Text>
      </View>
    ) : layout === 'analog' ? (
      <View style={[styles.dial, { width: dial, height: dial, borderRadius: dial / 2 }]}>
        <Hand angle={((now.getHours() % 12) + now.getMinutes() / 60) * 30} length={dial * 0.26} width={7} colour="#FFFFFF" size={dial} />
        <Hand angle={now.getMinutes() * 6} length={dial * 0.38} width={5} colour={look.colour} size={dial} />
      </View>
    ) : (
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[face, styles.centre, align, { fontSize: (layout === 'corner' ? 70 : 110) * scale }]}
      >
        {hour}:{minute}
      </Text>
    );

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={scene} style={StyleSheet.absoluteFill} />
      {look.photo && <Image source={{ uri: look.photo }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={look.blur * 20} />}
      {look.photo && <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${(look.dim * 0.8).toFixed(2)})` }]} />}
      <View style={[styles.content, layout === 'analog' && styles.middle, glance && styles.glance]}>
        {(layout === 'big' || glance) && dateText}
        <Pressable
          accessibilityRole={onPick ? 'button' : undefined}
          accessibilityLabel={onPick ? 'Edit clock' : `${hour}:${minute}`}
          disabled={!onPick}
          onPress={() => onPick?.('clock')}
          style={[styles.clock, onPick && styles.picked, layout !== 'analog' && layout !== 'stacked' && { alignSelf: SIDE[look.place] }]}
        >
          {clock}
        </Pressable>
        {layout !== 'big' && !glance && dateText}
        {glance ? (
          <GlanceCards look={look} onPick={onPick && (() => onPick('widgets'))} />
        ) : (
          <Pressable disabled={!onPick} onPress={() => onPick?.('widgets')} style={[styles.widgets, layout === 'corner' && styles.bottom]}>
            <Pills look={look} />
            {look.widgets.includes('notifications') && (
              // Fewer under the tall clocks, so they stay above Torch and Camera.
              <View style={styles.notifications}>
                <LockNotifications
                show={look.alerts}
                max={Math.min(look.alertMax, layout === 'stacked' || layout === 'analog' ? 2 : 3)}
                grouped={look.grouped}
                preview={!!onPick}
              />
              </View>
            )}
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: 24, paddingTop: 80, paddingBottom: 130 },
  middle: { alignItems: 'center' },
  glance: { paddingHorizontal: 16, paddingTop: 48, paddingBottom: 100 },
  clock: { alignSelf: 'center', borderWidth: 2, borderColor: 'transparent', borderRadius: 18, paddingHorizontal: 8, maxWidth: '100%' },
  picked: { borderColor: '#FFFFFF', borderStyle: 'dashed' },
  centre: { textAlign: 'center', includeFontPadding: false },
  date: { color: '#FFFFFF', fontSize: 17, textAlign: 'center', marginVertical: 8 },
  dial: { borderWidth: 3, borderColor: 'rgba(255,255,255,0.65)', marginVertical: 8 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8 },
  pill: { backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9, maxWidth: 260 },
  pillText: { color: '#FFFFFF', fontSize: 13 },
  widgets: { alignSelf: 'stretch' },
  notifications: { marginTop: 10 },
  bottom: { marginTop: 'auto' },
});
