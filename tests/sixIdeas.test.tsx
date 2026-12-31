// People and settings in Search, suggestions by the time of day, the earphones card and Easy mode.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { shared as mockFake } from './helpers';
import { openSettings } from './settingsTree';

const mockCalls: string[] = [];
const mockOpened: string[] = [];
let mockMusic: unknown = null;
const mockMedia: string[] = [];
const mockPhone: Record<string, unknown> = { wifi: true, wifiName: 'Home', bluetooth: true, bluetoothName: null, bluetoothBattery: null, torch: false, hasTorch: true, dnd: false, hotspot: null, cast: false };
const mockPressed: string[] = [];
let mockSetAnswer = 'ok';
const mockPeople = [
  { id: '1', name: 'Amma', starred: true, number: '+91 98480 33333' },
  { id: '2', name: 'Priyanka Office', starred: false, number: '98480 12121' },
  { id: '3', name: 'Priya', starred: true, number: '98480 11111' },
  { id: '4', name: 'Old Priya', starred: false, number: '98480 99999' },
];

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const base: Record<string, unknown> = {
    ...shared.kit,
    placeCall: (n: string) => (mockCalls.push(n), true),
    getAppIconAsync: async () => '',
    getAppIcon: () => null,
    openApp: (p: string) => (mockOpened.push(p), true),
    openAppFrom: undefined,
    getInstalledAppsAsync: async () => [{ packageName: 'com.cam', label: 'Camera' }],
    getDefaultAppsAsync: async () => ({ phone: null, messages: null, browser: null, camera: 'com.cam' }),
    getContactsAsync: async () => mockPeople,
    getRecentCallsAsync: async () => [{ id: '9', number: '9848012121', name: null, type: 'incoming', date: Date.now() }],
    hasNotificationAccess: () => true,
    supportsLockScreen: () => true,
    getNowPlaying: () => mockMusic,
    mediaControl: (a: string) => (mockMedia.push(a), true),
    getNotificationsVersion: () => 0,
  };
  return { LauncherKit: new Proxy(base, { get: (t, n: string) => (n in t ? t[n] : () => null) }) };
});
jest.mock('../src/controlcenter/native', () => ({
  ...jest.requireActual('../src/controlcenter/native'),
  controlCenter: new Proxy(
    { getState: () => mockPhone, quickTap: (id: string) => (mockPressed.push(id), 'ok'), set: (id: string, v: number) => (mockPressed.push(`${id}=${v}`), mockSetAnswer), openPage: (p: string) => (mockPressed.push(`page ${p}`), true), openAccess: (a: string) => (mockPressed.push(`access ${a}`), true) } as Record<string, unknown>,
    { get: (t, n: string) => (n in t ? t[n] : () => null) },
  ),
}));
jest.mock('react-native-safe-area-context', () => {
  const insets = { top: 0, bottom: 0, left: 0, right: 0 };
  return { useSafeAreaInsets: () => insets, SafeAreaProvider: ({ children }: { children: unknown }) => children, SafeAreaView: ({ children }: { children: unknown }) => children };
});

import { AppState, PermissionsAndroid, Platform } from 'react-native';

import { EarCard } from '../src/components/EarCard';
import { EasyHome } from '../src/components/EasyHome';
import { SearchScreen } from '../src/components/SearchScreen';
import { justConnected } from '../src/earphones';
import { easyApps } from '../src/easy';
import { partOf, recordAppOpened, suggestedNow, suggestedTitle } from '../src/openedApps';
import { aboutPerson, lastCalls, searchPeople } from '../src/searchPeople';
import { ALSO, meant } from '../src/searchSettings';
import { LauncherSettingsProvider } from '../src/settings/LauncherSettings';
import { closeConfirm } from '../src/confirm';
import { ConfirmDialog } from '../src/components/ConfirmDialog';

