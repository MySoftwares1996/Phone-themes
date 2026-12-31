import type { DefaultApps, InstalledApp } from '../modules/launcher-kit';
import { dockShortcuts, type Shortcut } from './apps';
import { byUse } from './openedApps';

/** The six large places of the Easy home screen, and what each is for until an app is chosen by hand. */
export const EASY_PLACES = ['Phone', 'Messages', 'Chat', 'Camera', 'Photos', 'Videos'] as const;

const KNOWN: Record<'Chat' | 'Photos' | 'Videos', { apps: string[]; like: RegExp }> = {
  Chat: { apps: ['com.whatsapp', 'com.whatsapp.w4b', 'org.telegram.messenger'], like: /whatsapp|telegram|arattai/i },
  Photos: { apps: ['com.google.android.apps.photos', 'com.coloros.gallery3d', 'com.oplus.gallery', 'com.sec.android.gallery3d', 'com.miui.gallery'], like: /gallery|photos/i },
  Videos: { apps: ['com.google.android.youtube'], like: /youtube(?!\.music)|video/i },
};

export type EasyApp = { place: string; label: string; app?: InstalledApp; shortcut?: Shortcut };

/** `dialer`: the Phone place opens this app's own phone app. */
export function easyApps(apps: InstalledApp[], defaults: DefaultApps, chosen: string[], dialer: boolean): EasyApp[] {
  const find = (pkg?: string | null) => (pkg ? apps.find((a) => a.packageName === pkg) : undefined);
  const taken = new Set<string>();
  const first = EASY_PLACES.map((place, i): EasyApp | null => {
    const own = find(chosen[i]);
    const shortcut = dockShortcuts.find((s) => s.label === place);
    if (!own && place === 'Phone' && dialer) return { place, label: 'Phone', shortcut };
    const usual =
      place === 'Phone' ? find(defaults.phone)
      : place === 'Messages' ? find(defaults.messages)
      : place === 'Camera' ? find(defaults.camera)
      : (KNOWN[place].apps.map(find).find(Boolean) ?? apps.find((a) => KNOWN[place].like.test(a.packageName)));
    const app = own ?? usual;
    if (app) {
      taken.add(app.packageName);
      return { place, label: !own && place === 'Phone' ? 'Phone' : app.label, app };
    }
    return shortcut ? { place, label: shortcut.label, shortcut } : null;
  });
  // This phone has nothing for a place: the app used most stands there.
  const spare = byUse(apps).filter((a) => !taken.has(a.packageName));
  return first.flatMap((e, i) => {
    if (e) return e;
    const app = spare.shift();
    return app ? { place: EASY_PLACES[i], label: app.label, app } : [];
  });
}
