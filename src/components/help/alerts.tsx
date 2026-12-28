import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CLOCK, loadNc, saveNc, type NcLook } from '../../controlcenter/NcLook';
import { unmuteApp, useMutedApps } from '../../controlcenter/muted';
import { ease } from '../../design/ease';
import { Text } from '../../design/systemFont';
import type { InstalledApp } from '../../../modules/launcher-kit';
import { useGrowing } from '../../hooks/useGrowing';
import { useInstalledApps } from '../../hooks/useInstalledApps';
import { Toggle } from '../Toggle';
import { Card, Footer, Heading, Row, TINTS } from './ui';

/** One switch for each app on the phone. */
function WordsOf({ apps, hidden, onChange }: { apps: InstalledApp[]; hidden: string[]; onChange: (hidden: string[]) => void }) {
  const count = useGrowing(apps.length);
  return (
    <Card>
      {apps.slice(0, count).map((a) => {
        const off = hidden.includes(a.packageName);
        return (
          <Row
            key={a.packageName}
            title={a.label}
            right={
              <Toggle
                label={`Hide words from ${a.label}`}
                value={off}
                onValueChange={() => onChange(off ? hidden.filter((p) => p !== a.packageName) : [...hidden, a.packageName])}
              />
            }
          />
        );
      })}
    </Card>
  );
}

/** Settings → Notification options: how the Notification Center shows what is on the phone. */
export function NotificationOptions() {
  const [look, setLook] = useState(loadNc);
  const change = (next: NcLook) => {
    saveNc(next);
    setLook(next);
  };
  const muted = useMutedApps();
  const { apps } = useInstalledApps();
  const [picking, setPicking] = useState(false);
  return (
    <>
      <View accessibilityLabel="Preview" style={local.preview}>
        {look.clock > 0 && <Text style={local.time}>8:30</Text>}
        {(look.stack ? ['Messages · 2 new'] : ['Messages', 'Messages']).map((text, i) => (
          <View key={i} style={local.note}>
            <Text style={local.words}>{text}</Text>
          </View>
        ))}
      </View>
      <Card icons>
        <Row title="Large clock" icon="time" tint={TINTS.blue} right={<Toggle label="Large clock" value={look.clock > 0} onValueChange={(on) => change({ ...look, clock: on ? CLOCK.usual : 0 })} />} />
        <Row title="Stack by app" icon="layers" tint={TINTS.violet} right={<Toggle label="Stack by app" value={look.stack} onValueChange={(stack) => change({ ...look, stack })} />} />
        <Row title="Hide message words" icon="eye-off" tint={TINTS.grey} value={look.hidden.length ? String(look.hidden.length) : 'None'} onPress={() => { ease(); setPicking(!picking); }} chevron />
      </Card>
      {picking && (
        <>
          <Footer>Switched on: that app’s message words are not shown in the Notification Center.</Footer>
          <WordsOf apps={apps} hidden={look.hidden} onChange={(hidden) => change({ ...look, hidden })} />
        </>
      )}
      <Heading>Blocked apps</Heading>
      <Card>
        {muted.length === 0 ? (
          <Row title="None" subtitle="Touch and hold a notification to block its app" />
        ) : (
          muted.map((m) => <Row key={m.packageName} title={m.name} value="Show again" onPress={() => unmuteApp(m.packageName)} />)
        )}
      </Card>
    </>
  );
}

const local = StyleSheet.create({
  preview: { alignItems: 'center', gap: 8, padding: 18, borderRadius: 28, backgroundColor: '#1E2A3A' },
  time: { color: '#FFFFFF', fontSize: 40, fontWeight: '700' },
  note: { alignSelf: 'stretch', padding: 12, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.16)' },
  words: { color: '#FFFFFF', fontSize: 13 },
});