let allowed = true;
beforeEach(() => {
  jest.useFakeTimers();
  Platform.OS = 'android';
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
  mockFake.store.clear();
  for (const list of [mockCalls, mockOpened, mockMedia, mockPressed]) list.length = 0;
  mockMusic = null;
  mockSetAnswer = 'ok';
  mockPhone.bluetoothName = null;
  allowed = true;
  jest.spyOn(PermissionsAndroid, 'check').mockImplementation(async () => allowed);
  jest.spyOn(PermissionsAndroid, 'requestMultiple').mockImplementation(async (all) => {
    allowed = true;
    return Object.fromEntries(all.map((p) => [p, 'granted'])) as never;
  });
});
afterEach(() => {
  act(() => closeConfirm());
  jest.useRealTimers();
});

const show = async (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(<LauncherSettingsProvider>{el}<ConfirmDialog /></LauncherSettingsProvider>);
  });
  return r;
};
const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const press = (r: ReactTestRenderer, label: string) => act(async () => void r.root.findAll((n) => typeof n.props?.onPress === 'function' && n.props.accessibilityLabel === label).at(-1)!.props.onPress());
const words = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const type = (r: ReactTestRenderer, text: string) => act(async () => r.root.findAll((n) => typeof n.props?.onChangeText === 'function')[0].props.onChangeText(text));

test('people are found by the start of a name, the one called last first, or by three digits', () => {
  const called = lastCalls([{ id: '1', number: '+91 98480 12121', name: null, type: 'incoming', date: Date.now() }]);
  const names = (q: string) => searchPeople(mockPeople, q, called).map((p) => p.name);
  expect(names('pri')).toEqual(['Priyanka Office', 'Priya', 'Old Priya']);
  expect(names('office')).toEqual(['Priyanka Office']);
  expect(names('98')).toEqual([]);
  expect(names('33333')).toEqual(['Amma']);
  expect(names(' ')).toEqual([]);
  expect(aboutPerson(mockPeople[1], called)).toMatch(/^Last call: today, /);
  expect(aboutPerson(mockPeople[0], called)).toBe('+91 98480 33333');
});

test('Search shows people and calls only after the question', async () => {
  const opened = jest.fn();
  const r = await show(<SearchScreen apps={[]} onClose={() => {}} onOpened={opened} onSettings={() => {}} />);
  await wait(1000);
  await type(r, 'priya');
  expect(words(r)).toContain('Priyanka Office');
  await press(r, 'Call Priya');
  expect(mockCalls).toEqual([]);
  await act(async () => void r.root.findAll((n) => typeof n.props?.onPress === 'function' && n.findAll((c) => c.props?.children === 'Call').length > 0).at(-1)!.props.onPress());
  expect(mockCalls).toEqual(['9848011111']);
  expect(opened).toHaveBeenCalled();
});

test('without the contacts allowed Search offers to ask, and finds people after the yes', async () => {
  allowed = false;
  const r = await show(<SearchScreen apps={[]} onClose={() => {}} onOpened={() => {}} onSettings={() => {}} />);
  await wait(1000);
  await type(r, 'amma');
  expect(words(r)).toContain('Find people too');
  await act(async () => void r.root.findAll((n) => typeof n.props?.onPress === 'function' && n.findAll((c) => c.props?.children === 'Find people too').length > 0).at(-1)!.props.onPress());
  expect(words(r)).toContain('Call Amma');
  expect(words(r)).not.toContain('Find people too');
});

test('settings are meant by the start of their name, or by another word for them', () => {
  const all = [{ id: 'wifi', name: 'Wi-Fi' }, { id: 'dnd', name: 'Do not disturb' }, { id: 'permissions', name: 'Privacy (camera, mic)' }, { id: 'torch', name: 'Torch' }];
  const ids = (q: string, busy = false) => meant(all, q, (c) => c.name, (c) => ALSO[c.id] ?? '', busy).map((c) => c.id);
  expect(ids('wi-fi')).toEqual(['wifi']);
  expect(ids('WIFI')).toEqual(['wifi']);
  expect(ids('dnd')).toEqual(['dnd']);
  expect(ids('flashl')).toEqual(['torch']);
  // The first letters of an app or a person are not taken for a setting.
  expect(ids('pri', true)).toEqual([]);
  expect(ids('camera', true)).toEqual(['permissions']);
  expect(ids('t')).toEqual([]);
});

