import { StyleSheet } from 'react-native';
import { act, create } from 'react-test-renderer';

import { shared as mockFake } from './helpers';

const mockNotes = { list: [] as unknown[] };
jest.mock('expo', () => {
  const expo = jest.requireActual('expo');
  return { ...expo, requireOptionalNativeModule: (name: string) => (name === 'ExponentFileSystem' ? null : expo.requireOptionalNativeModule(name)) };
});
jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
    ...require('./helpers').shared.kit,
    getPhoneStatus: () => ({ batteryLevel: 50, charging: false }),
    getBudsBattery: () => -1,
    hasNotificationAccess: () => true,
    getNotificationsVersion: () => 1,
    getNotifications: () => mockNotes.list,
    getInstalledAppsAsync: async () => [{ packageName: 'shop', label: 'Shop' }],
    getAppIconAsync: async () => '',
    getNowPlaying: () => null,
    getNextEventAsync: async () => null,
    getLocationAsync: async () => null,
    supportsNotificationActions: () => true,
    dismissNotification: () => true,
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
}));

import type { AppNotification } from '../modules/launcher-kit';
import { MusicCard } from '../src/controlcenter/MusicCard';
import { withoutHeaders } from '../src/hooks/groupHeaders';
import { DEFAULT_LOCK, scenePalette, type LockConfig } from '../src/lockscreen/config';
import { LockScreen } from '../src/lockscreen/LockScreen';
import { dimmed } from '../src/lockscreen/Waves';

const at = 1_000_000;
const note = (key: string, more: Partial<AppNotification> = {}): AppNotification => ({ key, packageName: 'shop', appName: 'Shop', title: 'Sale', text: 'Rs. 356', postTime: at, ...more });
/** What Android's side sends for one with no words. */
const blank = (key: string, more: Partial<AppNotification> = {}) => note(key, { title: 'Shop', text: 'Tap to open', ...more });
const keys = (list: AppNotification[]) => withoutHeaders(list).map((n) => n.key);

describe('an empty group header', () => {
  it('is left out beside the real ones it is for', () => {
    expect(keys([blank('0|shop|0|g|1', { postTime: at + 800 }), note('a')])).toEqual(['a']);
  });
  it("is left out by Android's own number, however old the real ones are", () => {
    expect(keys([blank('0|shop|2147483647|ranker_group|1', { postTime: at + 3_600_000 }), note('a')])).toEqual(['a']);
  });
  it('stays when it is all there is, or came by itself: a sale drawn with a layout of its own', () => {
    expect(keys([blank('b')])).toEqual(['b']);
    expect(keys([blank('b', { postTime: at + 60_000 }), note('a')])).toEqual(['b', 'a']);
    expect(keys([blank('b'), note('a', { packageName: 'mail', appName: 'Mail' })])).toEqual(['b', 'a']);
  });
  it('leaves a real message with the same words alone', () => {
    expect(keys([note('a'), note('b', { title: 'Ravi', text: 'Tap to open' })])).toEqual(['a', 'b']);
  });
});

test('dimming darkens every colour of the scene in front of the clock, as black over it would', () => {
  const p = scenePalette('none', ['#1E2A3A', '#2E4057', '#506E7C']);
  expect(dimmed(p, 0)).toBe(p);
  expect(dimmed(p, 0.5).far[0]).toBe('rgba(40,55,62,1)');
});

describe('the lock screen', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 11, 28, 21, 17) });
    mockFake.store.clear();
    mockNotes.list = [note('a')];
  });
  afterEach(() => jest.useRealTimers());
  const draw = async (more: Partial<LockConfig>) => {
    let tree!: ReturnType<typeof create>;
    await act(async () => void (tree = create(<LockScreen config={{ ...DEFAULT_LOCK, ...more }} />)));
    const out = JSON.stringify(tree.toJSON());
    act(() => tree.unmount());
    return out;
  };

  it('at night lays one dark sheet behind the clock, and none over it', async () => {
    const out = await draw({ wallpaper: 'home', depth: true, nightDim: true, dim: 0.1, glance: false });
    expect(out.match(/rgba\(0,0,0,0\.38\)/g)).toHaveLength(1);
  });
  it('counts one notification as one', async () => {
    const out = await draw({ privacy: 'hide', notes: 'stack' });
    expect(out).toContain('Unlock to see it');
    expect(out).not.toContain('1 notifications');
  });
});

test('the music box asks for no more room than the box beside it', () => {
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<MusicCard look={{}} height={150} onOpen={() => {}} />)));
  const style = StyleSheet.flatten((tree.toJSON() as unknown as { props: { style: object } }).props.style) as Record<string, unknown>;
  expect(style.flex).toBe(1);
  expect(style.paddingHorizontal ?? style.padding ?? 0).toBe(0);
  act(() => tree.unmount());
});
