import { AppState, PanResponder, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import { act, create } from 'react-test-renderer';
import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockOpened = jest.fn();
jest.mock('expo-intent-launcher', () => ({ openApplication: (p: string) => mockOpened(p), startActivityAsync: async () => ({}) }));

import { Recents } from '../src/components/Recents';
import { getOpenedApps, recordAppOpened } from '../src/openedApps';
import { LauncherKit } from '../modules/launcher-kit';
import { WALLPAPERS } from '../src/wallpaper/wallpapers';
import { closeAllRecents, closeRecent, hideRecents, hideRecentsForHome, lockedRecents, readAhead, recentPackages, recentsGone, showRecents, showRecentsForPhone, toggleLocked, useRecentsOpen } from '../src/recents';

Object.assign(mockFake.kit, { getAppIconAsync: () => Promise.resolve('') });
beforeEach(() => mockFake.store.clear());
afterEach(() => {
  hideRecents();
  recentsGone();
});
const backdrop = { picture: WALLPAPERS[0], photo: '' };

test('closing takes an app off the list only, locked ones stay, and opening brings it back', () => {
  for (const p of ['a', 'b', 'c']) recordAppOpened(p);
  toggleLocked('b');
  closeAllRecents();
  expect(recentPackages()).toEqual(['b']);
  // The app suggestions still know the closed ones.
  expect(getOpenedApps()).toEqual(['c', 'b', 'a']);
  recordAppOpened('a');
  expect(recentPackages()).toEqual(['a', 'b']);
});

test('the screen lists recent apps newest first and Close removes the one in front', async () => {
  const apps = [
    { packageName: 'one', label: 'One' },
    { packageName: 'two', label: 'Two' },
  ];
  for (const a of apps) recordAppOpened(a.packageName);
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(<Recents apps={apps} backdrop={backdrop} />)));
  act(() => showRecents());
  const named = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  act(() => named('App options').props.onPress());
  for (const label of ['Lock', 'App info', 'Manage']) expect(named(label)).toBeTruthy();
  await act(async () => named('Close').props.onPress());
  expect(recentPackages()).toEqual(['one']);
  expect(named('Open Two')).toBeUndefined();
  act(() => tree.unmount());
});

test('with Usage access, apps used anywhere are listed, and a closed one returns when used again', () => {
  const kit = LauncherKit as unknown as { hasUsageAccess?: () => boolean; getUsedApps?: () => { packageName: string; at: number }[] };
  let at = 1000;
  kit.hasUsageAccess = () => true;
  kit.getUsedApps = () => [{ packageName: 'com.seen.elsewhere', at }];
  expect(recentPackages()).toEqual(['com.seen.elsewhere']);
  closeRecent('com.seen.elsewhere');
  expect(recentPackages()).toEqual([]);
  at = Date.now() + 1000;
  expect(recentPackages()).toEqual(['com.seen.elsewhere']);
  delete kit.hasUsageAccess;
  delete kit.getUsedApps;
});

test('the Home press that comes with closing the phone screen does not close ours', () => {
  jest.useFakeTimers();
  let open = false;
  const Probe = () => {
    open = useRecentsOpen();
    return null;
  };
  act(() => void create(<Probe />));
  act(() => showRecentsForPhone());
  act(() => hideRecentsForHome());
  expect(open).toBe(true);
  jest.advanceTimersByTime(2000);
  act(() => hideRecentsForHome());
  expect(open).toBe(false);
  act(() => hideRecents());
  jest.useRealTimers();
});

test('the built-in Dialer is listed with the apps used anywhere', async () => {
  const kit = LauncherKit as unknown as { hasUsageAccess?: () => boolean; getUsedApps?: () => { packageName: string; at: number }[] };
  kit.hasUsageAccess = () => true;
  kit.getUsedApps = () => [{ packageName: 'launcherkit.dialer', at: 1000 }];
  let screen!: ReturnType<typeof create>;
  await act(async () => void (screen = create(<Recents apps={[]} backdrop={backdrop} />)));
  act(() => showRecents());
  expect(screen.root.findAll((n) => n.props.accessibilityLabel === 'Open Phone').length).toBeGreaterThan(0);
  act(() => screen.unmount());
  delete kit.hasUsageAccess;
  delete kit.getUsedApps;
});

test('Close all goes back to the home screen, and an empty screen lets a tap through', async () => {
  // Time moves only when told to: on a busy computer the screen had gone before it could be looked at.
  jest.useFakeTimers();
  const apps = [{ packageName: 'one', label: 'One' }];
  recordAppOpened('one');
  let open = false;
  const Probe = () => {
    open = useRecentsOpen();
    return null;
  };
  let tree!: ReturnType<typeof create>;
  act(() => void create(<Probe />));
  await act(async () => void (tree = create(<Recents apps={apps} backdrop={backdrop} />)));
  act(() => showRecentsForPhone());
  const closeAll = tree.root.findAll((n) => n.props.accessibilityLabel === 'Close all' && typeof n.props.onPress === 'function')[0];
  await act(async () => closeAll.props.onPress());
  expect(open).toBe(false);
  expect(tree.root.findAll((n) => n.props.pointerEvents === 'none').length).toBeGreaterThan(0);
  // Its way out is over, and so are the two frames showRecentsForPhone waits for.
  act(() => void jest.advanceTimersByTime(1000));
  expect(tree.toJSON()).toBeNull();
  act(() => tree.unmount());
  jest.useRealTimers();
});