test('a switch found in Search is switched there, a page is opened', async () => {
  const onSettings = jest.fn();
  const r = await show(<SearchScreen apps={[]} onClose={() => {}} onOpened={() => {}} onSettings={onSettings} />);
  const isOn = (label: string) => r.root.findAll((n) => n.props?.accessibilityRole === 'switch' && n.props.accessibilityLabel === label).at(-1)?.props.accessibilityState.checked;
  await type(r, 'wi-fi');
  expect(isOn('Wi-Fi')).toBe(true);
  expect(words(r)).toContain('On · Home');
  await press(r, 'Wi-Fi');
  expect(mockPressed).toEqual(['wifi']);
  // Shown as asked for at once, and as it is after a while.
  expect(isOn('Wi-Fi')).toBe(false);
  await wait(7000);
  expect(isOn('Wi-Fi')).toBe(true);
  await type(r, 'torch');
  await press(r, 'Torch');
  expect(mockPressed.at(-1)).toBe('torch=1');
  mockSetAnswer = 'needs_dnd';
  await type(r, 'do not disturb');
  await press(r, 'Do not disturb');
  expect(mockPressed.at(-1)).toBe('access dnd');
  // Where the phone does not say how it stands, its page is opened.
  await type(r, 'hotspot');
  expect(isOn('Hotspot')).toBeUndefined();
  await press(r, 'Hotspot');
  expect(mockPressed.at(-1)).toBe('page hotspot');
  await type(r, 'clock st');
  await press(r, 'Clock style');
  expect(onSettings).toHaveBeenCalledWith('lock');
});

test('suggestions are the apps of this part of the day, then those opened last', () => {
  expect([4, 5, 10, 11, 16, 17, 20, 21, 0].map(partOf)).toEqual([3, 0, 0, 1, 1, 2, 2, 3, 3]);
  const at = (hour: number, ...apps: string[]) => {
    jest.setSystemTime(new Date(2026, 11, 31, hour, 5));
    apps.forEach(recordAppOpened);
  };
  at(9, 'mail', 'mail', 'cab', 'cab', 'mail', 'once');
  at(22, 'videos', 'videos', 'food', 'food');
  expect(suggestedNow(new Date(2026, 11, 31, 9))).toEqual(['mail', 'cab', 'food', 'videos', 'once']);
  expect(suggestedNow(new Date(2026, 11, 31, 23)).slice(0, 2)).toEqual(['food', 'videos']);
  expect(suggestedTitle(new Date(2026, 11, 31, 23))).toBe('Suggestions');
  at(22, 'chat', 'chat', 'shop', 'shop');
  expect(suggestedTitle(new Date(2026, 11, 31, 23))).toBe('Used at night');
  // Old habits fade.
  for (let i = 0; i < 300; i++) at(9, 'news');
  expect(suggestedNow(new Date(2026, 11, 31, 9))[0]).toBe('news');
  expect(Math.max(...Object.values(JSON.parse(mockFake.store.get('openTimes')!) as Record<string, number[]>).flat())).toBeLessThanOrEqual(40);
  mockFake.store.set('openTimes', '{"x":"broken","y":[1,2]}');
  expect(suggestedNow()).toContain('news');
});

