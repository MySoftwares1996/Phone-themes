import { act, create } from 'react-test-renderer';

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const kit = new Proxy(shared.kit, {
    get: (target: any, name: string) => (name in target ? target[name] : () => Promise.resolve(null)),
  });
  return { LauncherKit: kit };
});

import { dockShortcuts } from '../src/apps';
import { Dock, dockTile } from '../src/components/Dock';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('the dock icons are as big as the app grid’s where they fit and shrink where they do not', () => {
  expect(dockTile(411, 5)).toBe(56);
  expect(dockTile(360, 5)).toBe(56);
  expect(dockTile(320, 5)).toBeLessThan(56);
  for (const width of [320, 360, 411, 800]) {
    const inner = Math.min(width - 24, 520) - 16;
    expect(dockTile(width, 5) * 5).toBeLessThanOrEqual(inner);
  }
});

test('the dock has the four apps and search as its last button', () => {
  const onSearch = jest.fn();
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<Dock shortcuts={dockShortcuts} defaults={{} as never} apps={[]} onSearch={onSearch} />)));
  const labels = tree.root
    .findAll((n) => typeof n.type !== 'string' && n.props.accessibilityRole === 'button' && n.props.accessibilityLabel && n.props.onPress)
    .map((n) => n.props.accessibilityLabel as string);
  expect([...new Set(labels)]).toEqual(['Phone', 'Messages', 'Browser', 'Camera', 'Search apps']);
  act(() => tree.root.findAll((n) => n.props.accessibilityLabel === 'Search apps' && n.props.onPress)[0].props.onPress());
  expect(onSearch).toHaveBeenCalled();
  act(() => tree.unmount());
});
