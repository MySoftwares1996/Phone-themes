import { act, create } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockNotes: unknown[] = [];
const mockCalls: string[] = [];
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const kit = new Proxy(shared.kit, {
    get: (target: any, name: string) => {
      if (name === 'hasNotificationAccess') return () => true;
      if (name === 'getNotificationsVersion') return () => 1;
      if (name === 'getNotifications') return () => mockNotes.slice();
      if (name === 'dismissAllNotifications') return () => void mockCalls.push('all');
      if (name === 'getAppIconAsync') return () => new Promise(() => {});
      return name in target ? target[name] : () => null;
    },
  });
  return { LauncherKit: kit };
});

import { NotificationCenter } from '../src/components/NotificationCenter';
import type { SheetController } from '../src/hooks/useHomeSheets';
import { PillTile, TILE_FONT_SCALE } from '../src/pixel/QuickTiles';

const metrics = { frame: { x: 0, y: 0, width: 360, height: 791 }, insets: { top: 30, bottom: 16, left: 0, right: 0 } };
const { Animated } = require('react-native');
const controller = () =>
  ({ translateY: new Animated.Value(0), hold: new Animated.Value(0), sheetHandlers: {}, setAtScrollStart: () => {}, isOpen: true }) as unknown as SheetController;

const centre = () => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={metrics}>
        <NotificationCenter controller={controller()} open onClose={() => {}} />
      </SafeAreaProvider>,
    );
  });
  return tree;
};
const clearAll = (tree: ReturnType<typeof create>) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === 'Clear all notifications' && n.props.onPress);

beforeEach(() => {
  jest.useFakeTimers();
  mockNotes.length = 0;
  mockCalls.length = 0;
});
afterEach(() => jest.useRealTimers());

test('Clear all is there only with something to clear, outside the list, and clears', () => {
  const none = centre();
  expect(clearAll(none)).toHaveLength(0);
  act(() => none.unmount());

  mockNotes.push({ key: 'a', packageName: 'x.a', appLabel: 'App', title: 'Hello', text: 'There', postTime: Date.now(), clearable: true });
  const tree = centre();
  const [button] = clearAll(tree);
  for (let p = button.parent; p; p = p.parent) expect(p.props.contentContainerStyle).toBeUndefined();
  act(() => button.props.onPress());
  expect(mockCalls).toEqual(['all']);
  act(() => tree.unmount());
});

test('a tile has room for a two-line name and its state, also with a larger font size', () => {
  let tree!: ReturnType<typeof create>;
  const tile = { id: 'dnd', icon: 'do-not-disturb-on', label: 'Do Not Disturb', sub: 'Off', on: false, onPress: () => {} } as const;
  act(() => void (tree = create(<PillTile tile={tile} width={159} height={68} />)));
  const texts = tree.root.findAll((n) => typeof n.type !== 'string' && n.props.maxFontSizeMultiplier === TILE_FONT_SCALE && n.props.numberOfLines);
  const byLines = new Map(texts.map((t) => [t.props.numberOfLines as number, StyleSheet.flatten(t.props.style).lineHeight as number]));
  const needed = [...byLines].reduce((sum, [lines, height]) => sum + lines * height * TILE_FONT_SCALE, 0);
  expect(byLines.get(2)).toBeDefined();
  expect(needed).toBeLessThanOrEqual(68);
  act(() => tree.unmount());
});
