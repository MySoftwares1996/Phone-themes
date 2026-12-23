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

let seen: LauncherSettings;
function Probe() {
  seen = useLauncherSettings().settings;
  return <Text>probe</Text>;
}
const load = (saved?: object, others: Record<string, string> = {}) => {
  mockFake.store.clear();
  for (const [k, v] of Object.entries(others)) mockFake.store.set(k, v);
  if (saved) mockFake.store.set('launcherSettings', JSON.stringify(saved));
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <LauncherSettingsProvider>
        <Probe />
      </LauncherSettingsProvider>,
    );
  });
  act(() => tree.unmount());
  return seen;
};

test('a fresh install starts on the App Library', () => {
  expect(load().drawerStyle).toBe('groups');
});

test('someone who had switched back to the iPhone design moves to Pixel, with the plain All apps list', () => {
  const s = load({ version: 7, design: 'ios', drawerStyle: 'library' });
  expect(s.drawerStyle).toBe('groups');
});

test('a Pixel user keeps their choices (grouped app list stays)', () => {
  const s = load({ version: 7, design: 'pixel', drawerStyle: 'groups', pixelColors: 'dark' });
  expect(s.drawerStyle).toBe('groups');
  expect(s.pixelColors).toBe('dark');
});

test('settings of a person who is up to date are not rewritten', () => {
  const saved = JSON.stringify({ version: 12, drawerStyle: 'all' });
  load({ version: 12, drawerStyle: 'all' });
  expect(mockFake.store.get('launcherSettings')).toBe(saved);
});

test('the choices about the old panels, status row and banner are taken out, since the installed app still reads them', () => {
  load({ version: 11, drawerStyle: 'all', customBanner: true, homeStatusBar: true, statusEverywhere: true, columns: 5 });
  const saved = JSON.parse(mockFake.store.get('launcherSettings')!);
  expect(saved).not.toHaveProperty('customBanner');
  expect(saved).not.toHaveProperty('homeStatusBar');
  expect(saved).not.toHaveProperty('statusEverywhere');
  expect(saved.columns).toBe(5);
  expect(saved.version).toBe(12);
});

test('the app screen opens on the App Library once; the chip a person picks afterwards is kept', () => {
  expect(load({ version: 10, design: 'pixel', drawerStyle: 'all' }).drawerStyle).toBe('groups');
  expect(load({ version: 3, drawerStyle: 'library' }).drawerStyle).toBe('groups');
  expect(load({ version: 11, design: 'pixel', drawerStyle: 'all' }).drawerStyle).toBe('all');
  expect(load({ version: 11, design: 'pixel', drawerStyle: 'groups' }).drawerStyle).toBe('groups');
});

test('the theme lock screen is switched off for the native side, and a saved lock design is left in storage', () => {
  load({ version: 11, design: 'pixel', drawerStyle: 'all', lockScreen: true, lock: { style: 'dim' } });
  expect(mockFake.store.get('lockScreen')).toBe('off');
  expect(JSON.parse(mockFake.store.get('launcherSettings')!).lock).toEqual({ style: 'dim' });
});
