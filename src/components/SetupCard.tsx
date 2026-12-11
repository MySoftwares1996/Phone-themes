import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { SetupStatus } from '../hooks/useLauncherSetup';
import { useTheme } from '../theme/ThemeContext';

type Props = {
  status: SetupStatus;
  onSetDefault: () => void;
  onRetry: () => void;
};

export function SetupCard({ status, onSetDefault, onRetry }: Props) {
  const theme = useTheme();

  if (status === 'ready' || status === 'unsupported') return null;

  const content = {
    'not-default': {
      title: `Use the ${theme.name} theme on your whole phone`,
      body: 'Set this app as your default home screen. Your home screen, wallpaper and system colors will switch to this theme.',
      action: 'Set as default',
      onPress: onSetDefault,
    },
    applying: {
      title: 'Applying theme…',
      body: 'Updating your wallpaper and system colors.',
      action: null,
      onPress: undefined,
    },
    'apply-failed': {
      title: 'Could not apply the theme',
      body: 'The wallpaper could not be changed. Try again.',
      action: 'Try again',
      onPress: onRetry,
    },
  }[status];

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.dockBackground }]}>
      <Text style={[styles.title, { color: theme.colors.text }]}>{content.title}</Text>
      <Text style={[styles.body, { color: theme.colors.textMuted }]}>{content.body}</Text>
      {content.action ? (
        <Pressable
          accessibilityRole="button"
          onPress={content.onPress}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: theme.colors.accent },
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.buttonText}>{content.action}</Text>
        </Pressable>
      ) : (
        <ActivityIndicator color={theme.colors.accent} style={styles.spinner} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, marginTop: 16, padding: 16, borderRadius: 20 },
  title: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 14, marginTop: 6, lineHeight: 20 },
  button: { marginTop: 14, alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 18, borderRadius: 999 },
  buttonText: { color: '#0B1B2B', fontWeight: '700' },
  pressed: { opacity: 0.7 },
  spinner: { marginTop: 14, alignSelf: 'flex-start' },
});
