// One test for each fault found in the audit, so that none can come back unnoticed.
import { act, create } from 'react-test-renderer';

import { shared as mockFake } from './helpers';

const mockRole = jest.fn(async () => false);
const mockOpenNote = jest.fn((_key: string) => true);
const mockUnlock = jest.fn();
const mockToast = jest.fn();
let mockEvent: unknown = null;
let mockLockService = false;

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const base: Record<string, unknown> = {
    ...shared.kit,
    isDefaultLauncher: () => false,
    requestDefaultLauncherAsync: () => mockRole(),
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 1,
    getNotifications: () => [{ key: 'note-1', packageName: 'p', title: 'Ravi', text: 'At 6?', postTime: Date.now() }],
    getNowPlaying: () => null,
    getPhoneStatus: () => ({ batteryLevel: 50, charging: false, darkTheme: true }),
    getBudsBattery: () => -1,
    getInstalledAppsAsync: async () => [{ packageName: 'p', label: 'Chat' }],
    getDefaultAppsAsync: async () => ({ phone: null, messages: null, browser: null, camera: null }),
    getNextEventAsync: async () => mockEvent,
    getLocationAsync: async () => null,
    getAppIconAsync: async () => '',
    openNotification: (key: string) => mockOpenNote(key),
    unlockLockScreen: () => mockUnlock(),
    supportsNotificationActions: () => true,
    supportsLockScreen: () => true,
    supportsChargingAnimation: () => true,
    isLockServiceOn: () => mockLockService,
    isIgnoringBatteryOptimizations: () => true,
    launchProfileApp: () => {
      throw new Error('paused');
    },
    haptic: () => true,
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
import { ConfirmDialog } from '../src/components/ConfirmDialog';
import { openApp } from '../src/components/InstalledAppIcon';
import { readChecks } from '../src/components/help/setupCheck';
import { closeConfirm } from '../src/confirm';
import { DEFAULT_LOCK, loadLock, saveLock } from '../src/lockscreen/config';
import { eventWhen } from '../src/lockscreen/eventWhen';
import { LockScreen } from '../src/lockscreen/LockScreen';
import { applyTheme, undoTheme } from '../src/settings/themes';
import { WidgetsPage } from '../src/widgets/WidgetsPage';
import { WidgetView } from '../src/widgets/widgets';

type Tree = ReturnType<typeof create>;
const trees: Tree[] = [];
const text = (tree: Tree) =>
  tree.root
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => [n.props.children].flat(9).filter((c) => typeof c === 'string' || typeof c === 'number').join(''))
    .join(' / ');
const flush = async (ms = 100) => {
  await act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
};
async function draw(element: React.ReactElement) {
  let tree!: Tree;
  await act(async () => void (tree = create(element)));
  trees.push(tree);
  await flush();
  return tree;
}
const find = (tree: Tree, label: string) => tree.root.findAll((n) => !!n.props?.onPress && n.props.accessibilityLabel === label)[0];
const press = async (tree: Tree, label: string) => {
  const node = find(tree, label);
  if (!node) throw new Error(`no button "${label}"`);
  await act(async () => void node.props.onPress());
};
const lay = async (tree: Tree) => {
  const page = tree.root.findAll((n) => !!n.props?.onLayout)[0];
  await act(async () => void page.props.onLayout({ nativeEvent: { layout: { width: 360, height: 600 } } }));
};

beforeAll(() => {
  const rn = require('react-native');
  Object.defineProperty(rn.Platform, 'OS', { get: () => 'android' });
  rn.ToastAndroid.show = mockToast;
  rn.PermissionsAndroid.check = async () => true;
  Object.defineProperty(rn.AppState, 'currentState', { get: () => 'active', configurable: true });
});
beforeEach(() => {
  mockFake.store.clear();
  jest.clearAllMocks();
  mockEvent = null;
  mockLockService = false;
  jest.useFakeTimers({ now: new Date(2026, 11, 24, 12, 0) });
});
afterEach(() => {
  act(() => closeConfirm());
  trees.splice(0).forEach((t) => act(() => t.unmount()));
  jest.useRealTimers();
});

const hold = async (tree: Tree) => {
  await act(async () => void tree.root.findAll((n) => !!n.props?.onLongPress && n.props.accessibilityLabel !== 'Open Settings')[0].props.onLongPress());
};
const notesPage = async (note: string) => {
  mockFake.store.set('homeWidgets', JSON.stringify([{ id: 'n1', type: 'notes', size: 'medium' }]));
  mockFake.store.set('note:n1', JSON.stringify(note));
  const tree = await draw(
    <>
      <WidgetsPage apps={[]} active onOpenSettings={() => {}} />
      <ConfirmDialog />
    </>,
  );
  await lay(tree);
  await hold(tree);
  return tree;
};

