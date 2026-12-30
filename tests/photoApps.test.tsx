// "Add your own photos" goes to the phone's gallery apps, and all that were chosen there join the wallpapers.
import { act } from 'react-test-renderer';

import { shared as mockFake } from './helpers';
import { openSettings, type Tree } from './settingsTree';
import { runBackLayer } from '../src/backStack';
import { loadLock } from '../src/lockscreen/config';

jest.mock('../src/design/slide', () => ({
  slide: (value: { setValue: (v: number) => void }, to: number, done?: () => void) => {
    value.setValue(to);
    done?.();
  },
}));
let mockApps: { packageName: string; label: string }[] = [];
const mockPick = jest.fn<Promise<string[]>, [string, boolean]>();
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
    getPhotoAppsAsync: async () => mockApps,
    pickPhotosAsync: (app: string, many: boolean) => mockPick(app, many),
    // An app that cannot cut photos yet: `moveAndZoom.test.tsx` has the other.
    lookAtPhotoAsync: undefined,
    cutPhotoAsync: undefined,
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

const GALLERY = { packageName: 'phone.gallery', label: 'Photos' };
const GOOGLE = { packageName: 'com.google.android.apps.photos', label: 'Google Photos' };
let s: Tree;
beforeEach(async () => {
  jest.useFakeTimers();
  mockFake.store.clear();
  mockCopied.length = 0;
  mockPick.mockReset();
  mockApps = [GALLERY, GOOGLE];
  s = await openSettings();
  await s.go('Wallpaper', 'Copper wallpaper', 'Wallpapers: Several');
});
afterEach(() => {
  s.unmount();
  jest.useRealTimers();
});
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(1000)));
const answers = () => s.root.findAll((n) => n.props?.accessibilityRole === 'radio' && typeof n.type === 'string').map((n) => n.props.accessibilityLabel);
const ids = () => JSON.parse(mockFake.store.get('launcherSettings') ?? '{}').several.ids as string[];
/** A tap that waits for an answer is not waited for. */
const press = (label: string) => act(async () => void s.named(label)!.props.onPress());

test('the gallery is chosen, and all the photos picked there are added in their order', async () => {
  mockPick.mockResolvedValue(['file:///cache/picked/a.jpg', 'file:///cache/picked/b.jpg', 'file:///cache/picked/c.jpg']);
  await press('Add your own photos');
  expect(answers()).toEqual(['Photos', 'Google Photos', 'Files']);
  await press('Google Photos');
  // The sheet goes first: it would still be there on the way back.
  expect(mockPick).not.toHaveBeenCalled();
  await settle();
  expect(answers()).toEqual([]);
  expect(mockPick).toHaveBeenCalledWith(GOOGLE.packageName, true);
  expect(ids()[0]).toBe('glass-copper');
  expect(ids().slice(1)).toEqual(mockCopied.map(([, to]) => to));
  expect(mockCopied.map(([from]) => from)).toEqual(['file:///cache/picked/a.jpg', 'file:///cache/picked/b.jpg', 'file:///cache/picked/c.jpg']);
  expect(new Set(ids()).size).toBe(4);
  expect(loadLock().several.ids).toEqual(ids());
});

test('closed without an answer nothing opens; "Files" is the phone’s file page', async () => {
  await press('Add your own photos');
  await act(async () => void runBackLayer());
  await settle();
  expect(mockPick).not.toHaveBeenCalled();
  expect(ids()).toEqual(['glass-copper']);
  mockPick.mockResolvedValue([]);
  await press('Add your own photos');
  await press('Files');
  await settle();
  expect(mockPick).toHaveBeenCalledWith('', true);
  expect(ids()).toEqual(['glass-copper']);
});

test('the only gallery opens straight away, and without any it is the file page', async () => {
  mockPick.mockResolvedValue([]);
  mockApps = [GALLERY];
  await press('Add your own photos');
  await settle();
  mockApps = [];
  await press('Add your own photos');
  await settle();
  expect(mockPick.mock.calls).toEqual([[GALLERY.packageName, true], ['', true]]);
});

test('one photo for one wallpaper', async () => {
  mockPick.mockResolvedValue(['file:///cache/picked/a.jpg']);
  await s.go('Wallpapers: One');
  await press('Your photo');
  expect(s.shows('Choose a photo from')).toBe(true);
  await press('Photos');
  await settle();
  expect(mockPick).toHaveBeenCalledWith(GALLERY.packageName, false);
  const { wallpaper, photo } = JSON.parse(mockFake.store.get('launcherSettings')!);
  expect([wallpaper, loadLock().wallpaper]).toEqual(['photo', 'photo']);
  expect(photo).toMatch(/^file:\/\/\/app\/wallpaper-\d+$/);
  expect(loadLock().photo).toMatch(/^file:\/\/\/app\/kept_\d+\.jpg$/);
});

test('photos that come late join those that were chosen meanwhile', async () => {
  let give!: (photos: string[]) => void;
  mockPick.mockReturnValue(new Promise((resolve) => (give = resolve)));
  mockApps = [GALLERY];
  await press('Add your own photos');
  await settle();
  await s.tap('Ocean wallpaper');
  await act(async () => give(['file:///cache/picked/a.jpg']));
  await settle();
  expect(ids()).toEqual(['glass-copper', 'petals-ocean', mockCopied[0][1]]);
});
