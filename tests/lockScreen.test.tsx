import { act, create } from 'react-test-renderer';
import { createElement } from 'react';

import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
    ...require('./helpers').shared.kit,
    getPhoneStatus: () => ({ batteryLevel: 50, charging: false }),
    getBudsBattery: () => -1,
    hasNotificationAccess: () => false,
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
  SafeAreaView: ({ children }: { children: unknown }) => children,
}));

import { DEFAULT_LOOKS, LAYOUTS, loadLock, saveLock, sharePhoto } from '../src/lockscreen/config';
import { LockEditor } from '../src/lockscreen/LockEditor';
import { LockFace } from '../src/lockscreen/LockFace';

beforeEach(() => mockFake.store.clear());

test('each layout keeps its own look, and bad saved values fall back', () => {
  expect(loadLock()).toEqual({ layout: 'glance', looks: DEFAULT_LOOKS });
  saveLock({ layout: 'analog', looks: { ...DEFAULT_LOOKS, analog: { ...DEFAULT_LOOKS.analog, font: 'mono', size: 5, colour: 'red' } } });
  const got = loadLock();
  expect(got.layout).toBe('analog');
  expect(got.looks.analog).toEqual({ ...DEFAULT_LOOKS.analog, font: 'mono', size: 1 });
  expect(got.looks.big).toEqual(DEFAULT_LOOKS.big);
});

test.each(LAYOUTS)('the %s layout draws', async (layout) => {
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(createElement(LockFace, { layout, look: DEFAULT_LOOKS[layout] }))));
  expect(tree.toJSON()).toBeTruthy();
  act(() => tree.unmount());
});

test('waiting notifications show their title and text', async () => {
  const { LauncherKit } = jest.requireMock('../modules/launcher-kit');
  Object.assign(LauncherKit, {
    hasNotificationAccess: () => true,
    getAppIconAsync: async () => '',
    getInstalledAppsAsync: async () => [],
    getNotificationsVersion: () => 1,
    getNotifications: () => [{ key: 'k', packageName: 'p', title: 'Ravi', text: 'At 6?', postTime: 0 }],
  });
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(createElement(LockFace, { layout: 'corner', look: { ...DEFAULT_LOOKS.corner, alerts: 'full' as const } }))));
  const shown = JSON.stringify(tree.toJSON());
  expect(shown).toContain('Ravi');
  expect(shown).toContain('At 6?');
  act(() => tree.unmount());
  LauncherKit.hasNotificationAccess = () => false;
});

test('Glass Glance keeps one card for each app and opens it on a tap', async () => {
  const { LauncherKit } = jest.requireMock('../modules/launcher-kit');
  const note = (key: string, title: string) => ({ key, packageName: 'p', title, text: '', postTime: 0 });
  Object.assign(LauncherKit, {
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 2,
    getNotifications: () => [note('a', 'Newest'), note('b', 'Older')],
    getNowPlaying: () => null,
  });
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(createElement(LockFace, { layout: 'glance', look: DEFAULT_LOOKS.glance }))));
  expect(JSON.stringify(tree.toJSON())).not.toContain('Older');
  act(() => tree.root.findAll((n) => n.props.accessibilityRole === 'button' && !!n.props.onPress && !n.props.disabled).at(-1)!.props.onPress());
  expect(JSON.stringify(tree.toJSON())).toContain('Older');
  act(() => tree.unmount());
  LauncherKit.hasNotificationAccess = () => false;
});

test('Done hands back what was changed in the editor', async () => {
  const onDone = jest.fn();
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(createElement(LockEditor, { layout: 'big', start: DEFAULT_LOOKS.big, onDone, onCancel: () => {} }));
  });
  const press = (label: string) =>
    act(() => {
      tree.root
        .findAll((n) => n.props.accessibilityRole === 'button' && !!n.props.onPress && n.findAll((c) => c.props.children === label).length > 0)[0]
        .props.onPress();
    });
  await press('Next');
  await press('Serif');
  await press('Mono');
  await press('Undo');
  await press('Next');
  await press('Next');
  await press('Next');
  await press('Done');
  expect(onDone).toHaveBeenCalledWith({ ...DEFAULT_LOOKS.big, font: 'serif' });
  act(() => tree.unmount());
});

test('a new picture replaces the old one everywhere it was used, and only there', () => {
  const config = { layout: 'big' as const, looks: { ...DEFAULT_LOOKS, analog: { ...DEFAULT_LOOKS.analog, photo: 'old' } } };
  const got = sharePhoto(config, 'new');
  expect(got.looks.analog.photo).toBe('new');
  expect(got.looks.big.photo).toBeNull();
});

test('a notification shows only the sender unless the owner asks for more', async () => {
  const { LauncherKit } = jest.requireMock('../modules/launcher-kit');
  Object.assign(LauncherKit, {
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 3,
    getNotifications: () => [{ key: 'k', packageName: 'p', title: 'Bank', text: 'OTP 4821', postTime: 0 }],
    getNowPlaying: () => null,
  });
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(createElement(LockFace, { layout: 'glance', look: DEFAULT_LOOKS.glance }))));
  const shown = JSON.stringify(tree.toJSON());
  expect(shown).toContain('Bank');
  expect(shown).not.toContain('4821');
  act(() => tree.unmount());
  LauncherKit.hasNotificationAccess = () => false;
});