test('PT-01: removing a widget with a note asks first, and Cancel keeps it', async () => {
  const tree = await notesPage('milk');
  await press(tree, 'Remove widget');
  expect(mockFake.store.get('note:n1')).toBe('"milk"');
  await press(tree, 'Cancel');
  expect(mockFake.store.get('note:n1')).toBe('"milk"');
  await hold(tree);
  await press(tree, 'Remove widget');
  await press(tree, 'Remove');
  expect(mockFake.store.get('homeWidgets')).toBe('[]');
  // Kept while Undo is offered, then gone.
  expect(mockFake.store.get('note:n1')).toBe('"milk"');
  await act(async () => void jest.advanceTimersByTime(6000));
  expect(mockFake.store.get('note:n1')).toBe('');
});

test('Undo brings a removed widget and its note back', async () => {
  const tree = await notesPage('milk');
  await press(tree, 'Remove widget');
  await press(tree, 'Remove');
  await press(tree, 'Undo remove');
  await act(async () => void jest.advanceTimersByTime(6000));
  expect(JSON.parse(mockFake.store.get('homeWidgets')!)).toMatchObject([{ id: 'n1', type: 'notes' }]);
  expect(mockFake.store.get('note:n1')).toBe('"milk"');
});

test('PT-01: an empty widget goes at once', async () => {
  const tree = await notesPage('   ');
  await press(tree, 'Remove widget');
  expect(mockFake.store.get('homeWidgets')).toBe('[]');
});

test('PT-03: the next event says which day it is', () => {
  const now = new Date(2026, 11, 24, 12, 0);
  const at = (day: number) => new Date(2026, 11, day, 10, 0).getTime();
  expect(eventWhen({ begin: at(24), allDay: false }, now).line).toMatch(/^Next 10:00/);
  expect(eventWhen({ begin: at(25), allDay: false }, now).line).toMatch(/^Tomorrow 10:00/);
  expect(eventWhen({ begin: at(26), allDay: false }, now).line).toMatch(/^Sat 10:00/);
  expect(eventWhen({ begin: at(31), allDay: false }, now).line).toMatch(/^Thu 31 10:00/);
  expect(eventWhen({ begin: Date.UTC(2026, 11, 24), allDay: true }, now).line).toBe('All day today');
  expect(eventWhen({ begin: Date.UTC(2026, 11, 26), allDay: true }, now).line).toBe('Sat, all day');
});

test('PT-03: the lock screen shows the day of an event that is not today', async () => {
  mockEvent = { title: 'Dentist', allDay: false, begin: new Date(2026, 11, 26, 10, 0).getTime(), end: new Date(2026, 11, 26, 11, 0).getTime() };
  const tree = await draw(<LockScreen config={{ ...DEFAULT_LOCK, info: 'event', widgets: ['event'] }} />);
  expect(text(tree)).toContain('Sat 10:00');
  expect(text(tree)).not.toContain('Next 10:00');
});

test.each([
  [true, 0],
  [false, 1],
])('PT-04: home-app question after "Not allowed" = %s is asked %s times', async (dismissed, times) => {
  mockFake.store.set('launcherSettings', JSON.stringify({ version: 13, systemIcons: true, homeCardDismissed: dismissed }));
  await draw(<App />);
  await flush(3000);
  expect(mockRole).toHaveBeenCalledTimes(times);
});

test('PT-05: an old weather reading says how old it is, and drops the hours gone by', async () => {
  const at = Date.now() - 48 * 3600_000;
  const hours = [0, 1, 2].map((i) => ({ hour: 12 + i, temp: 11, code: 0, day: true }));
  for (const key of ['weatherCache:c', 'weatherCache:f']) {
    mockFake.store.set(key, JSON.stringify({ place: 'Town', temp: 11, high: 20, low: 9, code: 0, at, day: true, hours }));
  }
  const tree = await draw(<WidgetView widget={{ id: 'w', type: 'weather', size: 'medium' }} width={340} height={160} active apps={[]} />);
  expect(text(tree)).toContain('Updated 2 days ago');
  expect(text(tree)).not.toContain('Now');
});

