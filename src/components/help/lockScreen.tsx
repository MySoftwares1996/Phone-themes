import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { Text } from '../../design/systemFont';

import { LauncherKit } from '../../../modules/launcher-kit';
import { editorAsked, editorOpened, isLockOn, setLockOn } from '../../lockscreen/config';
import { LockEditor } from '../../lockscreen/LockEditor';
import { EmergencySettings } from './emergency';
import { Card, Orb, Orbs, Row, styles } from './ui';

const serviceOn = () => !!LauncherKit?.isLockServiceOn();

/** Settings → Lock screen: on or off, then Customize: the clock styles, widgets, notifications, buttons and wallpaper. */
export function LockScreenSettings() {
  const [on, setOn] = useState(isLockOn);
  const [allowed, setAllowed] = useState(serviceOn);
  const [notes, setNotes] = useState(() => !!LauncherKit?.hasNotificationAccess());
  // Asked for by touch and hold on the lock screen: the editor is open at once.
  const [editing, setEditing] = useState(editorAsked);
  useEffect(() => {
    if (editing) editorOpened();
  }, [editing]);
  // Back from one of Android's settings pages: look again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setAllowed(serviceOn());
      setNotes(!!LauncherKit?.hasNotificationAccess());
    });
    return () => sub.remove();
  }, []);

  return (
    <>
      <Orbs>
        <Orb
          toggle
          label="Lock screen"
          name={on ? 'On' : 'Off'}
          icon="lock-closed"
          on={on}
          onPress={() => {
            setLockOn(!on);
            setOn(!on);
            if (!on && !allowed) LauncherKit?.openLockServiceSettings();
          }}
        />
        <Orb label="Customize" icon="color-palette" onPress={() => setEditing(true)} />
      </Orbs>
      <Text style={styles.rowSubtitle}>Shown when you wake the phone; your PIN or fingerprint stays. Customize has the clock, widgets, notifications, buttons and wallpaper.</Text>
      {((on && !allowed) || !notes) && (
      <Card>
        {on && !allowed && (
          <Row
            title="One more step"
            subtitle="Turn on “Phone Themes swipe and lock screen” under Accessibility"
            onPress={() => LauncherKit?.openLockServiceSettings()}
            chevron
          />
        )}
        {!notes && (
          <Row
            title="Show notifications"
            subtitle="Allow notification access, to see them on the lock screen"
            onPress={() => LauncherKit?.requestNotificationAccess()}
            chevron
          />
        )}
      </Card>
      )}
      <EmergencySettings />
      {/* The editor is dark: light clock and battery over it. */}
      {editing && <StatusBar style="light" />}
      {editing && <LockEditor onClose={() => setEditing(false)} />}
    </>
  );
}
