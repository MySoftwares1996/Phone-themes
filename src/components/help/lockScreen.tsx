import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { AppState, Switch, View } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { LAYOUT_NAMES, LAYOUTS, isLockOn, loadLock, saveLock, setLockOn, sharePhoto, type Layout, type LockConfig } from '../../lockscreen/config';
import { LockEditor } from '../../lockscreen/LockEditor';
import { ink, md, useLightScheme } from '../../pixel/md';
import { Divider, Row } from './ui';

const serviceOn = () => !!LauncherKit?.isLockServiceOn();

/** Settings → Lock screen: on or off, then the four layouts; tapping one uses it and opens its editor. */
export function LockScreenSettings() {
  useLightScheme(); // redraw when the light or dark scheme changes
  const [on, setOn] = useState(isLockOn);
  const [allowed, setAllowed] = useState(serviceOn);
  const [config, setConfig] = useState(loadLock);
  const [editing, setEditing] = useState<Layout | null>(null);
  // Back from Android's Accessibility page: look again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setAllowed(serviceOn()));
    return () => sub.remove();
  }, []);

  const keep = (next: LockConfig) => {
    saveLock(next);
    setConfig(next);
  };

  return (
    <View>
      <Row
        title="Lock screen"
        subtitle="Shown when you wake the phone; your PIN or fingerprint stays"
        right={
          <Switch
            accessibilityLabel="Lock screen"
            value={on}
            onValueChange={(v) => {
              setLockOn(v);
              setOn(v);
              if (v && !allowed) LauncherKit?.openLockServiceSettings();
            }}
            trackColor={{ true: md.primary, false: ink.a(0.25) }}
            thumbColor="#FFFFFF"
          />
        }
      />
      <Divider />
      {on && !allowed && (
        <>
          <Row
            title="One more step"
            subtitle="Turn on “Phone Themes lock screen” under Accessibility"
            onPress={() => LauncherKit?.openLockServiceSettings()}
            chevron
          />
          <Divider />
        </>
      )}
      {LAYOUTS.map((layout) => (
        <View key={layout}>
          <Row
            title={LAYOUT_NAMES[layout]}
            subtitle={config.layout === layout ? 'In use · tap to edit' : undefined}
            right={config.layout === layout ? <Ionicons name="checkmark" size={20} color={md.primary} /> : undefined}
            onPress={() => {
              keep({ ...config, layout });
              setEditing(layout);
            }}
            chevron
          />
          <Divider />
        </View>
      ))}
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
    </View>
  );
}
