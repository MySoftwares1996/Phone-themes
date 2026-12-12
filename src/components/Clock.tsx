import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme/ThemeContext';
import { Glass } from './Glass';

/** "4:46", like iOS: no leading zero, no AM/PM. */
export function shortTime(now: Date) {
  return now
    .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    .replace(/\s?[AaPp]\.?\s?[Mm]\.?$/, '')
    .trim();
}

function format(now: Date) {
  const time = shortTime(now);
  const date = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  return { time, date };
}

export function Clock({ compact = false }: { compact?: boolean }) {
  const theme = useTheme();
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

  const { time, date } = format(now);

  // Standard layout: an iOS 26-style glass clock card above the app pages.
  if (compact) {
    return (
      <Glass radius={30} style={styles.card}>
        <Text style={[styles.cardDate, { color: theme.colors.text }]}>{date}</Text>
        <Text style={[styles.cardTime, { color: theme.colors.text }]}>{time}</Text>
      </Glass>
    );
  }

  return (
    <View style={[styles.container, compact && styles.compact]}>
      <Text
        style={[
          styles.time,
          {
            color: theme.colors.text,
            fontSize: compact ? theme.font.clockSize * 0.6 : theme.font.clockSize,
            fontWeight: theme.font.clockWeight,
          },
        ]}
      >
        {time}
      </Text>
      <Text style={[styles.date, { color: theme.colors.textMuted }]}>{date}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', marginTop: 48 },
  compact: { marginTop: 8, marginBottom: 16 },
  time: { letterSpacing: 1 },
  date: { fontSize: 16, marginTop: 4 },
  card: { marginHorizontal: 20, marginTop: 8, marginBottom: 12, paddingHorizontal: 24, paddingTop: 14, paddingBottom: 16 },
  cardDate: { fontSize: 15, fontWeight: '500', opacity: 0.9 },
  cardTime: { fontSize: 64, fontWeight: '300', letterSpacing: -2, lineHeight: 70 },
});
