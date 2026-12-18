import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { cachedWeather, describeWeather, useNextEvent } from '../widgets/useWidgetData';

/** "4:46", like iOS: no leading zero, no AM/PM. */
export function shortTime(now: Date) {
  return now
    .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    .replace(/\s?[AaPp]\.?\s?[Mm]\.?$/, '')
    .trim();
}

/** Pixel's "At a glance", at the top of the home screen (and over the app list when the clock is set to show everywhere). */
export function Clock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    // The card shows hours and minutes: wake up once a minute, right on the minute.
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(new Date());
      id = setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
    };
    id = setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
    return () => clearTimeout(id);
  }, []);

  return <AtAGlance now={now} />;
}

/**
 * Pixel's "At a glance": the date and the weather on one line, the next calendar event under it, straight on the
 * wallpaper. Reads only what is already allowed (saved weather, calendar if permitted); it never asks for anything.
 */
function AtAGlance({ now }: { now: Date }) {
  const weather = cachedWeather();
  const sky = weather ? describeWeather(weather.code, weather.day ?? true) : null;
  const { state } = useNextEvent(true);
  const event = state.kind === 'ready' ? state.event : null;
  const day = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  let next: string | null = null;
  if (event) {
    const at = new Date(event.begin);
    const sameDay = at.toDateString() === now.toDateString();
    if (sameDay && event.allDay) next = event.title;
    else if (sameDay && at.getTime() > now.getTime() - 15 * 60000) next = `${event.title} · ${shortTime(at)}`;
  }
  return (
    <View style={styles.glance} accessibilityRole="header" accessibilityLabel={[day, weather && `${Math.round(weather.temp)}°`, next].filter(Boolean).join(', ')}>
      <View style={styles.glanceRow}>
        <Text style={[styles.glanceDate, styles.shadow]}>{day}</Text>
        {weather && sky && (
          <View style={styles.glanceWeather}>
            <Ionicons name={sky.icon as keyof typeof Ionicons.glyphMap} size={20} color="#FFFFFF" style={styles.shadow} />
            <Text style={[styles.glanceDate, styles.shadow]}>{Math.round(weather.temp)}°</Text>
          </View>
        )}
      </View>
      {next && (
        <Text numberOfLines={1} style={[styles.glanceNext, styles.shadow]}>
          {next}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  glance: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 18 },
  glanceRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  glanceWeather: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  glanceDate: { color: '#FFFFFF', fontSize: 24, fontWeight: '400', letterSpacing: 0.1 },
  glanceNext: { color: 'rgba(255,255,255,0.92)', fontSize: 15, marginTop: 4 },
  shadow: { textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 },
});
