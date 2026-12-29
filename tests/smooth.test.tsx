// How much is drawn again for one small thing: a finger on a button, the app drawer opening, a minute going by.
// Every needless redraw is time taken from the animation that is running just then.
import { act, create } from 'react-test-renderer';

import { shared as mockFake } from './helpers';

const mockApps = Array.from({ length: 60 }, (_, i) => ({ packageName: `com.example.app${i}`, label: `App ${i}` }));
const mockDrawn = { icons: 0, widgets: 0, music: 0 };
let mockNotes: object[] = [];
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
    getInstalledAppsAsync: async () => mockApps,
    getDefaultAppsAsync: async () => ({ phone: null, messages: null, browser: null, camera: null }),
    getPhoneStatus: () => ({ batteryLevel: 50, charging: false, darkTheme: true }),
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 1,
    getNotifications: () => mockNotes,
    getNowPlaying: () => {
      mockDrawn.music++;
      return null;
    },
    getNextEventAsync: async () => null,
    getLocationAsync: async () => null,
    getAppIconAsync: async () => 'data:image/png;base64,AA==',
    hasUsageAccess: () => true,
    getUsedApps: () => [],
  };
  return { LauncherKit: new Proxy(base, { get: (t, n: string) => (n in t ? t[n] : () => null) }) };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaInsetsContext: require('react').createContext(null),
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: (p: object) => <View {...p} />,
  };
});
// Asked once for each app icon that is drawn.
jest.mock('../src/rest', () => ({
  ...jest.requireActual('../src/rest'),
  useResting: () => {
    mockDrawn.icons++;
    return false;
  },
}));
jest.mock('../src/widgets/parts/weather', () => ({
  WeatherWidget: () => {
    mockDrawn.widgets++;
    return null;
  },
}));

import App from '../App';
import { Text } from 'react-native';
import { Press } from '../src/components/Press';
import { Now } from '../src/controlcenter/Now';
import { SoftPressable } from '../src/design/SoftPressable';

const layout = (width: number, height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
const reset = () => Object.assign(mockDrawn, { icons: 0, widgets: 0, music: 0 });

beforeEach(() => {
  jest.useFakeTimers();
  mockFake.store.clear();
  const rn = require('react-native');
  Object.defineProperty(rn.Platform, 'OS', { get: () => 'android' });
  rn.PermissionsAndroid.check = async () => true;
});
afterEach(() => jest.useRealTimers());

test('what is inside a button is not drawn again as it is measured and touched', () => {
  for (const Button of [SoftPressable, Press]) {
    let draws = 0;
    const Inside = () => {
      draws++;
      return <Text>x</Text>;
    };
    let tree!: ReturnType<typeof create>;
    act(() => void (tree = create(<Button onPress={() => {}}><Inside /></Button>)));
    const props = tree.root.findAll((n) => typeof n.props?.onPressIn === 'function' && n.type !== Button)[0].props;
    act(() => props.onLayout?.(layout(100, 40)));
    act(() => props.onPressIn?.({}));
    act(() => props.onPressOut?.({}));
    expect(draws).toBe(1);
    act(() => tree.unmount());
  }
});

test('the home screen stays as it is while the App Library opens and closes, and as a minute goes by', async () => {
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(<App />)));
  await act(async () => void (await jest.advanceTimersByTimeAsync(4000)));
  for (const n of tree.root.findAll((x) => typeof x.type === 'string' && typeof x.props?.onLayout === 'function')) await act(async () => n.props.onLayout(layout(400, 800)));
  const drawer = tree.root.findAll((n) => !!n.props?.controller && !!n.props.blurTarget)[0].props;
  // The first time also remembers that the swipe is known.
  await act(async () => drawer.controller.settle(true));
  await act(async () => drawer.controller.settle(false));
  await act(async () => void (await jest.advanceTimersByTimeAsync(1000)));
  reset();
  await act(async () => drawer.controller.settle(true));
  expect(mockDrawn.icons).toBe(0);
  expect(mockDrawn.widgets).toBeLessThanOrEqual(1);
  reset();
  await act(async () => drawer.controller.settle(false));
  await act(async () => void (await jest.advanceTimersByTimeAsync(1000)));
  expect(mockDrawn.icons).toBe(0);
  expect(mockDrawn.widgets).toBeLessThanOrEqual(1);
  reset();
  await act(async () => void (await jest.advanceTimersByTimeAsync(61_000)));
  expect(mockDrawn).toEqual({ icons: 0, widgets: 0, music: 0 });
  act(() => tree.unmount());
});

test('Notification Center asks what is playing once for the whole list, and only when it matters', async () => {
  const items = (clearable: boolean) =>
    Array.from({ length: 40 }, (_, i) => ({ key: `k${i}`, packageName: `com.example.app${i % 8}`, appName: `App ${i % 8}`, title: `T${i}`, text: 'words', postTime: Date.now() - i * 1000, clearable }));
  for (const [clearable, most] of [[true, 0], [false, 1]] as const) {
    let tree!: ReturnType<typeof create>;
    reset();
    await act(async () => void (tree = create(<Now items={items(clearable) as never} onOpened={() => {}} />)));
    expect(mockDrawn.music).toBeLessThanOrEqual(most);
    act(() => tree.unmount());
  }
});
