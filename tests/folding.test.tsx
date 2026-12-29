// What opens and shuts in a page: softly, with what lies below moving along, and nothing left behind.
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Resizing, Rising } from '../src/design/Fading';
import { Folding, FoldingRows } from '../src/design/Folding';

// The springs worked out in JavaScript, picture by picture: the phone's own, which would run them, is not here.
jest.mock('react-native/src/private/animated/NativeAnimatedHelper', () => {
  const real = jest.requireActual('react-native/src/private/animated/NativeAnimatedHelper');
  return { __esModule: true, default: { ...real.default, shouldUseNativeDriver: () => false } };
});
let mockStill = false;
jest.mock('../src/design/motionPrefs', () => ({ reduceMotion: () => mockStill, lasting: (ms: number) => ms }));

beforeEach(() => {
  jest.useFakeTimers();
  mockStill = false;
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

let tree: ReactTestRenderer;
const flat = (style: unknown): Record<string, unknown> => Object.assign({}, ...[style].flat(9));
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const words = () => tree.root.findAllByType(Text).map((t) => t.props.children as string);
type Node = { type: string; props: { style?: unknown; onLayout?: (e: object) => void }; children: (Node | string)[] | null };
/** The parts of the page as they are drawn: how tall each of them is made, or undefined where that is up to what is in it. */
const parts = () => [tree.toJSON()].flat().filter(Boolean) as unknown as Node[];
const heights = () => parts().map((p) => flat(p.props.style).height as number | undefined);
/** The phone says how tall what is in them is. */
const laid = async (height = 60) => {
  for (const p of parts()) await act(async () => (p.children![0] as Node).props.onLayout!({ nativeEvent: { layout: { height } } }));
};

test('it opens softly from nothing to what is in it, then leaves its height to that, and shuts the same way', async () => {
  const at = (open: boolean) => <Folding open={open}><Text>in it</Text></Folding>;
  await act(async () => { tree = create(at(false)); });
  expect(tree.toJSON()).toBeNull();
  await act(async () => tree.update(at(true)));
  expect(heights()).toEqual([0]);
  await laid();
  let was = 0;
  for (let i = 0; i < 20; i++) {
    await wait(16);
    const [now] = heights();
    if (now === undefined) break;
    expect(now).toBeGreaterThanOrEqual(was);
    expect(now - was).toBeLessThan(9);
    was = now;
  }
  await wait(1500);
  expect([heights(), words()]).toEqual([[undefined], ['in it']]);
  await act(async () => tree.update(at(false)));
  // It begins where it was, not at nothing.
  expect(heights()[0]).toBeCloseTo(60, 0);
  await wait(2000);
  expect(tree.toJSON()).toBeNull();
});

test('turned round on its way, it goes back from where it is', async () => {
  const at = (open: boolean) => <Folding open={open}><Text>in it</Text></Folding>;
  await act(async () => { tree = create(at(true)); });
  await laid();
  await act(async () => tree.update(at(false)));
  await wait(120);
  const half = heights()[0]!;
  expect(half).toBeLessThan(60);
  await act(async () => tree.update(at(true)));
  await wait(16);
  expect(Math.abs(heights()[0]! - half)).toBeLessThan(12);
  await wait(2000);
  expect([heights(), words()]).toEqual([[undefined], ['in it']]);
});

const list = (...keys: string[]) => <FoldingRows rows={keys.map((key) => ({ key, node: <Text>{key}</Text> }))} />;

test('a row that is taken out folds up in its place; one put in unfolds there', async () => {
  await act(async () => { tree = create(list('a', 'b', 'c')); });
  await laid();
  expect(heights()).toEqual([undefined, undefined, undefined]);
  await act(async () => tree.update(list('a', 'c')));
  expect(words()).toEqual(['a', 'b', 'c']);
  await wait(100);
  expect(heights()[1]).toBeLessThan(60);
  // Drawn again meanwhile, with nothing new.
  await act(async () => tree.update(list('a', 'c')));
  await wait(2000);
  expect(words()).toEqual(['a', 'c']);
  await act(async () => tree.update(list('n', 'a', 'c')));
  expect([words(), heights()]).toEqual([['n', 'a', 'c'], [0, undefined, undefined]]);
  await laid();
  await wait(2000);
  expect(heights()).toEqual([undefined, undefined, undefined]);
});

test('several taken out one after another, the last one too, and one put back while it still folds', async () => {
  await act(async () => { tree = create(list('a', 'b', 'c', 'd')); });
  await laid();
  await act(async () => tree.update(list('a', 'c', 'd')));
  await wait(60);
  await act(async () => tree.update(list('a', 'd')));
  expect(words()).toEqual(['a', 'b', 'c', 'd']);
  await wait(60);
  await act(async () => tree.update(list('a', 'b', 'd')));
  await wait(2000);
  expect(words()).toEqual(['a', 'b', 'd']);
  expect(heights()).toEqual([undefined, undefined, undefined]);
  for (const left of [['a', 'b'], ['b'], []]) {
    await act(async () => tree.update(list(...left)));
    await wait(80);
  }
  await wait(2000);
  expect(tree.toJSON()).toBeNull();
});

test('another list altogether is simply there, and so is everything with "Remove animations"', async () => {
  await act(async () => { tree = create(list('a', 'b', 'c', 'd')); });
  await laid();
  await act(async () => tree.update(list('x', 'y', 'z')));
  expect([words(), heights()]).toEqual([['x', 'y', 'z'], [undefined, undefined, undefined]]);
  mockStill = true;
  await laid();
  await act(async () => tree.update(list('x', 'z', 'n')));
  expect([words(), heights()]).toEqual([['x', 'z', 'n'], [undefined, undefined, undefined]]);
});

test('something larger than before grows to its size, and something new rises into its place', async () => {
  const at = (size: number) => <Resizing size={size}><Text>icon</Text></Resizing>;
  const scale = () => (flat(parts()[0].props.style).transform as { scale: number }[])[0].scale;
  await act(async () => { tree = create(at(50)); });
  expect(scale()).toBe(1);
  await act(async () => tree.update(at(60)));
  expect(scale()).toBeCloseTo(50 / 60, 1);
  await wait(1500);
  expect(scale()).toBe(1);
  act(() => tree.unmount());
  await act(async () => { tree = create(<Rising><Text>new</Text></Rising>); });
  expect(flat(parts()[0].props.style).opacity).toBeLessThan(0.2);
  await wait(1500);
  expect(flat(parts()[0].props.style).opacity).toBe(1);
});
