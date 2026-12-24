import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { editorAsked, editorOpened, isLockOn, setLockOn } from '../../lockscreen/config';
import { LockEditor } from '../../lockscreen/LockEditor';
import { Toggle } from '../Toggle';
import { EmergencySettings } from './emergency';
import { Card, Row, TINTS } from './ui';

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
      <Card>
        <Row
          title="Lock screen"
          subtitle="Shown when you wake the phone; your PIN or fingerprint stays"
          icon="lock-closed"
          tint={TINTS.orange}
          right={
            <Toggle
              label="Lock screen"
              value={on}
              onValueChange={(v) => {
                setLockOn(v);
                setOn(v);
                if (v && !allowed) LauncherKit?.openLockServiceSettings();
              }}
            />
          }
        />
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
      <Card>
        <Row title="Customize" subtitle="Clock style, widgets, notifications, buttons, wallpaper" icon="color-palette" tint={TINTS.blue} onPress={() => setEditing(true)} chevron />
      </Card>
      <EmergencySettings />
      {/* The editor is dark: light clock and battery over it. */}
      {editing && <StatusBar style="light" />}
      {editing && <LockEditor onClose={() => setEditing(false)} />}
    </>
  );
}
