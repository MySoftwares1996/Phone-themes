/** The faults the owner's pictures of 29 December 2026 showed, each with a test that it stays away. */
import { createElement } from 'react';
import { Animated, AppState, PermissionsAndroid, Platform, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestInstance } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Path } from 'react-native-svg';

import { shared as mockFake } from './helpers';

let mockNotes: object[] = [];
let mockTop = 40;
let mockBattery = { batteryLevel: 50, charging: false };
jest.mock('expo', () => {
  const expo = jest.requireActual('expo');
  return { ...expo, requireOptionalNativeModule: (name: string) => (name === 'ExponentFileSystem' ? null : expo.requireOptionalNativeModule(name)) };
});
jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
    ...require('./helpers').shared.kit,
    getPhoneStatus: () => mockBattery,
    getBudsBattery: () => -1,
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 1,
    getNotifications: () => mockNotes,
    getInstalledAppsAsync: async () => [],
    getAppIconAsync: async () => '',
    getNowPlaying: () => null,
    getNextEventAsync: async () => null,
    getLocationAsync: jest.fn(async () => ({ latitude: 17.7, longitude: 83.2, place: 'Visakhapatnam' })),
    supportsNotificationActions: () => true,
    getStepsToday: () => 4210,
    getContactsAsync: async () => [],
    getRecentCallsAsync: async () => [],
    haptic: () => true,
    statusBarHeight: () => 40,
    isLockServiceOn: () => true,
    unlockLockScreen: jest.fn(),
  },
}));
jest.mock('react-native-safe-area-context', () => {
  const { createContext, useContext } = require('react');
  const SafeAreaInsetsContext = createContext(null);
  return {
    SafeAreaInsetsContext,
    useSafeAreaInsets: () => useContext(SafeAreaInsetsContext) ?? { top: mockTop, bottom: 0, left: 0, right: 0 },
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
  };
});

import { Ionicons } from '@expo/vector-icons';
import { LauncherKit } from '../modules/launcher-kit';
import { BarWords } from '../src/design/BarWords';
import { Clear, SafeArea } from '../src/design/SafeArea';
import { BUTTONS, DEFAULT_LOCK, type LockConfig } from '../src/lockscreen/config';
import { LockScreen } from '../src/lockscreen/LockScreen';
import { RoundDigits } from '../src/lockscreen/RoundDigits';
import { Crossing, SwipeHint } from '../src/lockscreen/SwipeHint';
import { setThemeMode } from '../src/pixel/scheme';
import { LOW, padOf } from '../src/widgets/parts/shared';
import { WidgetView } from '../src/widgets/widgets';
import { heightFactor, requestWidgets, WIDGET_INFO, WIDGET_TYPES } from '../src/widgets/widgetLayout';
import { WidgetsPage } from '../src/widgets/WidgetsPage';

type Tree = ReturnType<typeof create>;
let tree: Tree | undefined;
const os = Platform.OS;
beforeEach(() => {
  jest.useFakeTimers();
  mockFake.store.clear();
  mockNotes = [];
  mockTop = 40;
  mockBattery = { batteryLevel: 50, charging: false };
  Object.defineProperty(Platform, 'OS', { get: () => 'android', configurable: true });
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });
  jest.useRealTimers();
});
const draw = async (element: Parameters<typeof create>[0]) => {
  await act(async () => void (tree = create(element)));
  await act(async () => void jest.advanceTimersByTime(50));
  return tree!;
};
const words = (t: Tree) => JSON.stringify(t.toJSON());
/** Whether these very words are written somewhere. */
const written = (t: Tree, text: string) => t.root.findAll((n) => typeof n.type === 'string' && [n.props.children].flat().join('') === text).length > 0;
const inside = (n: ReactTestInstance, style: object) => ({ ...StyleSheet.flatten(n.props.style), ...style });

// ---------- The lock screen's clock ----------

