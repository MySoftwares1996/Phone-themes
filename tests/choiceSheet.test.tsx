// The sheet with the answers to one question: more of them than there is room for, and the one in use far down.
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { ScrollView, StyleSheet } from 'react-native';
import { askChoice, ChoiceSheet } from '../src/components/help/choice';

let tree: ReactTestRenderer;
const answers = (many: number) => Array.from({ length: many }, (_, i) => ({ name: `Answer ${i + 1}` }));
const ask = (many: number, at: number) => act(() => askChoice({ title: 'Wallpaper', options: answers(many), at, onPick: jest.fn() }));
const list = () => tree.root.findByType(ScrollView);
const row = (name: string) => tree.root.find((n: ReactTestInstance) => n.props.accessibilityLabel === name && !!n.props.onPress);
const layout = (y: number, height: number) => ({ nativeEvent: { layout: { x: 0, y, width: 300, height } } });
const tallest = () => StyleSheet.flatten(list().props.style)?.maxHeight;

beforeEach(() => act(() => void (tree = create(<ChoiceSheet />))));
afterEach(() => act(() => tree.unmount()));

/** As Android tells it: a list so high, rows of 54 with a gap of 2 between them. */
function lay(many: number, at: number, view: number) {
  const scrollTo = jest.spyOn(list().instance as { scrollTo: (to: object) => void }, 'scrollTo');
  scrollTo.mockClear();
  act(() => {
    row(`Answer ${at + 1}`).props.onLayout(layout(12 + at * 56, 54));
    list().props.onContentSizeChange(300, 22 + many * 56);
    list().props.onLayout(layout(0, view));
  });
  return scrollTo;
}

test('a short list stands there whole and does not move', () => {
  ask(4, 3);
  const scrollTo = lay(4, 3, 246);
  expect(tallest()).toBeUndefined();
  expect(scrollTo).not.toHaveBeenCalled();
});

test('a long one ends in the middle of an answer, and the one in use is in view', () => {
  ask(11, 10);
  const scrollTo = lay(11, 10, 480);
  // Seven answers and a half, below the room over the first.
  expect(tallest()).toBe(12 + 7.5 * 56);
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 12 + 10 * 56 + 27 - 240, animated: false });
  // The lower list tells its height too: that changes nothing any more.
  act(() => list().props.onLayout(layout(0, 431.6)));
  expect(tallest()).toBe(12 + 7.5 * 56);
});

test('one in use at the top of a long list: it stays at its top', () => {
  ask(11, 1);
  expect(lay(11, 1, 480)).not.toHaveBeenCalled();
  expect(tallest()).toBe(12 + 7.5 * 56);
});
