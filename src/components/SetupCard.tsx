import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';

import { LauncherKit } from '../../modules/launcher-kit';
import type { SetupStatus } from '../hooks/useLauncherSetup';
import { ui } from '../design/controls';
import { useLightScheme } from '../pixel/md';

/** One short question with two buttons: Allow, or Not allowed. */
function PermissionCard({
  title,
  body,
  onAllow,
  onDeny,
  allow = 'Allow',
  deny = 'Not allowed',
}: {
  allow?: string;
  deny?: string;
  title: string;
  body: string;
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
          <Text style={[ui.buttonText, ui.quietButtonText]}>{deny}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onAllow}
          style={({ pressed }) => [ui.button, styles.grow, pressed && styles.pressed]}
        >
          <Text style={ui.buttonText}>{allow}</Text>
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

/** Off only when Android says so: a build that cannot say counts as on. */
function swipeIsOff() {
  try {
    const wanted = LauncherKit?.getSetting('topSwipe') !== 'off' || LauncherKit?.getSetting('lockScreenOn') === 'on';
    return wanted && LauncherKit?.isLockServiceOn?.() === false;
  } catch {
    return false;
  }
}

/** Android turned the accessibility setting off (it can after an update): the swipe and lock screen stop with it. */
export function SwipeOffCard() {
  const [off, setOff] = useState(swipeIsOff);
  // "Not now" lasts until the app next starts.
  const [later, setLater] = useState(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setOff(swipeIsOff()));
    return () => sub.remove();
  }, []);
  if (!off || later) return null;
  return (
    <PermissionCard
      title="Swipe is off"
      body="Turn on “Phone Themes swipe and lock screen” under Accessibility. The swipe from the top and the lock screen need it."
      allow="Turn on"
      deny="Not now"
      onAllow={() => LauncherKit?.openLockServiceSettings()}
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
