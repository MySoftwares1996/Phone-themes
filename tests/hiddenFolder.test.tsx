// Hidden apps: a locked folder at the end of the app drawer, and two taps that lock the phone.
import { AppState, Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { shared as mockFake } from './helpers';
import { treeOf } from './settingsTree';

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  return { LauncherKit: new Proxy(shared.kit, { get: (t: Record<string, unknown>, n: string) => (n in t ? t[n] : () => null) }) };
});
const mockAsk = jest.fn<Promise<string>, [string]>();
jest.mock('../src/dialer/native', () => ({ Native: { authenticate: (title: string) => mockAsk(title) }, hasDialer: false, front: () => null, onFront: () => () => {} }));
const mockAction = jest.fn<string, [string, number]>(() => 'ok');
jest.mock('../src/controlcenter/native', () => ({ controlCenter: { action: (name: string, value: number) => mockAction(name, value) }, readSaved: () => null, writeSaved: () => {}, getReminders: async () => [] }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaInsetsContext: require('react').createContext(null),
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: (p: object) => <View {...p} />,
  };
});
jest.mock('../src/components/InstalledAppIcon', () => ({ InstalledAppIcon: ({ app }: { app: { label: string } }) => app.label, IconImage: () => null, useAppIcon: () => '', openApp: () => {} }));

import { showAppMenu } from '../src/appMenu';
import { AppDrawer } from '../src/components/AppDrawer';
import { AppMenu } from '../src/components/AppMenu';
import { SheetController } from '../src/hooks/useHomeSheets';
import { LauncherSettingsProvider } from '../src/settings/LauncherSettings';
import { WidgetsPage } from '../src/widgets/WidgetsPage';

const APPS = [{ packageName: 'a', label: 'Notes' }];
const SECRET = [{ packageName: 'h', label: 'Diary' }];
let controller: SheetController;
let r: ReactTestRenderer;
let s: ReturnType<typeof treeOf>;
const drawer = (hidden: typeof SECRET) => (
  <LauncherSettingsProvider>
    <AppDrawer open controller={controller} blurTarget={{ current: null }} glow={['#000000', '#000000', '#000000']} apps={APPS} hidden={hidden} available onClose={() => {}} onSearch={() => {}} covered={false} />
  </LauncherSettingsProvider>
);
const draw = (hidden = SECRET) => {
  act(() => void (r = create(drawer(hidden))));
  // It is drawn once its size is known.
  s = treeOf(r);
};
/** The groups behind an open one are not for a screen reader. */
const open = () => r.root.findAll((n) => typeof n.type === 'string' && n.props.importantForAccessibility === 'no-hide-descendants').length > 0;
/** Whether the app's icon is drawn. */
const seen = (label: string) => r.root.findAll((n) => n.props?.app?.label === label).length > 0;
beforeEach(() => {
  mockFake.store.clear();
  mockAsk.mockReset();
  mockAction.mockClear();
  controller = new SheetController(800);
  controller.isOpen = true;
});
afterEach(() => act(() => r.unmount()));

test.each(['library', 'all'])('in the view %s it opens after the fingerprint only, and is locked again when left', async (drawerView) => {
  mockFake.store.set('launcherSettings', JSON.stringify({ version: 13, systemIcons: true, drawerView }));
  draw();
  expect(seen('Notes')).toBe(true);
  expect(seen('Diary')).toBe(false);
  mockAsk.mockResolvedValueOnce('failed');
  await s.tap('Unlock your hidden apps');
  expect(seen('Diary')).toBe(false);
  mockAsk.mockResolvedValueOnce('ok');
  await s.tap('Unlock your hidden apps');
  expect(seen('Diary')).toBe(true);
  // No name of one's own for it.
  expect(s.named('Rename Hidden')?.props.disabled ?? true).toBe(true);
  act(() => s.named('All groups')!.props.onPress());
  expect(mockAsk).toHaveBeenCalledTimes(2);
  mockAsk.mockResolvedValueOnce('failed');
  await s.tap('Unlock your hidden apps');
  expect(mockAsk).toHaveBeenCalledTimes(3);
});

