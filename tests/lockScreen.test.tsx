import { act, create } from 'react-test-renderer';
import { createElement } from 'react';

import { shared as mockFake } from './helpers';

const mockTorch = jest.fn(() => true);
// Jest's own stand-in for the phone's files answers nothing; the photo's files are tested in lockPhoto.test.ts.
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
    getNotifications: () => [
      { key: 'a', packageName: 'p', title: 'Ravi', text: 'At 6?', postTime: 0 },
      { key: 'b', packageName: 'p', title: 'Vault', text: '', postTime: 0, secret: true },
    ],
    getInstalledAppsAsync: async () => [{ packageName: 'p', label: 'Chat' }],
    getAppIconAsync: async () => '',
    getNowPlaying: () => null,
    getNextEventAsync: async () => null,
    getLocationAsync: async () => null,
    supportsNotificationActions: () => true,
    dismissNotification: jest.fn(() => true),
    haptic: () => true,
    toggleTorch: () => mockTorch(),
    openCamera: () => true,
    unlockLockScreen: jest.fn(),
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
}));

import { addScreen, chooseScreen, loadScreens, removeScreen, DEFAULT_LOCK, editorAsked, askForEditor, loadLock, lockScreenShown, normalizeLock, saveLock, STYLES, WIDGETS } from '../src/lockscreen/config';
import { LockEditor } from '../src/lockscreen/LockEditor';
import { hasWaves } from '../src/lockscreen/config';
import { wavePath } from '../src/lockscreen/Waves';
import { LockScreen } from '../src/lockscreen/LockScreen';

beforeEach(() => mockFake.store.clear());

type Tree = ReturnType<typeof create>;
const trees: Tree[] = [];
afterEach(() => trees.splice(0).forEach((t) => act(() => t.unmount())));

async function draw(element: ReturnType<typeof createElement>) {
  let tree!: Tree;
  await act(async () => void (tree = create(element)));
  trees.push(tree);
  return tree;
}
const text = (tree: Tree) => JSON.stringify(tree.toJSON());
const button = (tree: Tree, label: string) =>
  tree.root.findAll(
    (n) => !!n.props.onPress && (n.props.accessibilityLabel === label || n.findAll((c) => c.props.children === label).length > 0),
  )[0];

test('saved settings are made whole, and dropped choices fall back', () => {
  expect(loadLock()).toEqual(DEFAULT_LOCK);
  const got = normalizeLock({ version: 5, style: 'compact', clockSize: 999, widgets: ['alarm', 'date', 'date'], left: 'dnd', wallpaper: 'nope' });
  expect(got).toMatchObject({ style: 'compact', clockSize: 210, widgets: ['date'], left: DEFAULT_LOCK.left, wallpaper: 'ripples' });
});

test.each(STYLES.map((s) => s.id))('the %s clock style draws with its widgets', async (style) => {
  const preset = STYLES.find((s) => s.id === style)!.preset;
  const tree = await draw(createElement(LockScreen, { config: { ...DEFAULT_LOCK, ...preset, style, widgets: WIDGETS.slice(0, 4).map((w) => w.id) } }));
  expect(text(tree)).toContain('50%');
});

test('notification text stays hidden unless chosen, and secret ones never show', async () => {
  const hidden = await draw(createElement(LockScreen, { config: DEFAULT_LOCK }));
  expect(text(hidden)).toContain('Chat');
  expect(text(hidden)).not.toContain('Ravi');
  const shown = await draw(createElement(LockScreen, { config: { ...DEFAULT_LOCK, privacy: 'show' } }));
  expect(text(shown)).toContain('Ravi');
  expect(text(shown)).not.toContain('Vault');
});

test('Clear all clears on the phone, and the torch button lights the torch', async () => {
  const { LauncherKit } = jest.requireMock('../modules/launcher-kit');
  const tree = await draw(createElement(LockScreen, { config: { ...DEFAULT_LOCK, notes: 'list' } }));
  act(() => button(tree, 'Torch').props.onPress());
  expect(mockTorch).toHaveBeenCalled();
  act(() => button(tree, 'Clear all notifications').props.onPress());
  expect(LauncherKit.dismissNotification).toHaveBeenCalledWith('a');
});

test('the editor saves each choice at once', async () => {
  saveLock(DEFAULT_LOCK);
  const tree = await draw(createElement(LockEditor, { onClose: () => {} }));
  // The saved screens as cards, then the screen itself, then a list for the rest.
  act(() => button(tree, 'Customize').props.onPress());
  act(() => button(tree, 'More').props.onPress());
  act(() => button(tree, 'Clock').props.onPress());
  act(() => button(tree, 'Tall solid').props.onPress());
  expect(loadLock()).toMatchObject({ style: 'tall' });
  act(() => button(tree, 'Back').props.onPress());
  act(() => button(tree, 'Background').props.onPress());
  act(() => button(tree, 'Dusk peaks').props.onPress());
  expect(loadLock().wallpaper).toBe('peaks-dusk');
  act(() => button(tree, 'Back').props.onPress());
  act(() => button(tree, 'Widgets').props.onPress());
  act(() => button(tree, '＋ World clock').props.onPress());
  expect(loadLock().widgets).toContain('world');
});

test('the request for the editor runs out', () => {
  expect(editorAsked()).toBe(false);
  askForEditor();
  expect(editorAsked()).toBe(true);
  // Not while the lock screen is still up.
  const gone = lockScreenShown();
  expect(editorAsked()).toBe(false);
  gone();
  expect(editorAsked()).toBe(true);
});

