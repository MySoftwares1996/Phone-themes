import { act, create } from 'react-test-renderer';
import { createElement } from 'react';

import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: {
    ...require('./helpers').shared.kit,
    getPhoneStatus: () => ({ batteryLevel: 50, charging: false }),
    getBudsBattery: () => -1,
    hasNotificationAccess: () => false,
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: unknown }) => children,
  SafeAreaView: ({ children }: { children: unknown }) => children,
}));

import { holdReload, isReloadHeld } from '../src/hooks/updateHold';
import { DEFAULT_LOOKS, LAYOUTS, loadLock, saveLock, sharePhoto } from '../src/lockscreen/config';
import { LockEditor } from '../src/lockscreen/LockEditor';
import { LockFace } from '../src/lockscreen/LockFace';

beforeEach(() => mockFake.store.clear());

test('each layout keeps its own look, and bad saved values fall back', () => {
  expect(loadLock()).toEqual({ layout: 'big', looks: DEFAULT_LOOKS });
  saveLock({ layout: 'analog', looks: { ...DEFAULT_LOOKS, analog: { ...DEFAULT_LOOKS.analog, font: 'mono', size: 5, colour: 'red' } } });
  const got = loadLock();
  expect(got.layout).toBe('analog');
  expect(got.looks.analog).toEqual({ ...DEFAULT_LOOKS.analog, font: 'mono', size: 1 });
  expect(got.looks.big).toEqual(DEFAULT_LOOKS.big);
});

test.each(LAYOUTS)('the %s layout draws', async (layout) => {
  let tree!: ReturnType<typeof create>;
  await act(async () => void (tree = create(createElement(LockFace, { layout, look: DEFAULT_LOOKS[layout] }))));
  expect(tree.toJSON()).toBeTruthy();
  act(() => tree.unmount());
});

test('Done hands back what was changed in the editor', async () => {
  const onDone = jest.fn();
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(createElement(LockEditor, { layout: 'big', start: DEFAULT_LOOKS.big, onDone, onCancel: () => {} }));
  });
  const press = (label: string) =>
    act(() => {
      tree.root
        .findAll((n) => n.props.accessibilityRole === 'button' && !!n.props.onPress && n.findAll((c) => c.props.children === label).length > 0)[0]
        .props.onPress();
    });
  await press('Serif');
  await press('Done');
  expect(onDone).toHaveBeenCalledWith({ ...DEFAULT_LOOKS.big, font: 'serif' });
  act(() => tree.unmount());
});

test('a new picture replaces the old one everywhere it was used, and only there', () => {
  const config = { layout: 'big' as const, looks: { ...DEFAULT_LOOKS, analog: { ...DEFAULT_LOOKS.analog, photo: 'old' } } };
  const got = sharePhoto(config, 'new');
  expect(got.looks.analog.photo).toBe('new');
  expect(got.looks.big.photo).toBeNull();
});

test('an update waits while something holds it', () => {
  const release = holdReload();
  expect(isReloadHeld()).toBe(true);
  release();
  release();
  expect(isReloadHeld()).toBe(false);
});
