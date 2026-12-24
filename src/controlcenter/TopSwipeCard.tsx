import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { Card, Row } from '../components/help/ui';
import { Toggle } from '../components/Toggle';
import { Text } from '../design/systemFont';
import { Button, local } from './parts';

/** The swipe from the top of any screen: on or off, and the one Android permission it needs. */
export function TopSwipeCard() {
  const [on, setOn] = useState(() => LauncherKit?.getSetting('topSwipe') !== 'off');
  const [allowed, setAllowed] = useState(() => !!LauncherKit?.isLockServiceOn());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setAllowed(!!LauncherKit?.isLockServiceOn()));
    return () => sub.remove();
  }, []);
  return (
    <Card>
      <Row
        title="Swipe down from the top, anywhere"
        subtitle="Left side: notifications. Right side: controls."
        right={
          <Toggle
            label="Swipe down from the top, anywhere"
            value={on}
            onValueChange={(v) => {
              LauncherKit?.setSetting('topSwipe', v ? 'on' : 'off');
              setOn(v);
            }}
          />
        }
      />
      {on && !allowed && (
        <View style={local.block}>
          <Text style={local.text}>To work over other apps, turn on “Phone Themes swipe and lock screen” under Accessibility.</Text>
          <Button title="Open Accessibility" onPress={() => LauncherKit?.openLockServiceSettings()} />
        </View>
      )}
    </Card>
  );
}
