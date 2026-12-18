import * as IntentLauncher from 'expo-intent-launcher';
import { Linking } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { openApp } from './components/InstalledAppIcon';
import { noted } from './support/errorLog';

const NEW_TASK = 0x10000000;

type Extra = { key: string; value: string | number | boolean };

/**
 * Opens another app's screen (a settings page, the camera, contacts...) without waiting for it to report back.
 *
 * expo-intent-launcher waits for a result and refuses every later launch until one arrives. A result meant for
 * a panel that has already closed (the Control Centre closes as it opens something) never arrives, so from then
 * on every such button silently did nothing until the app restarted. Plain launches go through Android's
 * ordinary start instead; the rest start in their own task, which ends the wait at once.
 */
export async function launchIntent(action: string, params: IntentLauncher.IntentLauncherParams = {}): Promise<void> {
  const plain = !params.data && !params.type && !params.category && !params.className && !params.packageName && !params.flags;
  if (plain) {
    const extras: Extra[] = Object.entries(params.extra ?? {})
      .filter(([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
      .map(([key, value]) => ({ key, value: value as Extra['value'] }));
    try {
      await Linking.sendIntent(action, extras.length ? extras : undefined);
      return;
    } catch {
      // Not resolvable this way; try the launcher below (it reports a missing screen the same way).
    }
  }
  await IntentLauncher.startActivityAsync(action, { ...params, flags: (params.flags ?? 0) | NEW_TASK });
}

const CLOCK_PACKAGE = /deskclock|alarmclock|\.clock$|\.clock\./i;

/**
 * The phone's clock app at its alarms. Some phones (ColorOS among them) don't answer Android's "show alarms"
 * request, which used to land on the Settings app instead; then open the clock app itself.
 */
export async function openClockApp(): Promise<void> {
  try {
    await launchIntent('android.intent.action.SHOW_ALARMS');
    return;
  } catch {
    // Look for the clock app below.
  }
  try {
    const apps = (await LauncherKit?.getInstalledAppsAsync()) ?? [];
    const clock =
      apps.find((a) => CLOCK_PACKAGE.test(a.packageName)) ?? apps.find((a) => /^(clock|alarms?)$/i.test(a.label.trim()));
    if (clock) openApp(clock.packageName);
  } catch (e) {
    noted('launch')(e); // nothing more to try
  }
}
