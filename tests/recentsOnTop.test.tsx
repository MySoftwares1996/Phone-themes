// The whole home screen: what comes in front of what, and what goes when something else comes.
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
    SafeAreaInsetsContext: require('react').createContext(null),
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: (p: object) => <View {...p} />,
  };
});

import App from '../App';
import { LauncherKit } from '../modules/launcher-kit';
import { HelpSheet } from '../src/components/HelpSheet';
import { useStepBack } from '../src/controlcenter/useStepBack';
import { requestWidgets } from '../src/widgets/widgetLayout';
import type { SheetController } from '../src/hooks/useHomeSheets';

let tree!: ReturnType<typeof create>;
beforeEach(async () => {
  jest.useFakeTimers();
  const rn = require('react-native');
  Object.defineProperty(rn.Platform, 'OS', { get: () => 'android' });
  rn.PermissionsAndroid.check = async () => true;
  mockFake.store.clear();
  await act(async () => void (tree = create(<App />)));
  await act(async () => void (await jest.advanceTimersByTimeAsync(100)));
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

test('an app added to the home screen from the App Library is seen there at once', async () => {
  const { ToastAndroid } = require('react-native');
  const said = jest.spyOn(ToastAndroid, 'show').mockImplementation(() => {});
  const drawer = tree.root.findAll((n) => n.props.controller && 'open' in n.props)[0].props as { controller: SheetController };
  const library = () => tree.root.findAll((n) => n.props.controller && 'open' in n.props)[0].props.open;
  /** Its icons a person can see: not behind the App Library, nor on another home screen. */
  const icons = () =>
    tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Two').filter((n) => {
      for (let up: typeof n | null = n; up; up = up.parent) if (up.props.importantForAccessibility === 'no-hide-descendants') return false;
      return true;
    }).length;
  const show = () => act(async () => drawer.controller.settle(true));
  // As the phone does once the home screen is drawn.
  await act(async () => tree.root.findAll((n) => typeof n.type === 'string' && !!n.props.onLayout).forEach((n) => n.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 359, height: 640 } } })));
  const before = icons();
  await show();
  expect(library()).toBe(true);
  await act(async () => requestWidgets({ kind: 'pin', packageName: 'two' }));
  await act(async () => void (await jest.advanceTimersByTimeAsync(1000)));
  expect(library()).toBe(false);
  expect(icons()).toBe(before + 1);
  // The icon in its place says enough.
  expect(said).not.toHaveBeenCalled();
  // Asked for again: it is there already, and it is shown.
  await show();
  await act(async () => requestWidgets({ kind: 'pin', packageName: 'two' }));
  expect(library()).toBe(false);
  expect(said).toHaveBeenCalledWith('Already on your home screen', expect.anything());
  said.mockRestore();
});

test('recent apps open in front of Settings, and asked for again they list what is open now', async () => {
  const phone = (LauncherKit as unknown as { listeners: Record<string, () => void> }).listeners;
  const settings = () => tree.root.findAllByType(HelpSheet)[0].props.visible;
  const opens = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === `Open ${label}` && !!n.props.onPress).length > 0;

  await act(async () => tree.root.findAll((n) => !!n.props?.onLongPress && n.props.importantForAccessibility === 'no')[0].props.onLongPress());
  expect(settings()).toBe(true);
  await act(async () => phone.onShowRecents());
  expect(settings()).toBe(false);
  expect([opens('One'), opens('Two')]).toEqual([true, false]);

  mockUsed = ['two', 'one'];
  await act(async () => phone.onShowRecents());
  expect(opens('Two')).toBe(true);
});

test('Back closes a centre that lies over the home screen at once, also after the app came to the front again', async () => {
  const { AppState, BackHandler } = require('react-native');
  const asked: (() => boolean)[] = [];
  const told: ((s: string) => void)[] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((...args: unknown[]) => {
    const fn = args[1] as () => boolean;
    asked.push(fn);
    return { remove: () => void asked.splice(asked.indexOf(fn), 1) };
  });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((...args: unknown[]) => {
    const fn = args[1] as (s: string) => void;
    told.push(fn);
    return { remove: () => void told.splice(told.indexOf(fn), 1) };
  });
  // The phone asks the one added last first.
  const back = () => [...asked].reverse().some((fn) => fn());
  act(() => tree.unmount());
  await act(async () => void (tree = create(<App />)));
  const closed = jest.fn();
  const Centre = () => (useStepBack(true, closed), null);
  let centre!: ReturnType<typeof create>;
  act(() => void (centre = create(<Centre />)));
  await act(async () => [...told].forEach((fn) => fn('active')));
  expect(back()).toBe(true);
  expect(closed).toHaveBeenCalledTimes(1);
  // Gone again: Back is the home screen's, which stays.
  act(() => centre.unmount());
  let kept = false;
  act(() => void (kept = back()));
  expect(kept).toBe(true);
  expect(closed).toHaveBeenCalledTimes(1);
  jest.restoreAllMocks();
});
