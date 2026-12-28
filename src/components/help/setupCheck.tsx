import { useEffect, useReducer } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../../modules/launcher-kit';
import { allowCalls, dialOf, loadEmergency, useCallPermission } from '../../emergency';
import { isLockOn, setLockOn } from '../../lockscreen/config';
import { launchIntent } from '../../launch';
import { readKept } from '../../settings/kept';
import { noted } from '../../support/errorLog';
import { SERVICE } from './service';
import { Card, Heading, Hero, Row, TINTS } from './ui';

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
    const wanted = [
      isLockOn(),
      readKept('topSwipe') !== 'off',
      readKept('statusBar') !== 'off',
      !!kit.supportsChargingAnimation?.() && readKept('chargingAnimationOn') !== 'off',
    ].some(Boolean);
    // In Bank mode it is off on purpose.
    const bank = readKept('bankMode') === 'on';
    checks.push({
      title: 'Accessibility',
      ok: kit.isLockServiceOn(),
      optional: !wanted || bank,
      good: 'Allowed',
      bad: bank ? 'Off, as Bank mode is on. Tap to end it.' : `The top swipe, status bar and lock screen need it. Tap, then turn on ${SERVICE}.`,
      fix: () => kit.openLockServiceSettings(),
    });
    checks.push({ title: 'Lock screen', ok: isLockOn(), optional: true, good: 'On', bad: 'Off. Tap to turn it on.', fix: () => setLockOn(true) });
  }
  checks.push(
    {
      title: 'Notification access',
      ok: kit.hasNotificationAccess(),
      good: 'Allowed',
      bad: 'Notifications and music need it. Tap to allow.',
      fix: () => void kit.requestNotificationAccess(),
    },
    {
      title: 'Battery saving',
      ok: kit.isIgnoringBatteryOptimizations(),
      good: 'The launcher may keep running',
      bad: 'Your phone may stop the lock screen. Tap, find Phone Themes and choose “Don’t optimise”.',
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
  const missing = checks.filter((c) => !c.ok && !c.optional);
  return (
    <>
      {checks.length > 0 &&
        (missing.length ? (
          <Hero icon="construct" tint={TINTS.orange} title={missing.length === 1 ? '1 thing to do' : `${missing.length} things to do`} note="Tap each one below." />
        ) : (
          <Hero icon="checkmark" tint={TINTS.green} title="All good" note="Everything works." />
        ))}
      {list('To do', missing)}
      {list('Working', checks.filter((c) => c.ok))}
      {list('Only if you want it', checks.filter((c) => !c.ok && c.optional))}
    </>
  );
}

/** How many steps are left before everything works. */
export const stepsLeft = (callsAllowed: boolean) => readChecks(callsAllowed).filter((c) => !c.ok && !c.optional).length;