test('an older save with no background of its own moves to the waves once; choosing “Same as home” afterwards stays', () => {
  expect(normalizeLock({ wallpaper: 'same' }).wallpaper).toBe('ripples');
  expect(normalizeLock({ wallpaper: 'dunes' }).wallpaper).toBe('dunes');
  expect(normalizeLock(normalizeLock({ version: 2, wallpaper: 'same' })).wallpaper).toBe('same');
});

test('a clock style that is gone becomes the usual one, keeping the colour', () => {
  expect(normalizeLock({ version: 5, style: 'stacked', color: 'rose', font: 'light', clockSize: 56 })).toMatchObject({ style: 'rounded', color: 'rose', font: 'stretch', clockSize: 120 });
  // A save from before the rounded glass clock takes it once; what is chosen afterwards stays.
  expect(normalizeLock({ version: 4, style: 'tall', color: 'rose' })).toMatchObject({ style: 'rounded', color: 'lilac' });
  expect(normalizeLock({ version: 5, style: 'tall', color: 'rose' })).toMatchObject({ style: 'tall', color: 'rose' });
});

test('editing on the screen: widgets and buttons are added, moved and taken off, and Cancel puts it back', async () => {
  saveLock(DEFAULT_LOCK);
  const tree = await draw(createElement(LockEditor, { onClose: () => {} }));
  act(() => button(tree, 'Customize').props.onPress());
  act(() => button(tree, 'Add widgets').props.onPress());
  act(() => button(tree, 'Add Battery').props.onPress());
  act(() => button(tree, 'Add World clock').props.onPress());
  expect(loadLock().widgets).toEqual(['battery', 'world']);
  act(() => button(tree, 'Close widgets').props.onPress());
  act(() => button(tree, 'Move widgets under the clock').props.onPress());
  expect(loadLock().widgetsAt).toBe('top');
  act(() => button(tree, 'Remove Battery').props.onPress());
  act(() => button(tree, 'Remove left button').props.onPress());
  expect(loadLock()).toMatchObject({ widgets: ['world'], left: 'none' });
  act(() => button(tree, 'Cancel').props.onPress());
  expect(loadLock()).toEqual(DEFAULT_LOCK);
});

test('tapping the clock while editing opens its font and colour; style and motion stay in their sections', async () => {
  saveLock(DEFAULT_LOCK);
  const tree = await draw(createElement(LockEditor, { onClose: () => {} }));
  act(() => button(tree, 'Customize').props.onPress());
  act(() => button(tree, 'Font and colour').props.onPress());
  act(() => button(tree, 'Rose').props.onPress());
  act(() => button(tree, 'Close font and colour').props.onPress());
  // The style is under More, not on this panel.
  act(() => button(tree, 'More').props.onPress());
  act(() => button(tree, 'Clock').props.onPress());
  act(() => button(tree, 'Outline').props.onPress());
  act(() => button(tree, 'Back').props.onPress());
  act(() => button(tree, 'Back').props.onPress());
  act(() => button(tree, 'Wallpaper').props.onPress());
  act(() => button(tree, 'Depth effect').props.onPress());
  expect(loadLock()).toMatchObject({ style: 'outline', color: 'rose', depth: false, live: true });
  act(() => button(tree, 'Close wallpaper').props.onPress());
  act(() => button(tree, 'Edit date').props.onPress());
  act(() => button(tree, 'Hidden').props.onPress());
  expect(loadLock().date).toBe('hidden');
  act(() => button(tree, 'Close date').props.onPress());
  act(() => button(tree, 'Done').props.onPress());
  act(() => button(tree, 'Add a screen').props.onPress());
  expect(loadScreens().screens).toHaveLength(2);
});

test('each new wave is one seamless repeat, and a photo gets none', () => {
  // The line at one width and at the next is the same height, so sliding one width shows no jump.
  expect(wavePath(100, 200, 0.37, 0.555)).toContain('7 74');
  expect(wavePath(100, 200, 0.37, 0.555)).toContain('147 74');
  expect(hasWaves(DEFAULT_LOCK)).toBe(true);
  expect(hasWaves({ ...DEFAULT_LOCK, wallpaper: 'photo' })).toBe(false);
  expect(hasWaves({ ...DEFAULT_LOCK, depth: false, live: false })).toBe(false);
});

test('depth on your own photo: it is cut out on the phone, shared by the screens that show it', async () => {
  const { LauncherKit } = jest.requireMock('../modules/launcher-kit');
  LauncherKit.cutOutLockPhotoAsync = jest.fn(() => Promise.resolve('file:///front.png'));
  saveLock({ ...DEFAULT_LOCK, wallpaper: 'photo', photo: 'file:///photo.jpg' });
  const tree = await draw(createElement(LockEditor, { onClose: () => {} }));
  act(() => button(tree, 'Customize').props.onPress());
  act(() => button(tree, 'Wallpaper').props.onPress());
  await act(async () => {
    button(tree, 'Depth effect').props.onPress();
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
  expect(loadLock()).toMatchObject({ cutout: 'file:///front.png', depth: true });
  delete LauncherKit.cutOutLockPhotoAsync;
});

test('saved screens: each keeps its own settings, at most three, and one can be deleted', () => {
  saveLock({ ...DEFAULT_LOCK, color: 'peach' });
  addScreen();
  saveLock({ ...loadLock(), color: 'mint' });
  addScreen();
  addScreen();
  expect(loadScreens().screens.map((s) => s.color)).toEqual(['peach', 'mint', 'mint']);
  chooseScreen(0);
  expect(loadLock().color).toBe('peach');
  removeScreen(0);
  expect(loadScreens().screens.map((s) => s.color)).toEqual(['mint', 'mint']);
  expect(loadLock().color).toBe('mint');
});
