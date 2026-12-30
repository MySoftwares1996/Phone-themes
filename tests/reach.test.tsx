// A button drawn smaller than a fingertip takes touches round it, up to 48 dp each way; a large one, and one that says itself how far, are left alone.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

import { SoftPressable } from '../src/design/SoftPressable';

const reach = (width: number, height: number, props: object = { onPress: () => {} }) => {
  let tree!: ReactTestRenderer;
  act(() => void (tree = create(<SoftPressable {...props}><Text>x</Text></SoftPressable>)));
  const slop = () => tree.root.findAll((n) => 'hitSlop' in n.props && typeof n.props.onLayout === 'function')[0].props;
  act(() => slop().onLayout({ nativeEvent: { layout: { width, height } } }));
  const { hitSlop } = slop();
  act(() => tree.unmount());
  return hitSlop;
};

test('a small button is as easy to hit as a large one', () => {
  expect(reach(30, 40)).toEqual({ left: 9, right: 9, top: 4, bottom: 4 });
  // Not so far that it would lie over its neighbour.
  expect(reach(10, 48)).toEqual({ left: 16, right: 16, top: 0, bottom: 0 });
  expect(reach(48, 60)).toBeUndefined();
  expect(reach(20, 20, { onPress: () => {}, hitSlop: 3 })).toBe(3);
  // Nothing to press: nothing to reach.
  expect(reach(20, 20, {})).toBeUndefined();
});
