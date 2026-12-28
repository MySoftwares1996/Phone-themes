import { StyleSheet } from 'react-native';
import { act, create } from 'react-test-renderer';

import { GroupCard, iconSide } from '../src/components/GroupCard';
import { Press } from '../src/components/Press';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: { ...require('./helpers').shared.kit, getAppIconAsync: () => Promise.resolve('') } }));

afterEach(() => act(async () => {}));

const box = (count: number) => {
  const apps = Array.from({ length: count }, (_, i) => ({ packageName: `test.app${i}`, label: `App ${i}` }));
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<GroupCard group={{ name: 'Social', apps }} onOpenGroup={() => {}} onOpened={() => {}} />)));
  return tree;
};

test('two by two, with the gap between them, the icons of an App Library box fill it', () => {
  for (const inner of [120, 156, 198]) expect(iconSide(inner) * 2 + 10).toBe(inner);
  expect(iconSide(131)).toBe(60);
});

test('the icons start at the top left, as big in a box with one app as in a full one', () => {
  const sizes = [1, 2, 3, 4, 7].map((count) => {
    const tree = box(count);
    const icons = tree.root.findAll((n) => !!n.props.app && !!n.props.tileSize, { deep: false });
    // Straight in the grid, in the order of the apps: nothing puts one in the middle or in another corner.
    const grid = StyleSheet.flatten(icons[0].parent!.props.style);
    expect(grid).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start' });
    expect(grid.justifyContent).toBeUndefined();
    expect(icons.map((i) => i.props.app.packageName)).toEqual(Array.from({ length: count > 4 ? 3 : count }, (_, i) => `test.app${i}`));
    for (const icon of icons) expect(icon.parent).toBe(icons[0].parent);
    const { tileSize } = icons[0].props;
    // Two fit beside each other, a third does not.
    expect(grid.width).toBe(tileSize * 2 + 10);
    act(() => tree.unmount());
    return tileSize;
  });
  expect(new Set(sizes).size).toBe(1);
});

test('a box shows its apps under its name', () => {
  for (const count of [1, 2, 3, 4, 7]) {
    const tree = box(count);
    expect(tree.root.findAllByType(Press)).toHaveLength(count > 4 ? 3 : count);
    expect(JSON.stringify(tree.toJSON())).toContain('Social');
    act(() => tree.unmount());
  }
});
