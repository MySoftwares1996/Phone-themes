import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { AppNotification } from '../modules/launcher-kit';
import { IconsPopup, inOrder } from '../src/controlcenter/IconsPopup';
import { shared as mockFake } from './helpers';

const note = (key: string, packageName: string, postTime: number, more: Partial<AppNotification> = {}) =>
  ({ key, packageName, postTime, title: `Title ${key}`, text: `Text ${key}`, appName: packageName, clearable: true, icon: 'data:,', ...more }) as AppNotification;
const mockNotes = [note('a', 'mail', 10), note('b', 'chat', 30), note('c', 'mail', 40), note('d', 'bank', 20), note('e', 'noisy', 50)];

const mockTaken: string[] = [];
jest.mock('../modules/launcher-kit', () => ({
  get LauncherKit() {
    return require('./helpers').shared.kit;
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 40, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/hooks/useNotifications', () => ({ useNotifications: () => mockNotes }));
jest.mock('../src/controlcenter/muted', () => ({ useMutedApps: () => [{ packageName: 'noisy' }] }));
jest.mock('../src/controlcenter/NcLook', () => ({ loadNc: () => ({ hidden: ['bank'] }) }));
jest.mock('../src/controlcenter/Now', () => ({
  takeOff: (those: AppNotification[]) => (mockTaken.push(...those.map((n) => n.key)), those),
  byApp: (items: AppNotification[]) => [...new Set(items.map((n) => n.packageName))].map((app) => items.filter((n) => n.packageName === app)),
}));

test('the app with the newest one first, each app together', () => {
  expect(inOrder(mockNotes).map((n) => n.key)).toEqual(['e', 'c', 'a', 'b', 'd']);
});

describe('the window', () => {
  let tree: ReactTestRenderer;
  const onClose = jest.fn();
  const mockOpen = jest.fn((_key: string) => true);
  const lines = () => tree.root.findAll((n) => typeof n.props?.accessibilityLabel === 'string' && !!n.props.onPress && n.props.accessibilityLabel !== 'Close').map((n) => n.props.accessibilityLabel as string);
  const press = (label: string) => act(async () => tree.root.findAll((n) => n.props?.accessibilityLabel === label && !!n.props.onPress)[0].props.onPress({}));
  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    (mockFake.kit as unknown as { openNotification: typeof mockOpen }).openNotification = mockOpen;
    await act(async () => void (tree = create(createElement(IconsPopup, { onClose }))));
  });
  afterEach(() => {
    act(() => tree.unmount());
    jest.useRealTimers();
  });

  test('lists what the icons stand for; not of a blocked app, and no words that are to be hidden', () => {
    const said = [...new Set(lines())].filter((l) => l.includes('.'));
    expect(said).toHaveLength(4);
    expect(said.join()).not.toContain('Title e');
    expect(said.join()).toContain('bank.');
    expect(said.join()).not.toContain('Text d');
  });

  test('as cards and by app the same ones are there', async () => {
    await press('Cards');
    expect(new Set(lines().filter((l) => l.startsWith('Title')))).toEqual(new Set(['Title c. Text c', 'Title a. Text a', 'Title b. Text b']));
    await press('By app');
    expect(lines()).toContain('mail, 2');
    expect(lines()).not.toContain('Title b. Text b');
    await press('chat, 1');
    expect(lines()).toContain('Title b. Text b');
    await press('List');
  });

  test('the one that is chosen opens, and only that', async () => {
    await press('Title b. Text b');
    expect(mockOpen.mock.calls).toEqual([['b']]);
  });

  test('one is cleared by itself, in the list and under its app; the others stay', async () => {
    const clear = (label: string) =>
      act(async () => tree.root.findAll((n) => n.props?.accessibilityLabel === label && !!n.props.onAccessibilityAction)[0].props.onAccessibilityAction({ nativeEvent: { actionName: 'clear' } }));
    await clear('Title b. Text b');
    expect(mockTaken).toEqual(['b']);
    await act(async () => void jest.advanceTimersByTime(1500));
    expect(lines()).not.toContain('Title b. Text b');
    expect(lines()).toContain('Title c. Text c');
    expect(mockOpen).not.toHaveBeenCalled();
  });

  test('a tap beside it closes it once', async () => {
    await press('Close');
    await press('Close');
    await act(async () => void jest.advanceTimersByTime(3000));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
