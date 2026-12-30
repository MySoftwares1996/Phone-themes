import { AppState } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { noted } from './support/errorLog';

/** The phone's own launcher: with this app as the home screen, nothing of it but its recent apps ever comes to the front. */
const PHONE = /launcher|quickstep/i;
/** It says so a little before the home screen hears that it goes, at the most. */
const BEFORE_MS = 600;
/** The Android side covers the phone's list by itself within this time, as a rule. */
const LEFT_TO_IT_MS = 160;
const MOST_LOOKS = 12;
const MOST_MS = 1300;

/**
 * Asked for again within half a second of being closed, the launcher's own recent apps took the phone's for the one just
 * gone, and left it in front. So the home screen looks for itself, for a second after something came over it: if that is
 * the phone's list, ours is asked for once more (it takes no notice where it is up already).
 *
 * Android holds every timer still while the home screen is behind: reading a few lines of the log is what the waiting is
 * done with, it takes about a twentieth of a second and nobody waits for it.
 */
export async function coverPhoneRecents(still: () => boolean) {
  const kit = LauncherKit;
  if (!kit?.openRecents || !kit.getUsedApps || !kit.getRecentLogAsync || !kit.hasUsageAccess?.()) return;
  const left = Date.now();
  for (let i = 0; i < MOST_LOOKS && still() && Date.now() - left < MOST_MS; i++) {
    const last = kit.getUsedApps()[0];
    if (last && last.at > left - BEFORE_MS) {
      // Any other app: there is nothing to do.
      if (!PHONE.test(last.packageName)) return;
      if (Date.now() - last.at >= LEFT_TO_IT_MS) kit.openRecents();
    }
    await kit.getRecentLogAsync(20);
  }
}

/** [on]: "Replace the phone's recent apps". */
export function watchPhoneRecents(on: boolean) {
  if (!on) return () => {};
  let turn = 0;
  const sub = AppState.addEventListener('change', (state) => {
    const mine = ++turn;
    if (state === 'background') coverPhoneRecents(() => mine === turn).catch(noted('Recents'));
  });
  return () => {
    turn += 1;
    sub.remove();
  };
}
