import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const kit = new Proxy(shared.kit, {
    get: (target: any, name: string) => (name in target ? target[name] : () => Promise.resolve(null)),
  });
  return { LauncherKit: kit };
});

import { LauncherSettingsProvider, useLauncherSettings, type LauncherSettings } from '../src/settings/LauncherSettings';

const seen = {} as ReturnType<typeof useLauncherSettings>;
function Probe() {
  Object.assign(seen, useLauncherSettings());
  return <Text>probe</Text>;
}
const stored = (key: string) => JSON.parse(mockFake.store.get(key)!);
/** Starts the launcher with `saved` on the phone; `then` runs while it is open. */
const load = (saved?: object, then?: () => void): LauncherSettings => {
  mockFake.store.clear();
  if (saved) mockFake.store.set('launcherSettings', JSON.stringify(saved));
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <LauncherSettingsProvider>
        <Probe />
      </LauncherSettingsProvider>,
    );
  });
  if (then) act(then);
  const { settings } = seen;
  act(() => tree.unmount());
  return settings;
};

/** What version 12 saved, with the choices of the pages that are gone. */
const HOME = { drawerView: 'library', columns: 5, groupColumns: 3, rows: 6, themedIcons: false, searchBar: true, notificationCenter: true, controlCenter: true, appDrawer: true, dialer: true, iconShape: 'system', suggestions: false, recentApps: true, replaceRecents: false, iconSize: 'medium', theme: 'original', wallpaper: '', several: { ids: [], pace: '1h', mixed: false, from: 0 }, phoneWallpaper: true, festivals: true, photo: '', workScreen: false, workFrom: 9, workTo: 18, workSaturday: false, dock: [], hidden: [], hiddenFolder: true, doubleTapLock: false, easyMode: false, easyApps: [], earCard: true, widgetStyle: 'glass', widgetShade: 0.46,
    panelClear: 0, panelBlur: 'medium', font: 'phone', askBeforeCalling: true, movement: 'soft', appsOpen: 'icon', vibration: 'soft' };
const VERSION_12 = {
  version: 12, pixelColors: 'dark', themeId: 'ocean', homeWallpaper: 'photo', homePhoto: 'file:///photo.jpg', layout: 'standard',
  columns: 6, iconStyle: 'glass', clockMode: 'home', badges: true, animations: true, liveWallpaper: true, chargeAnimation: true,
  drawerStyle: 'all', swipeHintSeen: true, homeCardDismissed: true, lock: { style: 'dim' },
};

test('a fresh install shows the swipe hint and the home app card', () => {
  expect(load()).toEqual({ ...HOME, swipeHintSeen: false, homeCardDismissed: false });
});

test('only what the launcher still uses is kept in use', () => {
  expect(load(VERSION_12)).toEqual({ ...HOME, swipeHintSeen: true, homeCardDismissed: true });
  expect(stored('launcherSettings')).toEqual({ version: 13, systemIcons: true, ...HOME, swipeHintSeen: true, homeCardDismissed: true });
});

test('the old choices are copied whole before they are dropped, and that copy is not written again', () => {
  load(VERSION_12);
  expect(stored('launcherSettingsBefore13')).toEqual(VERSION_12);
  load({ version: 13 });
  expect(mockFake.store.has('launcherSettingsBefore13')).toBe(false);
});

test('settings of a person who is up to date are not rewritten', () => {
  const saved = { version: 13, drawerStyle: 'all' };
  load(saved);
  expect(mockFake.store.get('launcherSettings')).toBe(JSON.stringify(saved));
});

test('what changes while the launcher is open is saved', () => {
  expect(load({ version: 13 }, () => seen.update({ swipeHintSeen: true })).swipeHintSeen).toBe(true);
  expect(stored('launcherSettings')).toEqual({ version: 13, systemIcons: true, ...HOME, swipeHintSeen: true, homeCardDismissed: false });
});

test('icons switch to the phone’s own once, and a shape chosen afterwards stays', () => {
  expect(load({ version: 13, iconShape: 'squircle' }).iconShape).toBe('system');
  expect(load({ version: 13, systemIcons: true, iconShape: 'circle' }).iconShape).toBe('circle');
});

test('something unreadable on the phone does not stop the launcher', () => {
  mockFake.store.clear();
  mockFake.store.set('launcherSettings', '{broken');
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<LauncherSettingsProvider><Probe /></LauncherSettingsProvider>)));
  expect(seen.settings.swipeHintSeen).toBe(false);
  act(() => tree.unmount());
});

test('home screen choices are kept, and one that is not a choice falls back to the default', () => {
  const settings = load({ version: 13, systemIcons: true, columns: 4, iconShape: 'square', searchBar: false, rows: 99 });
  expect(settings).toMatchObject({ columns: 4, iconShape: 'square', searchBar: false, rows: 6 });
});