/** How far a drawn line goes to the left and to the right. */
function reach(d: string) {
  let x = 0;
  let y = 0;
  let last: [number, number] | null = null;
  const xs: number[] = [];
  const curve = (a: number[]) => {
    const [x1, y1, x2, y2, x3, y3] = a;
    void y1;
    for (let t = 0; t <= 1; t += 0.02) xs.push((1 - t) ** 3 * x + 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3 * x3);
    last = [x2, y2];
    [x, y] = [x3, y3];
  };
  for (const [, op, rest] of d.matchAll(/([MLCSHVZ])([^MLCSHVZ]*)/g)) {
    const n = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    if (op === 'M' || op === 'L') for (let i = 0; i < n.length; i += 2) [x, y] = [n[i], n[i + 1]];
    else if (op === 'H') x = n[0];
    else if (op === 'V') y = n[0];
    else if (op === 'C') for (let i = 0; i < n.length; i += 6) curve(n.slice(i, i + 6));
    else if (op === 'S') for (let i = 0; i < n.length; i += 4) curve([last ? 2 * x - last[0] : x, last ? 2 * y - last[1] : y, ...n.slice(i, i + 4)]);
    if (op !== 'C' && op !== 'S') last = null;
    xs.push(x);
  }
  return [Math.min(...xs), Math.max(...xs)];
}

test.each(['9:31', '11:11', '10:48', '4:02', '12:57', '8:36'])('the figures of %s stand the same way apart, and in the middle', async (time) => {
  const t = await draw(<RoundDigits text={time} height={100} maxWidth={320} color="#FFFFFF" clarity={0.5} />);
  // Drawn more than once (the glass, the rim): the first set of figures is enough.
  const digits = [...time].filter((c) => c !== ':').length;
  const figures = t.root.findAllByType(Path).slice(0, digits).map((p) => {
    const [from, to] = reach(p.props.d as string);
    return [p.props.x + from - 8.5, p.props.x + to + 8.5];
  });
  const svg = t.root.findAll((n) => typeof n.props.viewBox === 'string')[0];
  const [left, , wide] = (svg.props.viewBox as string).split(' ').map(Number);
  const colon = time.indexOf(':');
  figures.slice(1).forEach(([from], i) => {
    // Across the colon there is room for it and a space on either side.
    const apart = from - figures[i][1] - (i + 1 === colon ? 18 + 15 : 0);
    expect(Math.abs(apart - 15)).toBeLessThan(1.6);
  });
  expect(Math.abs(figures[0][0] - left - (left + wide - figures.at(-1)![1]))).toBeLessThan(1.6);
});

// ---------- The lock screen's notifications ----------

const note = (key: string, app: string) => ({ key, packageName: app, appName: app, title: `From ${app}`, text: 'Hello', postTime: Date.now(), clearable: true, category: null, actions: [] });
const lock = (change: Partial<LockConfig> = {}): LockConfig => ({ ...DEFAULT_LOCK, notes: 'list', privacy: 'show', ...change });
/** Tells the list how tall it and each card is, as the phone does once it is drawn. */
const measure = async (t: Tree, view: number, card: number) => {
  const list = t.root.findAll((n) => typeof n.props.onContentSizeChange === 'function' && 'snapToOffsets' in n.props)[0];
  const cards = t.root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function' && ['auto', 'none'].includes(n.props.pointerEvents) && StyleSheet.flatten(n.props.style)?.opacity !== undefined);
  await act(async () => {
    list.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 330, height: view } } });
    list.props.onContentSizeChange(330, cards.length * (card + 10));
    cards.forEach((c, i) => c.props.onLayout({ nativeEvent: { layout: { x: 0, y: i * (card + 10), width: 330, height: card } } }));
  });
  return { list, cards };
};

test('notifications there is no room for are counted at the foot, without a scroll bar', async () => {
  mockNotes = ['a', 'b', 'c', 'd', 'e'].map((app) => note(app, `app.${app}`));
  const t = await draw(createElement(LockScreen, { config: lock() }));
  const { list, cards } = await measure(t, 240, 70);
  expect(cards).toHaveLength(5);
  expect(list.props.showsVerticalScrollIndicator).toBe(false);
  // Three whole cards fit into 240; the other two wait below.
  expect(t.root.findAll((n) => n.props.accessibilityLabel === '2 more notifications. Show them').length).toBeGreaterThan(0);
  await measure(t, 500, 70);
  expect(words(t)).not.toContain('Show them');
});

test('"Swipe up to unlock" is there every time, also with notifications that wait and with the round buttons', async () => {
  mockFake.store.set('lockHintCount', '99');
  mockNotes = ['a', 'b', 'c', 'd', 'e'].map((app) => note(app, `app.${app}`));
  const t = await draw(createElement(LockScreen, { config: lock({ left: 'torch', right: 'camera' }) }));
  await measure(t, 240, 70);
  expect(words(t)).toContain('Swipe up to unlock');
  expect(words(t)).toContain('Show them');
});

