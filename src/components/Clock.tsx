import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme/ThemeContext';

function format(now: Date) {
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const date = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  return { time, date };
}

export function Clock() {
  const theme = useTheme();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const { time, date } = format(now);

  return (
    <View style={styles.container}>
      <Text
        style={[
          styles.time,
          {
            color: theme.colors.text,
            fontSize: theme.font.clockSize,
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
  time: { letterSpacing: 1 },
  date: { fontSize: 16, marginTop: 4 },
});
