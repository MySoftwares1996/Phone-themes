import { useState } from 'react';
import { View } from 'react-native';

import { CLOCK, loadNc, saveNc, type NcLook } from '../../controlcenter/NcLook';
import { unmuteApp, useMutedApps } from '../../controlcenter/muted';
import { Text } from '../../design/systemFont';
import { useInstalledApps } from '../../hooks/useInstalledApps';
import { Toggle } from '../Toggle';
import { Card, Heading, Orb, Orbs, Row, styles, TINTS } from './ui';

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
      <Orbs>
        <Orb toggle label="Large clock" icon="time" on={look.clock > 0} tint={TINTS.blue} onPress={() => change({ ...look, clock: look.clock ? 0 : CLOCK.usual })} />
        <Orb toggle label="Stack by app" icon="layers" on={look.stack} tint={TINTS.blue} onPress={() => change({ ...look, stack: !look.stack })} />
        <Orb label="Hide message words" name="Hide words" icon="eye-off" on={picking} tint={TINTS.blue} onPress={() => setPicking(!picking)} />
      </Orbs>
      {picking && (
        <View>
          <Text style={styles.rowSubtitle}>Switched on: this app’s message words are not shown in the Notification Center.</Text>
          <Card>
            {apps.map((a) => {
              const off = look.hidden.includes(a.packageName);
              return (
                <Row
                  key={a.packageName}
                  title={a.label}
                  right={
                    <Toggle
                      label={`Hide words from ${a.label}`}
                      value={off}
                      onValueChange={() => change({ ...look, hidden: off ? look.hidden.filter((p) => p !== a.packageName) : [...look.hidden, a.packageName] })}
                    />
                  }
                />
              );
            })}
          </Card>
        </View>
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