test('"Swipe up to unlock" lies over the two round buttons and leaves them their touches', async () => {
  const t = await draw(createElement(LockScreen, { config: lock({ left: 'torch', right: 'camera' }) }));
  const path = (n: ReactTestInstance | null): ReactTestInstance[] => (n ? [n, ...path(n.parent)] : []);
  const hosts = t.root.findAll((n) => typeof n.type === 'string');
  const hint = hosts.find((n) => n.props.children === 'Swipe up to unlock')!;
  const button = hosts.find((n) => n.props.accessibilityLabel === BUTTONS.find((b) => b.id === 'torch')!.label)!;
  // The outermost view that holds only the words is as wide as the screen: Android gives it every touch on it, unless it wants none.
  const both = new Set(path(button));
  const own = path(hint).filter((n) => typeof n.type === 'string' && !both.has(n));
  expect(StyleSheet.flatten(own.at(-1)!.props.style)).toMatchObject({ position: 'absolute', left: 0, right: 0 });
  expect(own.at(-1)!.props.pointerEvents).toBe('none');
});

test('the arrows over "Swipe up to unlock" begin at the beginning each time the screen is woken', async () => {
  const moves = Animated as unknown as Record<'loop' | 'timing', unknown>;
  const own = { listen: AppState.addEventListener, loop: Animated.loop, timing: Animated.timing };
  const told = new Set<(state: string) => void>();
  const begins: number[] = [];
  let turn: (Animated.Value & { __getValue(): number }) | undefined;
  AppState.addEventListener = ((_: string, tell: (state: string) => void) => (told.add(tell), { remove: () => told.delete(tell) })) as never;
  moves.timing = (value: typeof turn, config: Animated.TimingAnimationConfig) => ((turn = value), own.timing(value!, config));
  moves.loop = () => ({ start: () => begins.push(turn!.__getValue()), stop: () => turn!.setValue(0.4), reset: () => {} });
  try {
    await draw(createElement(SwipeHint, { lift: new Animated.Value(0), crossing: new Crossing(), still: false }));
    const say = (state: string) => act(async () => told.forEach((tell) => tell(state)));
    await say('background');
    await say('active');
    // Android goes back to where a loop began after every round: in the middle of the way the arrows would jump each time.
    expect(begins).toEqual([0, 0]);
  } finally {
    AppState.addEventListener = own.listen;
    moves.timing = own.timing;
    moves.loop = own.loop;
  }
});

test('"Darker cards" makes the notifications darker too', async () => {
  mockNotes = [note('a', 'app.a')];
  const plain = words(await draw(createElement(LockScreen, { config: lock({ shade: false }) })));
  act(() => tree!.unmount());
  const dark = words(await draw(createElement(LockScreen, { config: lock({ shade: true }) })));
  expect(dark).not.toBe(plain);
});

// ---------- Widgets ----------

const at = (type: (typeof WIDGET_TYPES)[number], size: 'small' | 'medium' | 'large', unit: number) => {
  const width = size === 'small' ? unit : unit * 2 + 12;
  return createElement(WidgetView, { widget: { id: 'w1', type, size }, width, height: unit * heightFactor(type, size), active: true, apps: [] });
};

