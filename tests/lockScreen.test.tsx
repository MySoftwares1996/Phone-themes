import { act, create } from 'react-test-renderer';
import { createElement } from 'react';
import { StyleSheet } from 'react-native';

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
// Panels come and go at once here.
jest.mock('../src/design/slide', () => ({
  slide: (value: { setValue: (v: number) => void }, to: number, done?: () => void) => {
    value.setValue(to);
    done?.();
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaInsetsContext: require('react').createContext(null),
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
}));

import { addScreen, chooseScreen, loadScreens, removeScreen, DEFAULT_LOCK, editorAsked, askForEditor, loadLock, lockScreenShown, normalizeLock, saveLock, DATES, STYLES, WIDGETS } from '../src/lockscreen/config';
import { LockEditor } from '../src/lockscreen/LockEditor';
import { LockScreen } from '../src/lockscreen/LockScreen';
import { SavedScreens } from '../src/lockscreen/SavedScreens';
import { CHOICES, nameOf } from '../src/wallpaper/tiles';
import { WALLPAPERS } from '../src/wallpaper/wallpapers';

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
/** By its spoken name, or else by the words on it. An open panel is drawn last, so of several the last is meant. */
const button = (tree: Tree, label: string) => {
  const all = tree.root.findAll((n) => !!n.props.onPress && n.props.accessibilityLabel === label);
  return all.length ? all[all.length - 1] : tree.root.findAll((n) => !!n.props.onPress && n.findAll((c) => c.props.children === label).length > 0)[0];
};
const tap = async (tree: Tree, label: string) => {
  const hit = button(tree, label);
  if (!hit) throw new Error(`no button "${label}"`);
  await act(async () => hit.props.onPress());
};
const until = async (done: () => boolean) => {
  for (let i = 0; i < 60 && !done(); i++) await act(async () => void (await new Promise((go) => setTimeout(go, 50))));
};
/** Whether the lock screen has pictures of a wallpaper up, and which layers. */
const layers = (tree: Tree, id: string) => {
  const w = WALLPAPERS.find((x) => x.id === id)!;
  const shown = tree.root.findAll((n) => typeof n.type === 'string' && n.props.source !== undefined).map((n) => n.props.source);
  return { back: shown.includes(w.back), front: shown.filter((s) => s === w.front).length, edge: shown.filter((s) => s === w.edge).length };
};

test('saved settings are made whole, and dropped choices fall back', () => {
  expect(loadLock()).toEqual(DEFAULT_LOCK);
  const got = normalizeLock({ version: 6, style: 'small', clockSize: 999, widgets: ['alarm', 'date', 'date'], left: 'dnd', wallpaper: 'nope' });
  expect(got).toMatchObject({ style: 'small', clockSize: 320, widgets: ['date'], left: DEFAULT_LOCK.left, wallpaper: 'glass-burgundy' });
});

test.each(STYLES.map((s) => s.id))('the %s clock style draws with its widgets', async (style) => {
  const preset = STYLES.find((s) => s.id === style)!.preset;
  const tree = await draw(createElement(LockScreen, { config: { ...DEFAULT_LOCK, ...preset, style, widgets: WIDGETS.slice(0, 4).map((w) => w.id) } }));
  expect(text(tree)).toContain('50%');
});

test('of what cannot be swiped away only an alarm that rings is on the lock screen, and “Clear all” does not hide it', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const before = kit.getNotifications;
  const kept = (key: string, title: string, more: object) => ({ key, packageName: key, appName: title, title, text: '', postTime: 0, clearable: false, ...more });
  kit.getNotifications = () => [...before(), kept('film', 'Download', {}), kept('ring', 'Medicine', { rings: true }), kept('wake', 'Wake up', { actions: [{ index: 0, title: 'Snooze', reply: false }] })];
  try {
    const tree = await draw(createElement(LockScreen, { config: { ...DEFAULT_LOCK, notes: 'list', privacy: 'show' } }));
    expect(['Ravi', 'Download', 'Medicine', 'Wake up'].map((w) => text(tree).includes(w))).toEqual([true, false, true, true]);
    act(() => button(tree, 'Clear all notifications').props.onPress());
    expect(['Ravi', 'Medicine', 'Wake up'].map((w) => text(tree).includes(w))).toEqual([false, true, true]);
  } finally {
    kit.getNotifications = before;
  }
});

