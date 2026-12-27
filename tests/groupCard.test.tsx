import { act, create } from 'react-test-renderer';

import { GroupCard, iconSide } from '../src/components/GroupCard';
import { InstalledAppIcon } from '../src/components/InstalledAppIcon';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: { ...require('./helpers').shared.kit, getAppIconAsync: () => Promise.resolve('') } }));

test('the icons of an App Library box fill it', () => {
  const inner = 156;
  expect(iconSide(1, inner)).toBe(inner);
  // Two by two, with the gap between them, leaves nothing over.
  for (const count of [3, 4, 9]) expect(iconSide(count, inner) * 2 + 10).toBe(inner);
  // Two go corner to corner: bigger than a quarter each, and both inside the box.
  expect(iconSide(2, inner)).toBeGreaterThan(iconSide(4, inner));
  expect(iconSide(2, inner)).toBeLessThan(inner);
});

test('a box shows its apps and how many there are', () => {
  for (const count of [1, 2, 3, 4, 7]) {
    const apps = Array.from({ length: count }, (_, i) => ({ packageName: `test.app${i}`, label: `App ${i}` }));
    let tree!: ReturnType<typeof create>;
    act(() => void (tree = create(<GroupCard group={{ name: 'Social', apps }} onOpenGroup={() => {}} onOpened={() => {}} />)));
    expect(tree.root.findAllByType(InstalledAppIcon)).toHaveLength(count > 4 ? 3 : count);
    expect(JSON.stringify(tree.toJSON())).toContain(`" · ","${count}"`);
    act(() => tree.unmount());
  }
});
