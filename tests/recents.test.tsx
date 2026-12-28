import { act, create } from 'react-test-renderer';
import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { Recents } from '../src/components/Recents';
import { getOpenedApps, recordAppOpened } from '../src/openedApps';
import { LauncherKit } from '../modules/launcher-kit';
import { WALLPAPERS } from '../src/wallpaper/wallpapers';
import { closeAllRecents, closeRecent, hideRecents, hideRecentsForHome, recentPackages, showRecentsForPhone, toggleLocked, useRecentsOpen } from '../src/recents';

Object.assign(mockFake.kit, { getAppIconAsync: () => Promise.resolve('') });
beforeEach(() => mockFake.store.clear());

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
  await act(async () => void (tree = create(<Recents apps={apps} backdrop={{ picture: WALLPAPERS[0], photo: '' }} />)));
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
  await act(async () => void (screen = create(<Recents apps={[]} backdrop={{ picture: WALLPAPERS[0], photo: '' }} />)));
  expect(screen.root.findAll((n) => n.props.accessibilityLabel === 'Open Dialer').length).toBeGreaterThan(0);
  act(() => screen.unmount());
  delete kit.hasUsageAccess;
  delete kit.getUsedApps;
});

test('Close all goes back to the home screen, and an empty screen lets a tap through', async () => {
  const apps = [{ packageName: 'one', label: 'One' }];
  recordAppOpened('one');
  let open = false;
  const Probe = () => {
    open = useRecentsOpen();
    return null;
  };
  let tree!: ReturnType<typeof create>;
  act(() => void create(<Probe />));
  await act(async () => void (tree = create(<Recents apps={apps} backdrop={{ picture: WALLPAPERS[0], photo: '' }} />)));
  act(() => showRecentsForPhone());
  const closeAll = tree.root.findAll((n) => n.props.accessibilityLabel === 'Close all' && typeof n.props.onPress === 'function')[0];
  await act(async () => closeAll.props.onPress());
  expect(open).toBe(false);
  expect(tree.root.findAll((n) => n.props.pointerEvents === 'none').length).toBeGreaterThan(0);
  act(() => tree.unmount());
  // The two frames showRecentsForPhone waits for.
  await new Promise((done) => setTimeout(done, 50));
});