test('PT-06: tapping a lock screen notification opens it', async () => {
  const tree = await draw(<LockScreen config={{ ...DEFAULT_LOCK, privacy: 'show', notes: 'list' }} />);
  await press(tree, 'Chat: Ravi');
  expect(mockOpenNote).toHaveBeenCalledWith('note-1');
  // Android's side unlocks before it opens: asking twice would show the prompt twice.
  expect(mockUnlock).not.toHaveBeenCalled();
});

test('PT-06: a notification that can no longer be opened still unlocks', async () => {
  mockOpenNote.mockReturnValueOnce(false);
  const tree = await draw(<LockScreen config={{ ...DEFAULT_LOCK, notes: 'stack' }} />);
  await press(tree, 'Chat, 1 notification');
  expect(mockUnlock).toHaveBeenCalledTimes(1);
});

test('PT-08: after two themes in a row, Undo brings back the photo', () => {
  saveLock(DEFAULT_LOCK);
  let state = { theme: 'original' as const, iconShape: 'system' as const, wallpaper: 'photo', photo: 'file://mine' };
  const update = (patch: object) => void (state = { ...state, ...patch });
  applyTheme('forest', state, update);
  // The theme's own wallpaper is up; the photo is kept for later.
  expect(state).toMatchObject({ theme: 'forest', wallpaper: '', photo: 'file://mine' });
  applyTheme('sunset', state, update);
  undoTheme(update);
  expect(state).toMatchObject({ theme: 'original', wallpaper: 'photo', photo: 'file://mine' });
});

test('PT-08: a change made between two themes is what Undo returns to', () => {
  let state = { theme: 'original' as const, iconShape: 'system' as const, wallpaper: '', photo: '' };
  const update = (patch: object) => void (state = { ...state, ...patch });
  applyTheme('forest', state, update);
  saveLock({ ...loadLock(), clockSize: 100 });
  applyTheme('sunset', state, update);
  undoTheme(update);
  expect(state.theme).toBe('forest');
  expect(loadLock().clockSize).toBe(100);
});

test('PT-09: an icon row whose apps are all gone takes no space until editing', async () => {
  mockFake.store.set('homeWidgets', JSON.stringify([{ id: 's1', type: 'shortcuts', size: 'medium', apps: ['gone.one'] }]));
  const tree = await draw(<WidgetsPage apps={[{ packageName: 'p', label: 'Chat' }]} active onOpenSettings={() => {}} />);
  await lay(tree);
  const rows = () => tree.root.findAll((n) => typeof n.type === 'string' && [n.props.style].flat(9).some((s) => s?.height === 92));
  expect(rows()).toHaveLength(0);
  expect(mockFake.store.get('homeWidgets')).toContain('gone.one');
});

test('PT-10: an app that cannot open says so', () => {
  openApp('work.app@10');
  expect(mockToast.mock.calls[0]?.[0]).toBe('Could not open this app');
});

test('PT-11: a lock screen switched off is not counted as a fault', () => {
  const faults = () => readChecks().filter((c) => !c.ok && !c.optional).map((c) => c.title);
  for (const off of ['topSwipe', 'statusBar', 'chargingAnimationOn']) mockFake.store.set(off, 'off');
  expect(faults()).toEqual(['Home app']);
  mockFake.store.set('chargingAnimationOn', 'on');
  expect(faults()).toEqual(['Home app', 'Accessibility']);
});

test('PT-13: a weight entry is deleted only after "Delete"', async () => {
  mockFake.store.set('weightLog', JSON.stringify([{ day: '2026-12-20', kg: 70 }]));
  const tree = await draw(
    <>
      <WidgetView widget={{ id: 'k', type: 'weight', size: 'medium' }} width={340} height={160} active apps={[]} />
      <ConfirmDialog />
    </>,
  );
  await act(async () => void tree.root.findAll((n) => !!n.props?.onPress && /^Weight /.test(n.props.label ?? ''))[0].props.onPress());
  await press(tree, 'Delete 2026-12-20');
  expect(mockFake.store.get('weightLog')).toContain('70');
  await press(tree, 'Delete');
  expect(mockFake.store.get('weightLog')).toBe('[]');
});

test('PT-15: the world clock shows the cities picked', async () => {
  mockFake.store.set('worldCities', JSON.stringify(['Asia/Kolkata', 'Europe/London']));
  const tree = await draw(<WidgetView widget={{ id: 'c', type: 'worldclock', size: 'medium' }} width={340} height={160} active apps={[]} />);
  expect(text(tree)).toContain('India');
  expect(text(tree)).not.toContain('Tokyo');
});