test('a ringing alarm has its own card with Stop on it, however notifications are shown', async () => {
  const kit = jest.requireMock('../modules/launcher-kit').LauncherKit;
  const before = kit.getNotifications;
  const actions = [{ index: 0, title: 'Snooze', reply: false }, { index: 1, title: 'Stop', reply: false }];
  kit.getNotifications = () => [...before(), { key: 'ring', packageName: 'r', appName: 'To do', title: 'Water the plants', text: '', postTime: 0, clearable: false, rings: true, actions }];
  try {
    for (const [notes, privacy] of [['stack', 'hide'], ['count', 'none']] as const) {
      const tree = await draw(createElement(LockScreen, { config: { ...DEFAULT_LOCK, notes, privacy } }));
      expect(button(tree, 'Stop')).toBeTruthy();
      expect(button(tree, 'Snooze')).toBeTruthy();
      expect(text(tree)).not.toContain('Water the plants');
    }
  } finally {
    kit.getNotifications = before;
  }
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

test('the editor has every wallpaper in sight at once, with the name of the one in use', async () => {
  saveLock(DEFAULT_LOCK);
  const tree = await draw(createElement(LockEditor, { onClose: () => {} }));
  await tap(tree, 'Wallpaper');
  for (const choice of CHOICES) expect(button(tree, nameOf(choice))).toBeTruthy();
  expect(tree.root.findAll((n) => n.props.horizontal === true)).toHaveLength(0);
  const named = () => CHOICES.map(nameOf).filter((name) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.children === name).length > 0);
  expect(named()).toEqual(['Burgundy']);
  await tap(tree, 'Marigold');
  expect(loadLock().wallpaper).toBe('petals-marigold');
  expect(named()).toEqual(['Marigold']);
});

test('the editor saves each choice at once', async () => {
  saveLock(DEFAULT_LOCK);
  const tree = await draw(createElement(LockEditor, { onClose: () => {} }));
  // Four things to change, by name at the foot; each opens one small panel.
  await tap(tree, 'Clock');
  await tap(tree, 'Serif');
  await tap(tree, 'Two lines');
  expect(loadLock()).toMatchObject({ font: 'serif', style: 'lines', clockSize: 250 });
  await tap(tree, 'Colour');
  await tap(tree, 'Neon');
  expect(loadLock().finish).toBe('neon');
  await tap(tree, 'Done');
  await tap(tree, 'Wallpaper');
  await tap(tree, 'Coral');
  expect(loadLock().wallpaper).toBe('petals-coral');
  await tap(tree, 'Done');
  await tap(tree, 'Widgets');
  await tap(tree, 'Add World clock');
  expect(loadLock().widgets).toEqual(['world']);
  // The city is on the widget's own row.
  await tap(tree, 'World clock city: London');
  await tap(tree, 'India');
  expect(loadLock().worldZone).toBe('Asia/Kolkata');
  await tap(tree, 'At the foot');
  await tap(tree, 'Under the clock');
  expect(loadLock().widgetsAt).toBe('top');
  await tap(tree, 'Done');
  await tap(tree, 'Buttons');
  await tap(tree, 'Timer');
  await tap(tree, 'Right');
  await tap(tree, 'Calculator');
  expect(loadLock()).toMatchObject({ left: 'timer', right: 'calculator' });
});

test('on the small clock the names of its parts lie over their boxes, on one line', async () => {
  const names = async (style: 'small' | 'big') => {
    saveLock({ ...DEFAULT_LOCK, style });
    const tree = await draw(createElement(LockEditor, { onClose: () => {} }));
    return ['Date', 'Clock'].map((name) => {
      // The one on the part itself: the button at the foot of the page is called "Clock" too, but is no tag.
      const word = tree.root.findAll((n) => typeof n.type === 'string' && n.props.children === name && StyleSheet.flatten(n.props.style)?.fontSize === 13 && StyleSheet.flatten(n.props.style)?.fontWeight === '700')[0];
      expect(word.props.numberOfLines).toBe(1);
      for (let n = word.parent; n; n = n.parent) {
        const at = StyleSheet.flatten(n.props.style);
        if (at?.position === 'absolute') return { top: at.top, wider: (at.left ?? 0) < 0 };
      }
      return null;
    });
  };
  // Its box is hardly larger than the name, which broke in two there and hid the time.
  expect(await names('small')).toEqual([{ top: -24, wider: true }, { top: -24, wider: true }]);
  expect(await names('big')).toEqual([{ top: -10, wider: false }, { top: -10, wider: false }]);
});

test('no more than five widgets: the others wait until one is taken off', async () => {
  saveLock({ ...DEFAULT_LOCK, widgets: WIDGETS.slice(0, 5).map((w) => w.id) });
  const tree = await draw(createElement(LockEditor, { onClose: () => {} }));
  await tap(tree, 'Widgets');
  expect(button(tree, 'Add Steps').props.disabled).toBe(true);
  await tap(tree, 'Remove Weather');
  expect(button(tree, 'Add Steps').props.disabled).toBe(false);
  await tap(tree, 'Add Steps');
  expect(loadLock().widgets).toEqual(['battery', 'buds', 'event', 'world', 'steps']);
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

test('an older save gets the picture nearest to its scene; “Same as home” and a photo stay', () => {
  expect(normalizeLock({ wallpaper: 'same' }).wallpaper).toBe('glass-burgundy');
  expect(normalizeLock({ wallpaper: 'dunes' }).wallpaper).toBe('glass-silver');
  expect(normalizeLock({ wallpaper: 'toString' }).wallpaper).toBe('glass-burgundy');
  expect(normalizeLock(normalizeLock({ version: 2, wallpaper: 'same' })).wallpaper).toBe('same');
  expect(normalizeLock({ wallpaper: 'photo', photo: 'file:///mine.jpg' })).toMatchObject({ wallpaper: 'photo', photo: 'file:///mine.jpg' });
  for (const w of WALLPAPERS) expect(normalizeLock({ wallpaper: w.id }).wallpaper).toBe(w.id);
});

test('a clock from before becomes the new one nearest to it, keeping colour, date and all else', () => {
  const old = (style: string, more = {}) => normalizeLock({ version: 5, style, color: 'rose', date: 'below', font: 'stretch', weight: 'light', clockSize: 120, ...more });
  expect(old('rounded')).toMatchObject({ style: 'big', font: 'sleek', finish: 'glass', clarity: 0.5, weight: 'regular', clockSize: 184, color: 'rose', date: 'below', version: 8 });
  expect(old('tallGlass')).toMatchObject({ style: 'big', font: 'sleek', finish: 'glass', weight: 'regular', clockSize: 264 });
  expect(old('tall', { font: 'serif', weight: 'bold', finish: 'texture' })).toMatchObject({ font: 'serif', finish: 'fade', weight: 'heavy' });
  expect(old('compact')).toMatchObject({ style: 'small', font: 'classic' });
  expect(old('side')).toMatchObject({ style: 'lines', clockSize: 264 });
  expect(['serif', 'outline', 'neon', 'duo', 'digital'].map((s) => [old(s).font, old(s).finish].join(' '))).toEqual(['serif solid', 'classic outline', 'tube neon', 'classic duo', 'dots solid']);
  // One that was gone already, and what is no style at all: the usual one.
  for (const gone of ['stacked', 'toString']) expect(old(gone, { clockSize: 56 })).toMatchObject({ style: 'big', font: 'sleek', finish: 'glass', color: 'rose', clockSize: 184 });
  // A save from before the rounded glass clock takes that once; what is chosen afterwards stays.
  expect(normalizeLock({ version: 4, style: 'tall', color: 'rose' })).toMatchObject({ font: 'sleek', finish: 'glass', color: 'wallpaper' });
  const now = normalizeLock({ ...DEFAULT_LOCK, style: 'lines', font: 'telugu', finish: 'duo', date: 'leaf' });
  expect(normalizeLock(now)).toEqual(now);
});

test.each(DATES.map((d) => d.id))('the date as “%s” is there with the clock, once', async (date) => {
  const tree = await draw(createElement(LockScreen, { config: { ...DEFAULT_LOCK, date } }));
  const said = tree.root.findAll((n) => typeof n.type === 'string' && typeof n.props.accessibilityLabel === 'string').map((n) => n.props.accessibilityLabel as string);
  expect(said.some((l) => /^\d{1,2}:\d\d$/.test(l))).toBe(true);
  expect(said.filter((l) => /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(l))).toHaveLength(date === 'hidden' ? 0 : 1);
});

test('editing on the screen: widgets and buttons are added, moved and taken off, and Cancel puts it back', async () => {
  saveLock(DEFAULT_LOCK);
  const onClose = jest.fn();
  const tree = await draw(createElement(LockEditor, { onClose }));
  await tap(tree, 'Add widgets');
  await tap(tree, 'Add Battery');
  await tap(tree, 'Add World clock');
  expect(loadLock().widgets).toEqual(['battery', 'world']);
  // A tap on the lock screen above the panel shuts it too.
  await tap(tree, 'Close Widgets  2 of 5');
  await tap(tree, 'Move widgets under the clock');
  expect(loadLock().widgetsAt).toBe('top');
  await tap(tree, 'Remove Battery');
  await tap(tree, 'Remove left button');
  expect(loadLock()).toMatchObject({ widgets: ['world'], left: 'none' });
  // An empty corner opens the buttons at its own side.
  await tap(tree, 'Remove right button');
  await tap(tree, 'Add right button');
  await tap(tree, 'Recorder');
  expect(loadLock()).toMatchObject({ left: 'none', right: 'recorder' });
  await tap(tree, 'Done');
  expect(onClose).not.toHaveBeenCalled();
  await tap(tree, 'Cancel');
  // It goes back into its small picture first.
  await until(() => onClose.mock.calls.length > 0);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(loadLock()).toEqual(DEFAULT_LOCK);
});

test('a tap on the clock or the date opens the panel for it', async () => {
  saveLock(DEFAULT_LOCK);
  const onClose = jest.fn();
  const tree = await draw(createElement(LockEditor, { onClose }));
  await tap(tree, 'Font and colour');
  await tap(tree, 'Dots');
  // One panel for the whole clock, in four short parts.
  await tap(tree, 'Colour');
  await tap(tree, 'My own colour');
  await tap(tree, 'Rose');
  await tap(tree, 'Size');
  await tap(tree, 'Place: Middle');
  await tap(tree, 'Done');
  await tap(tree, 'Wallpaper');
  await tap(tree, 'Depth');
  await tap(tree, 'Slow movement');
  expect(loadLock()).toMatchObject({ font: 'dots', color: 'rose', position: 'middle', depth: false, live: false });
  await tap(tree, 'Done');
  await tap(tree, 'Edit date');
  await tap(tree, 'Hidden');
  expect(loadLock().date).toBe('hidden');
  await tap(tree, '24-hour clock');
  expect(loadLock().hour24).toBe(true);
  await tap(tree, 'Done');
  await tap(tree, 'Done');
  // It goes back into its small picture first.
  await until(() => onClose.mock.calls.length > 0);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('the small clock has no size to change, and says so', async () => {
  saveLock({ ...DEFAULT_LOCK, style: 'small' });
  const tree = await draw(createElement(LockEditor, { onClose: () => {} }));
  await tap(tree, 'Clock');
  await tap(tree, 'Size');
  expect(text(tree)).toContain('This clock is always small');
});

test('the saved screens side by side: a tap on another puts it in use, on the one in use opens the editor', async () => {
  saveLock({ ...DEFAULT_LOCK, color: 'peach' });
  const onEdit = jest.fn();
  const tree = await draw(createElement(SavedScreens, { onEdit }));
  await tap(tree, 'New lock screen');
  expect(loadScreens()).toMatchObject({ at: 1, screens: [{ color: 'peach' }, { color: 'peach' }] });
  await tap(tree, 'Lock screen 1');
  expect(loadScreens().at).toBe(0);
  expect(onEdit).not.toHaveBeenCalled();
  await tap(tree, 'Lock screen 1');
  expect(onEdit).toHaveBeenCalledTimes(1);
  await tap(tree, 'New lock screen');
  expect(loadScreens().screens).toHaveLength(3);
  // Three is the most.
  expect(button(tree, 'New lock screen')).toBeUndefined();
});

test('the wallpaper hangs behind the clock, and with depth its front once more before it', async () => {
  // Whatever the hour is as this runs: at night the front has a dark copy of itself on it.
  const day = { ...DEFAULT_LOCK, nightDim: false, glance: false };
  const deep = await draw(createElement(LockScreen, { config: day }));
  expect(layers(deep, 'glass-burgundy')).toEqual({ back: true, front: 1, edge: 1 });
  const dimmed = await draw(createElement(LockScreen, { config: { ...day, dim: 0.3 } }));
  expect(layers(dimmed, 'glass-burgundy')).toEqual({ back: true, front: 1, edge: 2 });
  const flat = await draw(createElement(LockScreen, { config: { ...day, depth: false } }));
  expect(layers(flat, 'glass-burgundy')).toEqual({ back: true, front: 1, edge: 0 });
  const photo = await draw(createElement(LockScreen, { config: { ...day, wallpaper: 'photo', photo: 'file:///mine.jpg', cutout: 'file:///front.png' } }));
  expect(layers(photo, 'glass-burgundy')).toEqual({ back: false, front: 0, edge: 0 });
  expect(text(photo)).toContain('file:///mine.jpg');
  expect(text(photo)).toContain('file:///front.png');
});

test('“Same as home” shows what the home screen shows, a photo of one’s own included', async () => {
  const same = { ...DEFAULT_LOCK, wallpaper: 'same' };
  mockFake.store.set('launcherSettings', JSON.stringify({ wallpaper: 'petals-fern' }));
  expect(layers(await draw(createElement(LockScreen, { config: same })), 'petals-fern').back).toBe(true);
  mockFake.store.set('launcherSettings', JSON.stringify({ theme: 'midnight' }));
  expect(layers(await draw(createElement(LockScreen, { config: same })), 'glass-black').back).toBe(true);
  mockFake.store.set('launcherSettings', JSON.stringify({ wallpaper: 'photo', photo: 'file:///beach.jpg' }));
  expect(text(await draw(createElement(LockScreen, { config: same })))).toContain('file:///beach.jpg');
});

test('depth on your own photo: it is cut out on the phone, shared by the screens that show it', async () => {
  const { LauncherKit } = jest.requireMock('../modules/launcher-kit');
  LauncherKit.cutOutLockPhotoAsync = jest.fn(() => Promise.resolve('file:///front.png'));
  saveLock({ ...DEFAULT_LOCK, wallpaper: 'photo', photo: 'file:///photo.jpg' });
  const tree = await draw(createElement(LockEditor, { onClose: () => {} }));
  await tap(tree, 'Wallpaper');
  const depth = () =>
    act(async () => {
      button(tree, 'Depth').props.onPress();
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
  // It is on from the start, with nothing cut out yet: off, and on again looks for it.
  await depth();
  expect(loadLock()).toMatchObject({ cutout: '', depth: false });
  await depth();
  expect(loadLock()).toMatchObject({ cutout: 'file:///front.png', depth: true });
  // A photo with nothing in it to cut out says so.
  LauncherKit.cutOutLockPhotoAsync = jest.fn(() => Promise.resolve(''));
  saveLock({ ...loadLock(), cutout: '', depth: false });
  const again = await draw(createElement(LockEditor, { onClose: () => {} }));
  await tap(again, 'Wallpaper');
  await act(async () => {
    button(again, 'Depth').props.onPress();
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
  expect(text(again)).toContain('Nothing in this photo can stand before the clock.');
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
