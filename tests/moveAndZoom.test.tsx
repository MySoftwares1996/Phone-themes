// One photo of one's own is moved and zoomed before it goes up; several are framed by themselves.
import { act } from 'react-test-renderer';

import { shared as mockFake } from './helpers';
import { openSettings, type Tree } from './settingsTree';
import { loadLock } from '../src/lockscreen/config';

jest.mock('../src/design/slide', () => ({
  slide: (value: { setValue: (v: number) => void }, to: number, done?: () => void) => {
    value.setValue(to);
    done?.();
  },
}));
const mockPick = jest.fn<Promise<string[]>, [string, boolean]>();
const mockLook = jest.fn(async (_: string) => ({ width: 4000, height: 3000, x: 0.2, y: 0.4, faces: 1 }));
const mockCut = jest.fn(async (from: string, _box: readonly number[], blur: boolean, _most: number) => `${from}${blur ? '-soft' : '-cut'}`);
jest.mock('../modules/launcher-kit', () => {
  const base: Record<string, unknown> = {
    ...require('./helpers').shared.kit,
    getPhoneStatus: () => ({ batteryLevel: 50, charging: false, darkTheme: false }),
    getInstalledAppsAsync: async () => [],
    getDefaultAppsAsync: async () => ({ phone: null, messages: null, browser: null, camera: null }),
    getAppIconAsync: async () => '',
    getAppIcon: () => null,
    supportsLockScreen: () => true,
    isLockServiceOn: () => true,
    isDefaultLauncher: () => true,
    getNotifications: () => [],
    getNotificationsVersion: () => 1,
    getNextEventAsync: async () => null,
    getLocationAsync: async () => null,
    pickLockPhotoAsync: async () => null,
    cutOutLockPhotoAsync: async () => null,
    getPhotoAppsAsync: async () => [{ packageName: 'phone.gallery', label: 'Photos' }],
    pickPhotosAsync: (app: string, many: boolean) => mockPick(app, many),
    lookAtPhotoAsync: (from: string) => mockLook(from),
    cutPhotoAsync: (from: string, box: readonly number[], blur: boolean, most: number) => mockCut(from, box, blur, most),
  };
  return { LauncherKit: new Proxy(base, { get: (t, n: string) => (n in t ? t[n] : () => null) }) };
});
const mockCopied: [string, string][] = [];
jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    name === 'ExponentFileSystem'
      ? { documentDirectory: 'file:///app/', copyAsync: async ({ from, to }: { from: string; to: string }) => void mockCopied.push([from, to]), deleteAsync: async () => {}, readDirectoryAsync: async () => [] }
      : null,
  requireNativeModule: () => ({}),
  requireNativeView: () => 'View',
}));
jest.mock('../src/controlcenter/native', () => ({ controlCenter: null, readSaved: () => null, writeSaved: () => {}, getReminders: async () => [] }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaInsetsContext: require('react').createContext(null),
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: (p: object) => <View {...p} />,
  };
});

const [A, B] = ['file:///cache/picked/a.jpg', 'file:///cache/picked/b.jpg'];
let s: Tree;
beforeEach(async () => {
  jest.useFakeTimers();
  mockFake.store.clear();
  mockCopied.length = 0;
  for (const mock of [mockPick, mockLook, mockCut]) mock.mockClear();
  s = await openSettings();
  await s.go('Wallpaper', 'Copper wallpaper');
});
afterEach(() => {
  s.unmount();
  jest.useRealTimers();
});
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(1000)));
const press = (label: string) => act(async () => void s.named(label)!.props.onPress());
const home = () => JSON.parse(mockFake.store.get('launcherSettings') ?? '{}');
const HINT = 'Drag to move, pinch to zoom';

test('one photo: moved and zoomed, blurred on the home screen only', async () => {
  mockPick.mockResolvedValue([A]);
  await press('Your photo');
  await settle();
  expect(s.shows(HINT)).toBe(true);
  expect(home().wallpaper).toBe('glass-copper');
  await press('Blur on home screen');
  // The blurred one takes a moment: the clear one stays under it, or the page would be black meanwhile.
  const photos = s.root.findAll((n) => (n.type as unknown) === 'Image' && n.props.source?.uri === A);
  expect(photos.map((p) => p.props.blurRadius)).toEqual([undefined, 14]);
  await press('Done');
  await settle();
  expect(s.shows(HINT)).toBe(false);
  expect(home().wallpaper).toBe('photo');
  expect(loadLock().wallpaper).toBe('photo');
  // Each has a file of its own: the lock screen the sharp one.
  const from = Object.fromEntries(mockCopied.map(([source, to]) => [to, source]));
  expect(from[home().photo]).toBe(`${A}-soft`);
  expect(from[loadLock().photo!]).toBe(`${A}-cut`);
  // The face's side of the photo, in the shape of the screen.
  const [, box] = mockCut.mock.calls[0];
  expect(box[0]).toBeLessThan(0.2);
  expect(box[3]).toBeCloseTo(1);
});

test('closed, nothing changes', async () => {
  mockPick.mockResolvedValue([A]);
  await press('Your photo');
  await settle();
  await press('Cancel');
  await settle();
  expect(s.shows(HINT)).toBe(false);
  expect([home().wallpaper, loadLock().wallpaper]).toEqual(['glass-copper', 'glass-copper']);
  expect(mockCopied).toEqual([]);
});

test('for the lock screen alone nothing is offered to blur', async () => {
  mockPick.mockResolvedValue([A]);
  await press('Lock');
  await press('Your photo');
  await settle();
  expect(s.shows(HINT)).toBe(true);
  expect([s.named('Blur'), s.named('Blur on home screen')]).toEqual([undefined, undefined]);
  await press('Done');
  await settle();
  expect([home().wallpaper, loadLock().wallpaper]).toEqual(['glass-copper', 'photo']);
});

test('several at once are not asked about: each is cut round its faces', async () => {
  mockPick.mockResolvedValue([A, B]);
  mockLook.mockResolvedValueOnce({ width: 4000, height: 3000, x: 0.8, y: 0.4, faces: 2 }).mockResolvedValueOnce({ width: 3000, height: 4000, x: 0.5, y: 0.5, faces: 0 });
  await press('Wallpapers: Several');
  await press('Add your own photos');
  await settle();
  expect(s.shows(HINT)).toBe(false);
  expect(mockCopied.map(([from]) => from)).toEqual([`${A}-cut`, B]);
  expect(home().several.ids).toHaveLength(3);
});

test('an app that cannot cut photos uses the photo as it is', async () => {
  mockPick.mockResolvedValue([A]);
  mockLook.mockResolvedValueOnce(null as never);
  await press('Your photo');
  await settle();
  expect(s.shows(HINT)).toBe(false);
  expect(home().wallpaper).toBe('photo');
  expect(mockCopied.map(([from]) => from).slice(0, 2)).toEqual([A, A]);
});
