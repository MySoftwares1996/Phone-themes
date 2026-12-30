import type { InstalledApp } from '../modules/launcher-kit';
import type { AppGroup } from './appGroups';
import { Native } from './dialer/native';
import { byUse } from './openedApps';
import { noted } from './support/errorLog';

/** The folder of the hidden apps, among the App Library's groups. No group of one's own can be called this. */
export const HIDDEN = '#hidden';

export const hiddenGroup = (apps: InstalledApp[]): AppGroup | null => (apps.length ? { name: HIDDEN, title: 'Hidden', locked: true, apps: byUse(apps) } : null);

/** The phone's own question for the finger, the face or the screen lock. On a phone without any of them there is nothing to ask. */
export async function mayOpenHidden(): Promise<boolean> {
  try {
    return (await Native.authenticate('Open your hidden apps')) !== 'failed';
  } catch (e) {
    noted('hidden apps')(e);
    return false;
  }
}