test('the earphones card comes only as something that plays is connected', async () => {
  const now = Date.now();
  const none = { name: null, at: now - 5000 };
  expect(justConnected(none, 'My Buds', now)).toBe(true);
  expect(justConnected(null, 'My Buds', now)).toBe(false);
  expect(justConnected({ name: 'My Buds', at: now - 5000 }, 'My Buds', now)).toBe(false);
  expect(justConnected({ name: null, at: now - 3600_000 }, 'My Buds', now)).toBe(false);
  expect(justConnected(none, 'Smart Watch 4', now)).toBe(false);

  mockMusic = { packageName: 'app.music', title: 'Rain', artist: 'Someone', playing: false, art: null };
  const r = await show(<EarCard active apps={[{ packageName: 'app.music', label: 'Music' }] as never} />);
  await wait(1000);
  expect(words(r)).not.toContain('Connected');
  mockPhone.bluetoothName = 'My Buds';
  mockPhone.bluetoothBattery = 80;
  await wait(5000);
  await wait(10);
  expect(words(r)).toContain('Connected · 80% battery');
  expect(words(r)).toContain('Rain');
  await press(r, 'Play');
  expect(mockMedia).toEqual(['play']);
  await wait(14_000);
  expect(r.root.findAll((n) => n.props?.accessibilityLiveRegion === 'polite').at(-1)?.props.pointerEvents ?? 'none').toBe('none');
});

test('Easy mode finds an app for each place, keeps those chosen, and calls for help after a question', async () => {
  const apps = ['com.phone', 'com.sms', 'com.whatsapp', 'com.cam', 'com.coloros.gallery3d', 'com.shop', 'com.google.android.youtube'].map((packageName) => ({ packageName, label: packageName.split('.').at(-1)! }));
  const defaults = { phone: 'com.phone', messages: 'com.sms', browser: null, camera: 'com.cam' };
  const names = (all = apps, chosen: string[] = [], dialer = false) => easyApps(all as never, defaults, chosen, dialer).map((e) => e.app?.packageName ?? `own ${e.label}`);
  expect(names()).toEqual(['com.phone', 'com.sms', 'com.whatsapp', 'com.cam', 'com.coloros.gallery3d', 'com.google.android.youtube']);
  expect(names(apps, ['', '', 'com.shop'], true)).toEqual(['own Phone', 'com.sms', 'com.shop', 'com.cam', 'com.coloros.gallery3d', 'com.google.android.youtube']);
  // Nothing for videos: the one that is left stands there.
  expect(names(apps.slice(0, 6)).at(-1)).toBe('com.shop');
  const all = jest.fn();
  const r = await show(<EasyHome apps={apps as never} defaults={defaults} active onAllApps={all} onSettings={() => {}} />);
  await wait(1000);
  await press(r, 'All apps');
  expect(all).toHaveBeenCalled();
  expect(words(r)).toContain('Call Amma');
  await press(r, 'SOS. Call for help');
  expect(mockCalls).toEqual([]);
  expect(words(r)).toContain('Call 112?');
});

test('Easy mode is switched on in Settings, and an app chosen for a place', async () => {
  const s = await openSettings();
  await s.go('Home screen', 'Easy mode');
  expect(s.title()).toBe('Easy mode');
  await act(async () => void s.root.findAll((n) => n.props?.title === 'Easy mode' && !!n.props.onValueChange).at(-1)!.props.onValueChange(true));
  expect(JSON.parse(mockFake.store.get('launcherSettings')!).easyMode).toBe(true);
  await s.go('Photos');
  expect(s.title()).toBe('Photos place');
  s.unmount();
});

test('the Night routine is kept with sensible hours, and its page is there only where the app can do it', async () => {
  const { clockOf, hasNight, NIGHT, readNight, saveNight } = require('../src/night');
  expect(hasNight()).toBe(true);
  expect(clockOf(NIGHT.from)).toBe('10:30 PM');
  expect([0, 30, 720].map(clockOf)).toEqual(['12:00 AM', '12:30 AM', '12:00 PM']);
  mockFake.store.set('night', '{"on":true,"from":7,"to":300,"dim":"x"}');
  expect(readNight()).toEqual({ ...NIGHT, on: true, to: 300 });
  mockFake.store.set('night', 'broken');
  expect(readNight()).toEqual(NIGHT);
  saveNight({ ...NIGHT, on: true });
  const s = await openSettings();
  await s.go('Home screen', 'Night routine');
  expect(s.isOn('Do not disturb')).toBe(true);
  await s.tap('Do not disturb');
  expect(readNight().dnd).toBe(false);
  s.unmount();
});
