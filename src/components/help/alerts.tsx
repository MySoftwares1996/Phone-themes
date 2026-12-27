import { useState } from 'react';

import { CLOCK, loadNc, saveNc, type NcLook } from '../../controlcenter/NcLook';
import { unmuteApp, useMutedApps } from '../../controlcenter/muted';
import { ease } from '../../design/ease';
import { useInstalledApps } from '../../hooks/useInstalledApps';
import { Toggle } from '../Toggle';
import { Card, Footer, Heading, Row, TINTS } from './ui';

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
      <Card icons>
        <Row title="Large clock" icon="time" tint={TINTS.blue} right={<Toggle label="Large clock" value={look.clock > 0} onValueChange={(on) => change({ ...look, clock: on ? CLOCK.usual : 0 })} />} />
        <Row title="Stack by app" icon="layers" tint={TINTS.violet} right={<Toggle label="Stack by app" value={look.stack} onValueChange={(stack) => change({ ...look, stack })} />} />
        <Row title="Hide message words" icon="eye-off" tint={TINTS.grey} value={look.hidden.length ? String(look.hidden.length) : 'None'} onPress={() => { ease(); setPicking(!picking); }} chevron />
      </Card>
      {picking && (
        <>
          <Footer>Switched on: that app’s message words are not shown in the Notification Center.</Footer>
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