/** The screen with two apps on it, opened. */
async function opened() {
  const apps = [
    { packageName: 'one', label: 'One' },
    { packageName: 'two', label: 'Two' },
  ];
  for (const a of apps) recordAppOpened(a.packageName);
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(<Recents apps={apps} backdrop={backdrop} />)));
  expect(tree.toJSON()).toBeNull();
  act(() => showRecents());
  const named = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  /** The screen as a whole. */
  const page = () => tree.root.findAll((n) => n.props.needsOffscreenAlphaCompositing && typeof n.type === 'string')[0];
  return { tree, named, page };
}

test('it goes softly: still drawn while it fades, and in nobody’s way', async () => {
  jest.useFakeTimers();
  const { tree, named, page } = await opened();
  act(() => named('Back to home screen').props.onPress());
  expect(page().props.pointerEvents).toBe('none');
  act(() => jest.advanceTimersByTime(1000));
  expect(tree.toJSON()).toBeNull();
  // Opened again while it goes: it stays.
  act(() => showRecents());
  act(() => hideRecents());
  act(() => showRecents());
  act(() => jest.advanceTimersByTime(1000));
  expect(page().props.pointerEvents).toBe('auto');
  act(() => tree.unmount());
  jest.useRealTimers();
});

test('an app opened from it lies over it, and the home screen is not seen in between', async () => {
  jest.useFakeTimers();
  let change!: (state: string) => void;
  const remove = jest.fn();
  jest.mocked(AppState.addEventListener).mockImplementation((_, f) => {
    change = f as typeof change;
    return { remove } as never;
  });
  const { tree, named, page } = await opened();
  act(() => named('Open One').props.onPress({ currentTarget: null }));
  expect(mockOpened).toHaveBeenLastCalledWith('one');
  // Still there, and a second tap does nothing.
  expect(named('Open One')).toBeTruthy();
  expect(page().props.onStartShouldSetResponderCapture()).toBe(true);
  act(() => change('background'));
  expect(tree.toJSON()).toBeNull();
  expect(remove).toHaveBeenCalled();
  // An app that never comes: it goes by itself.
  act(() => showRecents());
  act(() => named('Open Two').props.onPress({ currentTarget: null }));
  act(() => jest.advanceTimersByTime(600));
  expect(named('Open Two')).toBeTruthy();
  act(() => jest.advanceTimersByTime(400));
  expect(page().props.pointerEvents).toBe('none');
  act(() => jest.advanceTimersByTime(1000));
  expect(tree.toJSON()).toBeNull();
  act(() => tree.unmount());
  jest.useRealTimers();
});

test('Android is asked what was used while the finger rests, and not again as the list opens', () => {
  const kit = LauncherKit as unknown as { hasUsageAccess?: () => boolean; getUsedApps?: () => { packageName: string; at: number }[] };
  const ask = jest.fn(() => [{ packageName: 'com.seen', at: 5 }]);
  kit.hasUsageAccess = () => true;
  kit.getUsedApps = ask;
  const now = jest.spyOn(Date, 'now');
  now.mockReturnValue(1_000_000);
  readAhead();
  now.mockReturnValue(1_000_300);
  expect(recentPackages()).toEqual(['com.seen']);
  expect(ask).toHaveBeenCalledTimes(1);
  // Read long ago: asked again.
  now.mockReturnValue(1_009_000);
  recentPackages();
  expect(ask).toHaveBeenCalledTimes(2);
  now.mockRestore();
  delete kit.hasUsageAccess;
  delete kit.getUsedApps;
});

test('the phone side opens its own list where it can; else the page drawn here opens', async () => {
  const kit = LauncherKit as unknown as { openRecents?: () => boolean };
  let can = true;
  const asked = jest.fn(() => can);
  kit.openRecents = asked;
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(<Recents apps={[]} backdrop={backdrop} />)));
  act(() => showRecents());
  expect(asked).toHaveBeenCalledTimes(1);
  expect(tree.toJSON()).toBeNull();
  can = false;
  act(() => showRecents());
  expect(tree.toJSON()).not.toBeNull();
  act(() => tree.unmount());
  delete kit.openRecents;
});

test('a card thrown up is closed, one pulled down is locked and then stays', async () => {
  jest.useFakeTimers();
  const made = jest.spyOn(PanResponder, 'create');
  const { tree } = await opened();
  const e = {} as GestureResponderEvent;
  const g = (dy: number, vy = 0, dx = 0) => ({ dx, dy, vx: 0, vy }) as PanResponderGestureState;
  /** A finger on the card in front, the first one drawn; `newest`: its answers were made anew. */
  const pull = (dy: number, vy = 0, newest = false) => {
    const [pan] = newest ? made.mock.calls.at(-1)! : made.mock.calls[0];
    act(() => {
      pan.onPanResponderMove!(e, g(dy));
      pan.onPanResponderRelease!(e, g(dy, vy));
    });
    act(() => void jest.advanceTimersByTime(3000));
  };
  const [front] = made.mock.calls[0];
  expect([front.onMoveShouldSetPanResponder!(e, g(-20)), front.onMoveShouldSetPanResponder!(e, g(-20, 0, 40))]).toEqual([true, false]);
  // Too little, either way: it goes back to its place.
  pull(-20);
  pull(20);
  expect([recentPackages(), lockedRecents()]).toEqual([['two', 'one'], []]);
  pull(140);
  expect(lockedRecents()).toEqual(['two']);
  pull(-300, -2, true);
  expect(recentPackages()).toEqual(['two', 'one']);
  pull(140, 0, true);
  expect(lockedRecents()).toEqual([]);
  pull(-200, 0, true);
  expect(recentPackages()).toEqual(['one']);
  act(() => tree.unmount());
  made.mockRestore();
  jest.useRealTimers();
});