test('it is closed as the phone goes off, and stays closed when the drawer went while the phone asked', async () => {
  const listeners: ((state: string) => void)[] = [];
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, l: (state: string) => void) => {
    listeners.push(l);
    return { remove: () => {} };
  }) as never);
  draw();
  mockAsk.mockResolvedValue('unavailable');
  await s.tap('Unlock your hidden apps');
  expect(open()).toBe(true);
  act(() => listeners.forEach((l) => l('background')));
  expect(open()).toBe(false);
  controller.isOpen = false;
  await s.tap('Unlock your hidden apps');
  expect(mockAsk).toHaveBeenCalledTimes(2);
  expect(open()).toBe(false);
  spy.mockRestore();
});

test('without hidden apps there is no folder', () => {
  draw([]);
  expect(s.named('Unlock your hidden apps')).toBeUndefined();
});

test('the menu of a hidden app brings it back', async () => {
  mockFake.store.set('launcherSettings', JSON.stringify({ version: 13, systemIcons: true, hidden: ['h'] }));
  act(() => void (r = create(<LauncherSettingsProvider><AppMenu /></LauncherSettingsProvider>)));
  s = treeOf(r);
  act(() => showAppMenu(SECRET[0]));
  expect(s.named('Hide app')).toBeUndefined();
  expect(s.named('Add to home screen')).toBeUndefined();
  await s.tap('Show app again');
  expect(JSON.parse(mockFake.store.get('launcherSettings')!).hidden).toEqual([]);
});

describe('two taps on an empty place', () => {
  const page = (doubleTapLock: boolean) => {
    mockFake.store.set('launcherSettings', JSON.stringify({ version: 13, systemIcons: true, doubleTapLock }));
    act(() => void (r = create(<LauncherSettingsProvider><WidgetsPage apps={[]} active onOpenSettings={() => {}} /></LauncherSettingsProvider>)));
    return r.root.findAll((n) => n.props.accessibilityLabel === 'Open Settings' && 'onPress' in n.props)[0].props.onPress as undefined | ((e: unknown) => void);
  };
  const at = (x: number, y: number) => ({ nativeEvent: { pageX: x, pageY: y } });
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(34 as never);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    mockAction.mockReturnValue('ok');
    jest.useRealTimers();
  });

  test('lock the phone; one does nothing, nor do two far apart in time or place', () => {
    const tap = page(true)!;
    tap(at(100, 100));
    jest.advanceTimersByTime(900);
    tap(at(100, 100));
    jest.advanceTimersByTime(900);
    tap(at(100, 100));
    jest.advanceTimersByTime(150);
    tap(at(100, 400));
    expect(mockAction).not.toHaveBeenCalled();
    jest.advanceTimersByTime(150);
    tap(at(110, 390));
    expect(mockAction.mock.calls).toEqual([['lockNow', 0]]);
    jest.advanceTimersByTime(150);
    tap(at(110, 390));
    expect(mockAction).toHaveBeenCalledTimes(1);
  });

  test('two quick taps lock also when a busy phone hands them over late; the time of the touch counts', () => {
    const tap = page(true)!;
    const touched = (t: number) => ({ nativeEvent: { pageX: 100, pageY: 100, timestamp: t } });
    tap(touched(50_000));
    // Handled 900 ms later, but touched 150 ms after the first.
    jest.advanceTimersByTime(900);
    tap(touched(50_150));
    expect(mockAction.mock.calls).toEqual([['lockNow', 0]]);
    // Touched far apart, handled at once: nothing.
    mockAction.mockClear();
    tap(touched(60_000));
    tap(touched(61_000));
    expect(mockAction).not.toHaveBeenCalled();
  });

  test('do nothing until that is switched on', () => {
    expect(page(false)).toBeUndefined();
  });
});
