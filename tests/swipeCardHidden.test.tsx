import { createElement } from 'react';
import { act, create } from 'react-test-renderer';

import { SwipeOffCard } from '../src/components/SetupCard';
import { readHomeOptions } from '../src/settings/homeOptions';

let mockOn = false;
const mockOpen = jest.fn();
jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: { addListener: () => ({ remove() {} }), getSetting: () => null, isLockServiceOn: () => mockOn, openLockServiceSettings: () => mockOpen() },
}));

const show = () => {
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(createElement(SwipeOffCard))));
  return tree;
};
const buttons = (tree: ReturnType<typeof create>) => tree.root.findAll((n) => n.props.accessibilityRole === 'button' && !!n.props.onPress);

test('the card opens Accessibility, and Not now puts it away', () => {
  mockOn = false;
  const tree = show();
  const [notNow, turnOn] = [buttons(tree)[0], buttons(tree).at(-1)!];
  act(() => turnOn.props.onPress());
  expect(mockOpen).toHaveBeenCalledTimes(1);
  act(() => notNow.props.onPress());
  expect(tree.toJSON()).toBeNull();
  act(() => tree.unmount());
});

test('no card while the setting is on', () => {
  mockOn = true;
  const tree = show();
  expect(tree.toJSON()).toBeNull();
  act(() => tree.unmount());
});

test('hidden apps are read back, anything odd left out', () => {
  expect(readHomeOptions({ hidden: ['a.b', 4, null] }).hidden).toEqual(['a.b']);
  expect(readHomeOptions({}).hidden).toEqual([]);
});
