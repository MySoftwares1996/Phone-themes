import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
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
      {status === 'not-default' && (
        <Pressable accessibilityRole="button" onPress={() => LauncherKit?.openHomeSettings()} style={styles.later}>
          <Text style={[styles.laterText, { color: theme.colors.accent }]}>Choose home app…</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  later: { paddingHorizontal: 12, paddingVertical: 10, marginTop: 12 },
  laterText: { fontSize: 14, fontWeight: '600' },
  card: { marginHorizontal: 20, marginTop: 16, padding: 16, borderRadius: 20 },
  title: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 14, marginTop: 6, lineHeight: 20 },
  button: { marginTop: 14, alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 18, borderRadius: 999 },
  buttonText: { color: '#0B1B2B', fontWeight: '700' },
  pressed: { opacity: 0.7 },
  spinner: { marginTop: 14, alignSelf: 'flex-start' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  stepText: { flex: 1, fontSize: 13, lineHeight: 18 },
  smallButton: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999 },
  smallButtonPlain: { backgroundColor: 'rgba(255,255,255,0.14)' },
});

/** Asks for "Display over other apps" so the control centre opens from any app. */
export function OverlayPermissionCard({ onAllow, onDismiss }: { onAllow: () => void; onDismiss: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.colors.dockBackground }]}>
      <Text style={[styles.title, { color: theme.colors.text }]}>Control centre in every app</Text>
      <Text style={[styles.body, { color: theme.colors.textMuted }]}>
        Allow &quot;Display over other apps&quot; to open the control centre with a swipe down from the top-right corner,
        whatever app you are in.
      </Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          onPress={onAllow}
          style={({ pressed }) => [styles.button, { backgroundColor: theme.colors.accent }, pressed && styles.pressed]}
        >
          <Text style={styles.buttonText}>Allow</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onDismiss} style={({ pressed }) => [styles.later, pressed && styles.pressed]}>
          <Text style={[styles.laterText, { color: theme.colors.textMuted }]}>Not now</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Android 13+ blocks accessibility switches for side-loaded apps until "Allow restricted settings". */
export const RESTRICTED_SETTINGS = Platform.OS === 'android' && Number(Platform.Version) >= 33;

/**
 * Replaces Android's own notification shade and quick settings: the swipe from
 * the very top of the screen then opens the glass centres instead. Only an
 * accessibility service can cover the status bar, so the user switches it on.
 */
export function TopEdgeCard({
  enabledButStopped,
  onAllowRestricted,
  onOpenAccessibility,
  onDismiss,
}: {
  enabledButStopped: boolean;
  onAllowRestricted: () => void;
  onOpenAccessibility: () => void;
  onDismiss: () => void;
}) {
  const theme = useTheme();
  const step = (n: number, text: string, action: string, onPress: () => void, primary: boolean) => (
    <View style={styles.step}>
      <Text style={[styles.stepText, { color: theme.colors.textMuted }]}>
        <Text style={{ color: theme.colors.text, fontWeight: '700' }}>{n}. </Text>
        {text}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          styles.smallButton,
          primary ? { backgroundColor: theme.colors.accent } : styles.smallButtonPlain,
          pressed && styles.pressed,
        ]}
      >
        <Text style={primary ? styles.buttonText : [styles.buttonText, { color: theme.colors.text }]}>{action}</Text>
      </Pressable>
    </View>
  );
  return (
    <View style={[styles.card, { backgroundColor: theme.colors.dockBackground }]}>
      <Text style={[styles.title, { color: theme.colors.text }]}>Replace Android’s panels</Text>
      <Text style={[styles.body, { color: theme.colors.textMuted }]}>
        {enabledButStopped
          ? 'Phone Themes top swipe is switched on but Android stopped it. Turn it off and on again.'
          : 'Swipe down from the top of the screen, in any app, for this glass notification centre (left) and control centre (right) instead of Android’s.'}
      </Text>
      {RESTRICTED_SETTINGS &&
        !enabledButStopped &&
        step(
          1,
          'App info → ⋮ (top right) → Allow restricted settings. Skip if there is no such option.',
          'App info',
          onAllowRestricted,
          false
        )}
      {step(
        RESTRICTED_SETTINGS && !enabledButStopped ? 2 : 1,
        'Accessibility → Downloaded apps (or Installed apps) → Phone Themes top swipe → On.',
        'Accessibility',
        onOpenAccessibility,
        true
      )}
      <Pressable accessibilityRole="button" onPress={onDismiss} style={({ pressed }) => [styles.later, pressed && styles.pressed]}>
        <Text style={[styles.laterText, { color: theme.colors.textMuted }]}>Not now</Text>
      </Pressable>
    </View>
  );
}
