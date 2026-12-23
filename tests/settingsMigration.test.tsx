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
const VERSION_12 = {
  version: 12, pixelColors: 'dark', themeId: 'ocean', homeWallpaper: 'photo', homePhoto: 'file:///photo.jpg', layout: 'standard',
  columns: 6, iconStyle: 'glass', clockMode: 'home', badges: true, animations: true, liveWallpaper: true, chargeAnimation: true,
  drawerStyle: 'all', swipeHintSeen: true, homeCardDismissed: true, lock: { style: 'dim' },
};

test('a fresh install starts on the App Library', () => {
  expect(load()).toEqual({ drawerStyle: 'groups', swipeHintSeen: false, homeCardDismissed: false });
});

test('only what the launcher still uses is kept in use', () => {
  expect(load(VERSION_12)).toEqual({ drawerStyle: 'all', swipeHintSeen: true, homeCardDismissed: true });
  expect(stored('launcherSettings')).toEqual({ version: 13, drawerStyle: 'all', swipeHintSeen: true, homeCardDismissed: true });
});

test('the old choices are copied whole before they are dropped, and that copy is not written again', () => {
  load(VERSION_12);
  expect(stored('launcherSettingsBefore13')).toEqual(VERSION_12);
  load({ version: 13, drawerStyle: 'groups' });
  expect(mockFake.store.has('launcherSettingsBefore13')).toBe(false);
});

test('settings of a person who is up to date are not rewritten', () => {
  const saved = { version: 13, drawerStyle: 'all' };
  load(saved);
  expect(mockFake.store.get('launcherSettings')).toBe(JSON.stringify(saved));
});

test('the app screen opens on the App Library once; the chip a person picks afterwards is kept', () => {
  expect(load({ version: 10, drawerStyle: 'all' }).drawerStyle).toBe('groups');
  expect(load({ version: 3, drawerStyle: 'library' }).drawerStyle).toBe('groups');
  expect(load({ version: 11, drawerStyle: 'all' }).drawerStyle).toBe('all');
  expect(load({ version: 13 }, () => seen.update({ drawerStyle: 'all' })).drawerStyle).toBe('all');
  expect(stored('launcherSettings')).toMatchObject({ version: 13, drawerStyle: 'all' });
});

test('something unreadable on the phone does not stop the launcher', () => {
  mockFake.store.clear();
  mockFake.store.set('launcherSettings', '{broken');
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<LauncherSettingsProvider><Probe /></LauncherSettingsProvider>)));
  expect(seen.settings.drawerStyle).toBe('groups');
  act(() => tree.unmount());
});

test('the native lock screen and charging animation of an installed app build are switched off', () => {
  load(VERSION_12);
  expect(mockFake.store.get('lockScreen')).toBe('off');
  expect(mockFake.store.get('chargeAnimation')).toBe('off');
});
