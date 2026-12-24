import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Switch } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { BACKGROUNDS, LAYOUT_NAMES, LAYOUTS, isLockOn, loadLock, saveLock, setLockOn, sharePhoto, type Layout, type LockConfig } from '../../lockscreen/config';
import { LockEditor } from '../../lockscreen/LockEditor';
import { ACCENT, Card, Heading, Row, SWITCH_TRACK, TINTS } from './ui';

const serviceOn = () => !!LauncherKit?.isLockServiceOn();

/** Settings → Lock screen: on or off, then the four layouts; tapping one uses it and opens its editor. */
export function LockScreenSettings() {
  const [on, setOn] = useState(isLockOn);
  const [allowed, setAllowed] = useState(serviceOn);
  const [notes, setNotes] = useState(() => !!LauncherKit?.hasNotificationAccess());
  const [config, setConfig] = useState(loadLock);
  const [editing, setEditing] = useState<Layout | null>(null);
  // Back from one of Android's settings pages: look again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setAllowed(serviceOn());
      setNotes(!!LauncherKit?.hasNotificationAccess());
    });
    return () => sub.remove();
  }, []);

  const keep = (next: LockConfig) => {
    saveLock(next);
    setConfig(next);
  };

  return (
    <>
      <Card>
        <Row
          title="Lock screen"
          subtitle="Shown when you wake the phone; your PIN or fingerprint stays"
          icon="lock-closed"
          tint={TINTS.orange}
          right={
            <Switch
              accessibilityLabel="Lock screen"
              value={on}
              onValueChange={(v) => {
                setLockOn(v);
                setOn(v);
                if (v && !allowed) LauncherKit?.openLockServiceSettings();
              }}
              trackColor={SWITCH_TRACK}
              thumbColor="#FFFFFF"
            />
          }
        />
        {on && !allowed && (
          <Row
            title="One more step"
            subtitle="Turn on “Phone Themes lock screen” under Accessibility"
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
      <Heading>Designs</Heading>
      <Card>
        {LAYOUTS.map((layout) => (
          <Row
            key={layout}
            title={LAYOUT_NAMES[layout]}
            subtitle={config.layout === layout ? 'In use · tap to edit' : undefined}
            // A small patch of the design's own colours.
            left={<LinearGradient colors={BACKGROUNDS[layout]} style={styles.swatch} />}
            right={config.layout === layout ? <Ionicons name="checkmark-circle" size={22} color={ACCENT} /> : undefined}
            onPress={() => {
              keep({ ...config, layout });
              setEditing(layout);
            }}
            chevron
          />
        ))}
      </Card>
      {/* The editor is dark: light clock and battery over it. */}
      {editing && <StatusBar style="light" />}
      {editing && (
        <LockEditor
          layout={editing}
          start={config.looks[editing]}
          onCancel={() => setEditing(null)}
          onPhoto={(photo) => keep(sharePhoto(config, photo))}
          onDone={(look) => {
            keep({ ...config, looks: { ...config.looks, [editing]: look } });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  swatch: { width: 36, height: 44, borderRadius: 9, borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' },
});
