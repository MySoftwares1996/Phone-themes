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

import { inWords, timeParts, towardsWhite } from '../src/lockscreen/Clock';
import { CLOCKS, DEFAULT_LOOKS, LAYOUTS, loadLock, saveLock, sharePhoto } from '../src/lockscreen/config';
import { LockEditor } from '../src/lockscreen/LockEditor';
import { LockFace } from '../src/lockscreen/LockFace';
import { postedAt } from '../src/lockscreen/LockNotifications';
import { skyColours } from '../src/lockscreen/sky';
import { isNight } from '../src/lockscreen/night';

beforeEach(() => mockFake.store.clear());

test('each layout keeps its own look, and bad saved values fall back', () => {
  expect(loadLock()).toEqual({ layout: 'glance', looks: DEFAULT_LOOKS });
  saveLock({ layout: 'analog', looks: { ...DEFAULT_LOOKS, analog: { ...DEFAULT_LOOKS.analog, clock: 'mono', size: 5, colour: 'red' } } });
  const got = loadLock();
  expect(got.layout).toBe('analog');
  expect(got.looks.analog).toEqual({ ...DEFAULT_LOOKS.analog, clock: 'mono', size: 1 });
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
  await act(async () => void (tree = create(createElement(LockFace, { layout: 'corner', look: DEFAULT_LOOKS.corner }))));
  expect(JSON.stringify(tree.toJSON())).toContain('Ravi');
  // The message itself stays private on a locked phone.
  expect(JSON.stringify(tree.toJSON())).not.toContain('At 6?');
  act(() => tree.unmount());
  LauncherKit.hasNotificationAccess = () => false;
});

test('a notification can be cleared or opened, but not one Android keeps', async () => {
  const { LauncherKit } = jest.requireMock('../modules/launcher-kit');
  const dismiss = jest.fn(() => true);
  const open = jest.fn(() => true);
  Object.assign(LauncherKit, {
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 3,
    getNotifications: () => [
      { key: 'a', packageName: 'p', title: 'Ravi', text: '', postTime: 0 },
      { key: 'b', packageName: 'p', title: 'Player', text: '', postTime: 0, clearable: false },
    ],
    getNowPlaying: () => null,
    supportsNotificationActions: () => true,
    dismissNotification: dismiss,
    openNotification: open,
  });
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(createElement(LockFace, { layout: 'glance', look: { ...DEFAULT_LOOKS.glance, grouped: false } }))));
  const rows = tree.root.findAll((n) => typeof n.type === 'string' && !!n.props.accessibilityActions);
  expect(rows.map((r) => r.props.accessibilityActions.map((a: { name: string }) => a.name))).toEqual([['open', 'clear'], ['open']]);
  const run = (row: number, actionName: string) => act(() => void rows[row].props.onAccessibilityAction({ nativeEvent: { actionName } }));
  run(0, 'clear');
  run(1, 'open');
  // Clear all leaves the one Android keeps.
  dismiss.mockClear();
  act(() => tree.root.findAll((n) => n.props.accessibilityRole === 'button' && !!n.props.onPress && JSON.stringify(n.props.style ?? '').includes('"minHeight":40'))[0].props.onPress());
  expect(dismiss.mock.calls).toEqual([['a']]);
  expect(dismiss).toHaveBeenCalledWith('a');
  expect(open).toHaveBeenCalledWith('b');
  act(() => tree.unmount());
  Object.assign(LauncherKit, { hasNotificationAccess: () => false, supportsNotificationActions: undefined });
});

test('one app’s notifications make a pile that a tap opens', async () => {
  const { LauncherKit } = jest.requireMock('../modules/launcher-kit');
  Object.assign(LauncherKit, {
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 4,
    getNotifications: () => ['Asha', 'Ravi', 'Kiran'].map((title) => ({ key: title, packageName: 'p', title, text: '', postTime: 0 })),
    getNowPlaying: () => null,
  });
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(createElement(LockFace, { layout: 'glance', look: DEFAULT_LOOKS.glance }))));
  expect(JSON.stringify(tree.toJSON())).toContain('3 notifications');
  expect(JSON.stringify(tree.toJSON())).not.toContain('Ravi');
  act(() => tree.root.findAll((n) => n.props.accessibilityRole === 'button' && !!n.props.onPress && n.props.accessible === true)[0].props.onPress());
  expect(JSON.stringify(tree.toJSON())).toContain('Ravi');
  expect(JSON.stringify(tree.toJSON())).toContain('Show less');
  act(() => tree.unmount());
  LauncherKit.hasNotificationAccess = () => false;
});

test('the note shows, the sky follows the clock, and an older saved order gets the note above notifications', async () => {
  let tree!: ReturnType<typeof create>;
  const look = { ...DEFAULT_LOOKS.glance, noteOn: true, note: 'Take lunch box', sky: true, clock: 'ring' as const };
  await act(async () => void (tree = create(createElement(LockFace, { layout: 'glance', look }))));
  expect(JSON.stringify(tree.toJSON())).toContain('Take lunch box');
  expect(JSON.stringify(tree.toJSON())).toContain('of the day');
  act(() => tree.unmount());
  expect(skyColours(12)).not.toEqual(skyColours(23));
  expect(skyColours(12, 61)).not.toEqual(skyColours(12, 0));
  mockFake.store.set('lockScreen', JSON.stringify({ layout: 'glance', looks: { glance: { order: ['notifications', 'facts', 'music'] } } }));
  expect(loadLock().looks.glance.order).toEqual(['note', 'notifications', 'facts', 'music']);
});

