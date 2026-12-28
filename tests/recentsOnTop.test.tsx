// Recent apps asked for from anywhere: always in front, always today's list.
import { act, create } from 'react-test-renderer';

import { shared as mockFake } from './helpers';

let mockUsed = ['one'];
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const listeners: Record<string, () => void> = {};
  const base: Record<string, unknown> = {
    listeners,
    ...shared.kit,
    addListener: (name: string, fn: () => void) => {
      listeners[name] = fn;
      return { remove: () => {} };
    },
    getInstalledAppsAsync: async () => [
      { packageName: 'one', label: 'One' },
      { packageName: 'two', label: 'Two' },
    ],
    getDefaultAppsAsync: async () => ({ phone: null, messages: null, browser: null, camera: null }),
    getPhoneStatus: () => ({ batteryLevel: 50, charging: false, darkTheme: true }),
    getNotifications: () => [],
    getNextEventAsync: async () => null,
    getLocationAsync: async () => null,
    getAppIconAsync: async () => '',
    hasUsageAccess: () => true,
    getUsedApps: () => mockUsed.map((packageName, i) => ({ packageName, at: 1000 - i })),
  };
  return { LauncherKit: new Proxy(base, { get: (t, n: string) => (n in t ? t[n] : () => null) }) };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: (p: object) => <View {...p} />,
  };
});

import App from '../App';
import { LauncherKit } from '../modules/launcher-kit';
import { HelpSheet } from '../src/components/HelpSheet';
import { Recents } from '../src/components/Recents';

test('recent apps open in front of Settings, and asked for again they list what is open now', async () => {
  jest.useFakeTimers();
  const rn = require('react-native');
  Object.defineProperty(rn.Platform, 'OS', { get: () => 'android' });
  rn.PermissionsAndroid.check = async () => true;
  mockFake.store.clear();
  const phone = (LauncherKit as unknown as { listeners: Record<string, () => void> }).listeners;
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(<App />)));
  await act(async () => void (await jest.advanceTimersByTimeAsync(100)));
  const settings = () => tree.root.findAllByType(HelpSheet)[0].props.visible;
  const opens = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === `Open ${label}` && !!n.props.onPress).length > 0;

  await act(async () => tree.root.findAll((n) => !!n.props?.onLongPress && n.props.importantForAccessibility === 'no')[0].props.onLongPress());
  expect(settings()).toBe(true);
  await act(async () => phone.onShowRecents());
  expect(tree.root.findAllByType(Recents)).toHaveLength(1);
  expect(settings()).toBe(false);
  expect([opens('One'), opens('Two')]).toEqual([true, false]);

  mockUsed = ['two', 'one'];
  await act(async () => phone.onShowRecents());
  expect(opens('Two')).toBe(true);
  act(() => tree.unmount());
  jest.useRealTimers();
});
