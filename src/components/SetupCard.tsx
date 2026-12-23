import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import type { SetupStatus } from '../hooks/useLauncherSetup';
import { isStillPhoneApp, openDefaultAppsSettings } from '../phoneApp';
import { useTheme } from '../theme/ThemeContext';

/** One short question with two buttons: Allow, or Not allowed. */
function PermissionCard({
  title,
  body,
  allowLabel = 'Allow',
  denyLabel = 'Not allowed',
  onAllow,
  onDeny,
}: {
  title: string;
  body: string;
  allowLabel?: string;
  denyLabel?: string;
  onAllow: () => void;
  onDeny: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.colors.dockBackground }]}>
      <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
      <Text style={[styles.body, { color: theme.colors.textMuted }]}>{body}</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          onPress={onDeny}
          style={({ pressed }) => [styles.button, styles.deny, pressed && styles.pressed]}
        >
          <Text style={[styles.buttonText, { color: theme.colors.text }]}>{denyLabel}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onAllow}
          style={({ pressed }) => [styles.button, { backgroundColor: theme.colors.accent }, pressed && styles.pressed]}
        >
          <Text style={[styles.buttonText, styles.allowText]}>{allowLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

type Props = {
  status: SetupStatus;
  onSetDefault: () => void;
  onRetry: () => void;
  onDeny: () => void;
};

/** Make this the phone's home app (the theme then reaches the whole phone). */
export function SetupCard({ status, onSetDefault, onRetry, onDeny }: Props) {
  const theme = useTheme();
  if (status === 'ready' || status === 'unsupported') return null;

  if (status === 'applying') {
    return (
      <View style={[styles.card, styles.applying, { backgroundColor: theme.colors.dockBackground }]}>
        <ActivityIndicator color={theme.colors.accent} />
        <Text style={[styles.body, styles.applyingText, { color: theme.colors.textMuted }]}>
          Applying your wallpaper and colors…
        </Text>
      </View>
    );
  }
  if (status === 'apply-failed') {
    return (
      <PermissionCard
        title="Could not apply the wallpaper"
        body="Try again?"
        allowLabel="Try again"
        onAllow={onRetry}
        onDeny={onDeny}
      />
    );
  }
  return (
    <PermissionCard
      title="Use this as your home app?"
      body="Your wallpaper and system colors will match the theme."
      onAllow={onSetDefault}
      onDeny={onDeny}
    />
  );
}

/** Only when this app is still the default phone app from the version with a dialer: calls belong in a real one. */
export function PhoneAppCard() {
  const [still, setStill] = useState(isStillPhoneApp);
  const [later, setLater] = useState(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setStill(isStillPhoneApp()));
    return () => sub.remove();
  }, []);
  if (!still || later) return null;
  return (
    <PermissionCard
      title="Choose another Phone app"
      body="The theme no longer has a dialer, but Android still sends your calls to it. Pick your phone’s own Phone app."
      allowLabel="Choose"
      denyLabel="Later"
      onAllow={openDefaultAppsSettings}
      onDeny={() => setLater(true)}
    />
  );
}

/**
 * Only while the accessibility service from the time of the theme's own panels is still on: the installed app then
 * catches the swipe from the top and passes it on, so Android's panel opens a moment late.
 */
export function TopSwipeCard({ onDismiss }: { onDismiss: () => void }) {
  return (
    <PermissionCard
      title="Switch off the old top swipe?"
      body="The theme no longer has its own panels. With “Phone Themes top swipe” off, Android’s open directly. The charging animation then shows only on the home screen."
      allowLabel="Open"
      denyLabel="Keep"
      onAllow={() => LauncherKit?.openAccessibilitySettings()}
      onDeny={onDismiss}
    />
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, marginTop: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 20 },
  applying: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  applyingText: { marginTop: 0 },
  title: { fontSize: 16, fontWeight: '600' },
  body: { fontSize: 13, marginTop: 4, lineHeight: 18 },
  row: { flexDirection: 'row', gap: 10, marginTop: 12 },
  button: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 999 },
  deny: { backgroundColor: 'rgba(255,255,255,0.14)' },
  buttonText: { fontWeight: '700', fontSize: 14 },
  allowText: { color: '#0B1B2B' },
  pressed: { opacity: 0.7 },
});
