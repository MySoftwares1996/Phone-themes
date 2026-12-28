import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { editorAsked, editorOpened, isLockOn, loadLock, setLockOn } from '../../lockscreen/config';
import { LockEditor, Mini } from '../../lockscreen/LockEditor';
import { Toggle } from '../Toggle';
import { EmergencySettings } from './emergency';
import { Tile, TileGrid } from './tiles';
import { Card, Row, TINTS } from './ui';

const serviceOn = () => !!LauncherKit?.isLockServiceOn();

/** Settings → Lock screen: on or off, then Customize: the clock styles, widgets, notifications, buttons and wallpaper. */
export function LockScreenSettings() {
  const [on, setOn] = useState(isLockOn);
  const [allowed, setAllowed] = useState(serviceOn);
  const [notes, setNotes] = useState(() => !!LauncherKit?.hasNotificationAccess());
  // Asked for by touch and hold on the lock screen: the editor is open at once.
  const [editing, setEditing] = useState(editorAsked);
  const [start, setStart] = useState<'clock' | 'wall' | 'widgets' | 'buttons'>();
  const edit = (part?: typeof start) => {
    setStart(part);
    setEditing(true);
  };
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
      <View style={{ alignItems: 'center' }}>
        <Mini lock={loadLock()} scale={0.4} />
      </View>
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
        <Row title="Customize" subtitle="Your saved screens, and everything on them" icon="color-palette" tint={TINTS.blue} onPress={() => edit()} chevron />
      </Card>
      <TileGrid>
        <Tile title="Clock" subtitle="Style, font, colour" icon="time" tint={TINTS.violet} onPress={() => edit('clock')} />
        <Tile title="Wallpaper" subtitle="Photo, scenes, depth" icon="image" tint={TINTS.blue} onPress={() => edit('wall')} />
        <Tile title="Widgets" subtitle="Add to the lock screen" icon="apps" tint="#17753A" onPress={() => edit('widgets')} />
        <Tile title="Buttons" subtitle="Left and right" icon="flashlight" tint="#B4520A" onPress={() => edit('buttons')} />
      </TileGrid>
      <EmergencySettings />
      {/* The editor is dark: light clock and battery over it. */}
      {editing && <StatusBar style="light" />}
      {editing && <LockEditor start={start} onClose={() => setEditing(false)} />}
    </>
  );
}
