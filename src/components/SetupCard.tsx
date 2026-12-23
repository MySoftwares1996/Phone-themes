import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import type { SetupStatus } from '../hooks/useLauncherSetup';
import { isStillPhoneApp, openDefaultAppsSettings } from '../phoneApp';
import { ui } from '../design/controls';
import { useLightScheme } from '../pixel/md';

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
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <View style={[ui.dialog, styles.card]}>
      <Text style={ui.title}>{title}</Text>
      <Text style={[ui.body, styles.body]}>{body}</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          onPress={onDeny}
          style={({ pressed }) => [ui.button, ui.quietButton, styles.grow, pressed && styles.pressed]}
        >
          <Text style={[ui.buttonText, ui.quietButtonText]}>{denyLabel}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onAllow}
          style={({ pressed }) => [ui.button, styles.grow, pressed && styles.pressed]}
        >
          <Text style={ui.buttonText}>{allowLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

type Props = {
  status: SetupStatus;
  onSetDefault: () => void;
  onDeny: () => void;
};

/** Make this the phone's home app. */
export function SetupCard({ status, onSetDefault, onDeny }: Props) {
  if (status !== 'not-default') return null;
  return (
    <PermissionCard
      title="Use this as your home app?"
      body="The Home button and gesture will open it. You can change this in Android’s settings."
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

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, marginTop: 12, padding: 20 },
  grow: { flex: 1 },
  body: { marginTop: 4 },
  row: { flexDirection: 'row', gap: 8, marginTop: 16 },
  pressed: { opacity: 0.7 },
});
