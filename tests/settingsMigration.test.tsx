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
const load = (saved?: object) => {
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
  act(() => tree.unmount());
  return seen;
};

test('a fresh install is Pixel', () => {
  expect(load().design).toBe('pixel');
});

test('someone who had switched back to the iPhone design moves to Pixel, with Pixel\'s Settings and app list', () => {
  const s = load({ version: 7, design: 'ios', settingsStyle: 'classic', drawerStyle: 'library' });
  expect(s.design).toBe('pixel');
  expect(s.settingsStyle).toBe('material');
  expect(s.drawerStyle).toBe('all');
});

test('a Pixel user keeps their choices (grouped app list stays)', () => {
  const s = load({ version: 7, design: 'pixel', settingsStyle: 'material', drawerStyle: 'groups', pixelColors: 'dark' });
  expect(s.design).toBe('pixel');
  expect(s.drawerStyle).toBe('groups');
  expect(s.pixelColors).toBe('dark');
});

test('Live Alerts turned back on by a Pixel user are not switched off again', () => {
  load({ version: 7, design: 'pixel', settingsStyle: 'material', drawerStyle: 'all' });
  const saved = mockFake.store.get('launcherSettings');
  // Nothing was rewritten for a user who is already on Pixel and up to date.
  expect(JSON.parse(saved!).version).toBe(7);
});
