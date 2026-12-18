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

test('a fresh install starts on the All apps list', () => {
  expect(load().drawerStyle).toBe('all');
});

test('someone who had switched back to the iPhone design moves to Pixel, with the plain All apps list', () => {
  const s = load({ version: 7, design: 'ios', drawerStyle: 'library' });
  expect(s.drawerStyle).toBe('all');
});

test('a Pixel user keeps their choices (grouped app list stays)', () => {
  const s = load({ version: 7, design: 'pixel', drawerStyle: 'groups', pixelColors: 'dark' });
  expect(s.drawerStyle).toBe('groups');
  expect(s.pixelColors).toBe('dark');
});

test('settings of a Pixel user who is up to date are not rewritten', () => {
  load({ version: 9, design: 'pixel', drawerStyle: 'all' });
  expect(JSON.parse(mockFake.store.get('launcherSettings')!).version).toBe(9);
});

test("Android's own status bar everywhere, once: the launcher's row is switched off, and a later choice sticks", () => {
  const old = load({ version: 8, design: 'pixel', homeStatusBar: true, panelStatusBar: true, statusEverywhere: true });
  expect(old.homeStatusBar).toBe(false);
  expect(old.panelStatusBar).toBe(false);
  expect(old.statusEverywhere).toBe(false);
  const later = load({ version: 9, design: 'pixel', homeStatusBar: true });
  expect(later.homeStatusBar).toBe(true);
});

test('the old Live Alert capsule is switched off once, whatever was saved', () => {
  load({ version: 7, design: 'pixel', drawerStyle: 'all' });
  expect(JSON.parse(mockFake.store.get('liveAlerts')!)).toEqual({ enabled: false });
  // A phone that had it on with other choices saved:
  load(
    { version: 7, design: 'pixel', drawerStyle: 'all' },
    { liveAlerts: JSON.stringify({ enabled: true, tap: 'card', off: ['a.b'] }) },
  );
  expect(JSON.parse(mockFake.store.get('liveAlerts')!)).toEqual({ enabled: false });
});

test('the App Library choice becomes the All apps list, on any version', () => {
  expect(load({ version: 8, design: 'pixel', drawerStyle: 'library' }).drawerStyle).toBe('all');
  expect(load({ version: 3, drawerStyle: 'library' }).drawerStyle).toBe('all');
});