test('every waiting notification is listed', async () => {
  const { LauncherKit } = jest.requireMock('../modules/launcher-kit');
  Object.assign(LauncherKit, {
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 2,
    getNotifications: () => Array.from({ length: 9 }, (_, i) => ({ key: `k${i}`, packageName: 'p', title: `Sender ${i}`, text: '', postTime: 0 })),
    getNowPlaying: () => null,
  });
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(createElement(LockFace, { layout: 'glance', look: { ...DEFAULT_LOOKS.glance, grouped: false } }))));
  for (let i = 0; i < 9; i++) expect(JSON.stringify(tree.toJSON())).toContain(`Sender ${i}`);
  act(() => tree.unmount());
  LauncherKit.hasNotificationAccess = () => false;
});

test.each(CLOCKS)('the %s clock draws', async (clock) => {
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(createElement(LockFace, { layout: 'glance', look: { ...DEFAULT_LOOKS.glance, clock } }))));
  expect(tree.toJSON()).toBeTruthy();
  act(() => tree.unmount());
});

test('the time in words, and a look saved before clock styles', () => {
  expect(inWords(new Date(2026, 0, 1, 20, 14))).toEqual(['eight', 'fourteen']);
  expect(inWords(new Date(2026, 0, 1, 0, 5))).toEqual(['twelve', 'oh five']);
  expect(inWords(new Date(2026, 0, 1, 13, 40))).toEqual(['one', 'forty']);
  mockFake.store.set('lockScreen', JSON.stringify({ layout: 'big', looks: { big: { font: 'serif' }, stacked: { font: 'thin' } } }));
  expect(loadLock().looks.big.clock).toBe('serif');
  expect(loadLock().looks.stacked.clock).toBe('stacked');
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
  await press('Serif');
  await press('Mono');
  await press('Undo');
  await press('Background');
  await press('Widgets');
  await press('Buttons');
  await press('Done');
  expect(onDone).toHaveBeenCalledWith({ ...DEFAULT_LOOKS.big, clock: 'serif' });
  act(() => tree.unmount());
});

test('a new picture replaces the old one everywhere it was used, and only there', () => {
  const config = { layout: 'big' as const, looks: { ...DEFAULT_LOOKS, analog: { ...DEFAULT_LOOKS.analog, photo: 'old' } } };
  const got = sharePhoto(config, 'new');
  expect(got.looks.analog.photo).toBe('new');
  expect(got.looks.big.photo).toBeNull();
});

test('the texture finish shades towards white, and secret notifications stay off the lock screen', async () => {
  expect(towardsWhite('#000000', 0.5)).toBe('#808080');
  expect(timeParts(new Date(2026, 0, 1, 8, 5), '24')).toEqual(['08', '05']);
  const { LauncherKit } = jest.requireMock('../modules/launcher-kit');
  Object.assign(LauncherKit, {
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 7,
    getNotifications: () => [{ key: 'k', packageName: 'p', title: 'Vault', text: '', postTime: 0, secret: true }],
    getNowPlaying: () => null,
  });
  let tree!: ReturnType<typeof create>;
  const look = { ...DEFAULT_LOOKS.glance, finish: 'texture' as const };
  await act(async () => void (tree = create(createElement(LockFace, { layout: 'glance', look }))));
  expect(JSON.stringify(tree.toJSON())).not.toContain('Vault');
  act(() => tree.unmount());
  LauncherKit.hasNotificationAccess = () => false;
});

test('widgets are added and removed, and the clock made bigger, in the editor', async () => {
  const onDone = jest.fn();
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(createElement(LockEditor, { layout: 'big', start: DEFAULT_LOOKS.big, onDone, onCancel: () => {} }));
  });
  const tap = (label: string) =>
    act(async () => {
      const found = tree.root.findAll(
        (n) => !!n.props.onPress && (n.props.accessibilityLabel === label || n.findAll((c) => c.props.children === label).length > 0),
      );
      await found[found.length - 1].props.onPress();
    });
  await tap('Bigger clock');
  await tap('Widgets');
  await tap('Remove Weather');
  await tap('Add Music');
  // Nothing is playing, yet the editor shows where Music will be.
  expect(JSON.stringify(tree.toJSON())).toContain('Appears here while a song plays');
  await tap('Done');
  expect(onDone).toHaveBeenCalledWith({ ...DEFAULT_LOOKS.big, size: 0.8, widgets: ['battery', 'event'], music: true });
  act(() => tree.unmount());
});

test('a notification from an earlier day says which day', () => {
  const now = new Date(2026, 11, 24, 9, 0);
  expect(postedAt(new Date(2026, 11, 24, 8, 0).getTime(), now)).not.toContain(',');
  expect(postedAt(new Date(2026, 11, 23, 8, 0).getTime(), now)).toContain('23');
});

test('night is from 10 in the evening to 6 in the morning', () => {
  expect([21, 22, 3, 5, 6, 12].map((h) => isNight(new Date(2026, 11, 24, h)))).toEqual([false, true, true, true, false, false]);
});
