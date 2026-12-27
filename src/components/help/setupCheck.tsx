import { useEffect, useReducer } from 'react';
import { AppState, PermissionsAndroid, Platform, ToastAndroid, type Permission } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { allowCalls, dialOf, loadEmergency, useCallPermission } from '../../emergency';
import { isLockOn, setLockOn } from '../../lockscreen/config';
import { launchIntent } from '../../launch';
import { noted } from '../../support/errorLog';
import { Card, Row, TINTS } from './ui';

/** `optional`: nothing is wrong without it, so it is offered and not counted as something to fix. */
export type Check = { title: string; ok: boolean; optional?: boolean; good: string; bad: string; fix: () => void };

/** What to tell about the Bank mode setup, by how it began. */
const BANK_SETUP = {
  done: '',
  started: 'Turn on Wireless debugging, open the pairing code, then type it in the notification.',
  developer: 'Tap “Build number” seven times, then press this again.',
  notifications: 'Allow notifications for Phone Themes first.',
  unsupported: 'This Android version cannot do it on the phone.',
} as const;

/** Asks for what the setup needs (notifications for the code; on Android 17 the local network), then begins it. */
async function startBankSetup() {
  const version = Number(Platform.Version);
  if (version >= 33) await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  if (version >= 37 && (await PermissionsAndroid.request('android.permission.ACCESS_LOCAL_NETWORK' as Permission)) !== 'granted') {
    return ToastAndroid.show('Allow “Nearby devices” for Phone Themes first. It is used only for this setup.', ToastAndroid.LONG);
  }
  const said = BANK_SETUP[LauncherKit?.startBankSetup?.() ?? 'done'];
  if (said) ToastAndroid.show(said, ToastAndroid.LONG);
}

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
    if (kit.startBankSetup) {
      checks.push({
        title: 'Automatic Bank mode',
        ok: !!kit.isBankAuto?.(),
        optional: true,
        good: 'The switch turns itself off for your bank app, and on again',
        bad: 'Not needed: the Bank mode button works without it.',
        fix: () => void startBankSetup().then(lookAgain).catch(noted('SetupCheck')),
      });
    }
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
  return (
    <Card icons>
      {checks.map((c) => (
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
  );
}
