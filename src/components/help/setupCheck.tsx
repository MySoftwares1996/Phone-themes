import { useEffect, useReducer } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { allowCalls, dialOf, loadEmergency, useCallPermission } from '../../emergency';
import { isLockOn, setLockOn } from '../../lockscreen/config';
import { launchIntent } from '../../launch';
import { noted } from '../../support/errorLog';
import { Card, Heading, Row, TINTS } from './ui';

/** `optional`: nothing is wrong without it, so it is offered and not counted as something to fix. */
export type Check = { title: string; ok: boolean; optional?: boolean; good: string; bad: string; fix: () => void };

/** What the launcher needs from the phone, and whether it has it. */
export function readChecks(callsAllowed = true, lookAgain: () => void = () => {}): Check[] {
  const kit = LauncherKit;
  if (!kit) return [];
  const checks: Check[] = [
    {
      title: 'Home app',
      ok: kit.isDefaultLauncher(),
      good: 'Phone Themes is your home screen',
      bad: 'Another app is your home screen. Tap to change.',
      fix: () => void kit.requestDefaultLauncherAsync().catch(noted('SetupCheck')),
    },
  ];
  if (kit.supportsLockScreen?.()) {
    const lockOn = isLockOn();
    // The same permission also draws the charging animation, which has its own switch.
    const charging = !!kit.supportsChargingAnimation?.() && kit.getSetting('chargingAnimationOn') !== 'off';
    checks.push(
      { title: 'Lock screen', ok: lockOn, optional: true, good: 'On', bad: 'Off (your choice). Tap to turn on.', fix: () => setLockOn(true) },
      {
        title: 'Lock screen permission',
        ok: kit.isLockServiceOn(),
        optional: !lockOn && !charging,
        good: 'Allowed, for the lock screen and charging animation',
        bad: 'Tap, then turn on “Phone Themes swipe and lock screen” under Accessibility',
        fix: () => kit.openLockServiceSettings(),
      },
    );
  }
  checks.push(
    {
      title: 'Notification access',
      ok: kit.hasNotificationAccess(),
      good: 'Allowed, for notifications and music',
      bad: 'Needed for notifications and music. Tap to allow.',
      fix: () => void kit.requestNotificationAccess(),
    },
    {
      title: 'Battery saving',
      ok: kit.isIgnoringBatteryOptimizations(),
      good: 'The phone lets the launcher keep running',
      bad: 'The phone may stop the lock screen. Tap, find Phone Themes and choose “Don’t optimise”.',
      fix: () => void launchIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(noted('SetupCheck')),
    },
  );
  const card = loadEmergency();
  if (kit.supportsLockScreen?.() && card.on && dialOf(card)) {
    checks.push({
      title: 'Emergency calls',
      ok: callsAllowed,
      good: 'The lock screen can call your contact',
      bad: 'The emergency card cannot call. Tap to allow phone calls.',
      fix: () => void allowCalls({ orSettings: true }).then(lookAgain),
    });
  }
  return checks;
}

/** Settings → Phone check. Looks again each time you come back from Android's settings. */
export function SetupCheck() {
  // Read afresh each time it is drawn; `look` draws it again.
  const [, look] = useReducer((n: number) => n + 1, 0);
  const calls = useCallPermission();
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => sub.remove();
  }, []);
  const checks = readChecks(calls.allowed, calls.look);
  const list = (title: string, shown: Check[]) =>
    shown.length > 0 && (
      <>
        <Heading>{title}</Heading>
        <Card icons>
          {shown.map((c) => (
            <Row
              key={c.title}
              title={c.title}
              subtitle={c.ok ? c.good : c.bad}
              icon={c.ok ? 'checkmark' : c.optional ? 'remove' : 'alert'}
              tint={c.ok ? TINTS.green : c.optional ? TINTS.grey : TINTS.orange}
              onPress={
                c.ok
                  ? undefined
                  : () => {
                      c.fix();
                      look();
                    }
              }
              chevron={!c.ok}
            />
          ))}
        </Card>
      </>
    );
  return (
    <>
      {list('To fix', checks.filter((c) => !c.ok && !c.optional))}
      {list('All good', checks.filter((c) => c.ok))}
      {list('Optional', checks.filter((c) => !c.ok && c.optional))}
    </>
  );
}