test('a low battery widget puts its words beside the ring, where they fit', async () => {
  mockFake.store.set('batteryDrain', JSON.stringify({ level: 82, at: Date.now() - 3 * 3600_000 }));
  // The size it has in the Widgets page on the owner's phone.
  const t = await draw(at('battery', 'small', 129.5));
  expect(129.5 * heightFactor('battery', 'small')).toBeLessThan(LOW);
  expect(written(t, '5 h left')).toBe(true);
  expect(written(t, 'About 5 h left')).toBe(false);
  const card = t.root.findAll((n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.flexDirection === 'row' && StyleSheet.flatten(n.props.style)?.padding !== undefined);
  expect(card.length).toBeGreaterThan(0);
  act(() => tree!.unmount());
  expect(written(await draw(at('battery', 'small', 157.5)), 'About 5 h left')).toBe(true);
});

test('a full battery shows no charging sign, though the charger is still in', async () => {
  const signs = (t: Tree) => t.root.findAllByType(Ionicons).map((i) => i.props.name as string);
  const lockIt = () => createElement(LockScreen, { config: lock({ widgets: ['battery'], glance: true }) });
  mockBattery = { batteryLevel: 99, charging: true };
  let t = await draw(at('battery', 'small', 157.5));
  expect(signs(t)).toContain('flash');
  expect(written(t, 'Charging')).toBe(true);
  act(() => tree!.unmount());
  t = await draw(lockIt());
  expect(words(t)).toContain('⚡ Charging · 99%');
  expect(words(t)).toContain('Battery 99%. Charging');
  act(() => tree!.unmount());

  mockBattery = { batteryLevel: 100, charging: true };
  t = await draw(at('battery', 'small', 157.5));
  expect(signs(t)).not.toContain('flash');
  expect(written(t, 'Fully charged')).toBe(true);
  act(() => tree!.unmount());
  t = await draw(lockIt());
  expect(words(t)).toContain('Battery 100%. Fully charged');
  expect(words(t)).not.toContain('⚡');
  expect(words(t)).not.toContain('Charging');
});

test('a long place name ends before the sun in the corner', async () => {
  const weather = { place: 'Thiruvananthapuram', temp: 28, code: 0, high: 31, low: 22, at: Date.now(), day: true };
  for (const unit of ['c', 'f']) mockFake.store.set(`weatherCache:${unit}`, JSON.stringify(weather));
  const t = await draw(at('weather', 'small', 157.5));
  const row = t.root.findAll((n) => typeof n.type === 'string' && (StyleSheet.flatten(n.props.style)?.paddingRight ?? 0) > 30 && n.findAll((c) => c.props.children === weather.place).length > 0);
  expect(row.length).toBeGreaterThan(0);
});

test('every widget has words of its own at its smallest too', async () => {
  for (const type of WIDGET_TYPES) {
    for (const size of WIDGET_INFO[type].sizes) {
      const t = await draw(at(type, size, 84));
      expect(words(t)).not.toContain('Widget unavailable');
      act(() => t.unmount());
    }
  }
  tree = undefined;
  expect(padOf(84)).toBe(12);
});

test('the phone is asked where it is once in three hours, not at every look at the weather', async () => {
  const asked = jest.mocked(LauncherKit!.getLocationAsync);
  asked.mockClear();
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ current: { temperature_2m: 28, weather_code: 1, is_day: 1, time: '2026-12-29T09:00' }, daily: { temperature_2m_max: [31, 30], temperature_2m_min: [22, 21] } }),
  })) as unknown as typeof fetch;
  await draw(at('weather', 'small', 157.5));
  await act(async () => {});
  expect(asked).toHaveBeenCalledTimes(1);
  // Half an hour on the weather is read anew, for the same place.
  for (let i = 0; i < 5; i++) await act(async () => void jest.advanceTimersByTime(10 * 60_000));
  expect(jest.mocked(global.fetch).mock.calls.length).toBeGreaterThan(1);
  expect(asked).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 16; i++) await act(async () => void jest.advanceTimersByTime(10 * 60_000));
  expect(asked).toHaveBeenCalledTimes(2);
});

test.each([['light', 'black', true], ['dark', 'white', false]] as const)('the Widgets page in its %s look asks for %s words in the status bar', async (look, _words, black) => {
  setThemeMode(look);
  const t = await draw(createElement(WidgetsPage, { apps: [], active: true, onOpenSettings: () => {}, onAdded: () => {}, startPage: 0 }));
  const box = t.root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')[0];
  await act(async () => box.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 327, height: 600 } } }));
  expect(t.root.findAllByType(BarWords)).toHaveLength(0);
  await act(async () => requestWidgets({ kind: 'gallery' }));
  await act(async () => void jest.advanceTimersByTime(50));
  expect(t.root.findAllByType(BarWords).map((b) => b.props.dark)).toEqual([black]);
});

// ---------- Room for the status bar ----------

test('a phone that keeps no room at the top still gets the height of our own bar', async () => {
  const Top = () => <SafeAreaInsetsContext.Consumer>{(i) => <Text>{`top ${i?.top}`}</Text>}</SafeAreaInsetsContext.Consumer>;
  mockTop = 0;
  expect(words(await draw(<SafeArea><Top /></SafeArea>))).toContain('top 40');
  act(() => tree!.unmount());
  mockTop = 52;
  const t = await draw(<SafeArea><Top /><Clear edges={['top']} style={{ flex: 1 }} /></SafeArea>);
  expect(words(t)).toContain('top 52');
  const clear = t.root.findByType(Clear).findAll((n) => typeof n.type === 'string')[0];
  expect(inside(clear, {})).toMatchObject({ flex: 1, paddingTop: 52, paddingBottom: 0 });
});
