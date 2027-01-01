// The soft list of the Notification Center: where its rows lie, how they get there, and that nothing jumps or swings past.
import { Animated, PanResponder, Text, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { COLUMN } from '../src/controlcenter/lying';
import { SoftList, type Going, type SoftEntry } from '../src/controlcenter/SoftList';
import { SwipeAway } from '../src/controlcenter/SwipeAway';
import { Glide, soft } from '../src/design/soft';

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
afterEach(() => jest.useRealTimers());

const GAP = 10;
const heights: Record<string, number> = {};
const row = (key: string, more: Partial<SoftEntry> = {}): SoftEntry => ({ key, node: <Text>{key}</Text>, ...more });
let tree: ReactTestRenderer;

const flat = (style: unknown): Record<string, unknown> => Object.assign({}, ...[style].flat(9));
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
/** The views the rows lie on, by key. */
const views = () => {
  const found = tree.root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function');
  return new Map(found.map((v) => [v.findAllByType(Text)[0].props.children as string, v] as const));
};
const measured = async (only?: string[]) => {
  for (const [key, view] of views()) {
    if (only && !only.includes(key)) continue;
    await act(async () => view.props.onLayout({ nativeEvent: { layout: { height: heights[key] ?? 50, width: 300 } } }));
  }
};
const of = (view: ReactTestInstance, what: 'translateY' | 'translateX' | 'scale') => {
  for (const v of view.findAll((n) => typeof n.type === 'string')) {
    for (const t of (flat(v.props.style).transform ?? []) as Record<string, number>[]) if (what in t) return t[what];
  }
  return NaN;
};
const y = (key: string) => of(views().get(key)!, 'translateY');
const places = (...keys: string[]) => keys.map((key) => Math.round(y(key)));
const seen = (key: string) => views().get(key)!.findAll((n) => typeof n.type === 'string' && flat(n.props.style).opacity !== undefined).map((n) => flat(n.props.style).opacity)[0] as number;
const tall = () => flat((tree.toJSON() as unknown as { props: { style: unknown } }).props.style).height;
const show = async (entries: SoftEntry[], ways?: Map<string, Going>) => {
  await act(async () => {
    if (tree) tree.update(<SoftList entries={entries} ways={ways} gap={GAP} />);
    else tree = create(<SoftList entries={entries} ways={ways} gap={GAP} />);
  });
};
const begin = async (entries: SoftEntry[]) => {
  tree = undefined as unknown as ReactTestRenderer;
  await show(entries);
  await measured();
};

test('the rows lie one under the other, an empty one takes no room, and at first they are simply there', async () => {
  Object.assign(heights, { a: 40, call: 0, b: 60, edge: 8, c: 50 });
  await begin([row('a'), row('call'), row('b'), row('edge', { gap: 0 }), row('c')]);
  expect(places('a', 'b', 'edge', 'c')).toEqual([0, 50, 110, 128]);
  expect(tall()).toBe(178);
  expect([seen('a'), seen('call'), seen('c')]).toEqual([1, 0, 1]);
  // Something is on the empty one now: those below make room.
  heights.call = 30;
  await measured(['call']);
  await wait(1500);
  expect(places('a', 'call', 'b', 'edge', 'c')).toEqual([0, 50, 90, 150, 168]);
  expect([seen('call'), tall()]).toEqual([1, 218]);
});

test('one that goes is still seen for a moment, but not touched; the others close the gap without a jump, and never swing past', async () => {
  Object.assign(heights, { a: 50, b: 50, c: 50, d: 50 });
  await begin(['a', 'b', 'c', 'd'].map((key) => row(key)));
  await show(['a', 'c', 'd'].map((key) => row(key)), new Map([['b', 'thrown']]));
  expect(views().get('b')!.props).toMatchObject({ pointerEvents: 'none', accessibilityElementsHidden: true });
  let was = [y('c'), y('d')];
  let most = 0;
  const moves = [false, false];
  for (let i = 0; i < 90; i++) {
    await wait(16);
    const now = [y('c'), y('d')];
    now.forEach((at, k) => {
      expect(at).toBeLessThanOrEqual(was[k] + 0.001);
      expect(at).toBeGreaterThanOrEqual([60, 120][k] - 0.001);
      // (The first step is not to be counted: worked out in JavaScript, the wait before it is taken for a part of the way.)
      if (moves[k]) most = Math.max(most, was[k] - at);
      moves[k] ||= at < was[k];
    });
    was = now;
  }
  // 60 dp in half a second: a sixtieth of a second takes it a few dp at most, also right at the start.
  expect(most).toBeLessThan(5);
  expect(places('a', 'c', 'd')).toEqual([0, 60, 120]);
  expect([views().has('b'), tall()]).toEqual([false, 170]);
});

test('sent on while it still moves, a row goes on from where it is with the speed it has', async () => {
  Object.assign(heights, { a: 50, b: 50, c: 50, d: 50 });
  await begin(['a', 'b', 'c', 'd'].map((key) => row(key)));
  await show(['b', 'c', 'd'].map((key) => row(key)));
  await wait(200);
  const before = y('d');
  await wait(16);
  const speed = before - y('d');
  const at = y('d');
  await show(['c', 'd'].map((key) => row(key)));
  await wait(16);
  const next = at - y('d');
  expect(speed).toBeGreaterThan(1);
  expect(Math.abs(next - speed)).toBeLessThan(speed * 0.5 + 0.8);
  await wait(1500);
  expect(places('c', 'd')).toEqual([0, 60]);
});

test('swept off one after another to the right, fading', async () => {
  Object.assign(heights, { a: 50, b: 50, edge: 8, stays: 50 });
  await begin([row('a'), row('b'), row('edge', { gap: 0, under: 'b' }), row('stays')]);
  await show([row('stays')], new Map(['a', 'b', 'edge'].map((key) => [key, 'swept'])));
  const across = (...keys: string[]) => keys.map((key) => of(views().get(key)!, 'translateX'));
  // The first one is on its way before the next one sets off.
  await wait(25);
  const [first, next] = across('a', 'b');
  expect([first > 0, next]).toEqual([true, 0]);
  await wait(125);
  const [b, edge] = across('b', 'edge');
  // The edge of a stack goes with its card.
  expect(edge).toBeCloseTo(b);
  expect(b).toBeGreaterThan(0);
  expect(seen('a')).toBeLessThan(1);
  await wait(1500);
  expect([...views().keys()]).toEqual(['stays']);
  expect(places('stays')).toEqual([0]);
});

test('the others of a stack come out from under the first card and go back under it', async () => {
  Object.assign(heights, { clock: 100, top: 50, edge: 8, head: 30, two: 50, three: 50 });
  const shut = [row('clock'), row('top'), row('edge', { gap: 0, under: 'top' })];
  const open = [row('head'), row('top'), row('two', { under: 'top' }), row('three', { under: 'top' })];
  await begin(shut);
  expect(places('top', 'edge')).toEqual([110, 160]);
  await show(open);
  await measured(['head', 'two', 'three']);
  // They start where the card is now, not at the place it is going to, and they lie under it.
  expect(y('two')).toBeGreaterThan(100);
  expect(flat(views().get('two')!.props.style).zIndex).toBeLessThan(flat(views().get('top')!.props.style).zIndex as number);
  await wait(1500);
  expect(places('head', 'top', 'two', 'three')).toEqual([0, 40, 100, 160]);
  await show(shut);
  await measured(['clock', 'edge']);
  await wait(400);
  expect(Math.abs(y('two') - y('top'))).toBeLessThan(25);
  await wait(1100);
  expect(places('clock', 'top', 'edge')).toEqual([0, 110, 160]);
  expect(views().has('two')).toBe(false);
});

test('one that comes back while it goes is there again, and one never measured holds up nobody', async () => {
  Object.assign(heights, { a: 50, b: 50, late: 0 });
  await begin([row('a'), row('b')]);
  await show([row('b')]);
  await wait(150);
  await show([row('a'), row('b')]);
  await wait(1500);
  expect([places('a', 'b'), seen('a')]).toEqual([[0, 60], 1]);
  await show([row('late'), row('b')]);
  await wait(2200);
  expect(places('b')).toEqual([0]);
});

test('what lay under one that was thrown off is simply there, in its place; what it was not under comes as anything new', async () => {
  Object.assign(heights, { a: 50, b: 50, c: 50, n: 50 });
  await begin([row('a'), row('b', { over: 'n' }), row('c')]);
  await show([row('a'), row('n'), row('c')], new Map([['b', 'thrown']]));
  await measured(['n']);
  expect([seen('n'), ...places('a', 'n', 'c')]).toEqual([1, 0, 60, 120]);
  await wait(1500);
  expect([seen('n'), ...places('a', 'n', 'c')]).toEqual([1, 0, 60, 120]);
  Object.assign(heights, { x: 50 });
  await show([row('a'), row('x'), row('c')], new Map([['n', 'thrown']]));
  await measured(['x']);
  expect(seen('x')).toBeLessThan(0.1);
});

test('with Android\u2019s "Remove animations" everything is at its place at once', async () => {
  mockStill = true;
  Object.assign(heights, { a: 50, b: 50, c: 50 });
  await begin(['a', 'b', 'c'].map((key) => row(key)));
  await show(['a', 'c'].map((key) => row(key)));
  expect([...views().keys()]).toEqual(['a', 'c']);
  expect(places('a', 'c')).toEqual([0, 60]);
  expect(tall()).toBe(110);
});

test('where a glide is can be worked out: it agrees with the spring the phone runs', async () => {
  const glide = new Glide(0, 10);
  const at = () => (glide.value as unknown as { __getValue: () => number }).__getValue();
  await act(async () => glide.to(100));
  for (const goal of [100, 40, 220, 0]) {
    await act(async () => glide.to(goal));
    for (let i = 0; i < 12; i++) {
      await wait(16);
      expect(Math.abs(glide.where() - at())).toBeLessThan(6);
    }
  }
  await wait(2000);
  expect([at(), glide.where()].map(Math.round)).toEqual([0, 0]);
  // The spring itself: there without swinging past.
  const value = new Animated.Value(0);
  let far = 0;
  value.addListener(({ value: v }) => (far = Math.max(far, v)));
  Animated.spring(value, { ...soft(10), toValue: 1 }).start();
  await wait(3000);
  expect(far).toBeLessThanOrEqual(1.0001);
});

test('one a finger has thrown off never comes back while it is only waiting to be left out; one the phone would not let go does', async () => {
  const pans: Parameters<typeof PanResponder.create>[0][] = [];
  const make = PanResponder.create;
  const spy = jest.spyOn(PanResponder, 'create').mockImplementation((config) => (pans.push(config), make(config)));
  const cleared: string[] = [];
  const card = (key: string): SoftEntry => ({ key, node: <SwipeAway onClear={() => cleared.push(key)}><Text>{key}</Text></SwipeAway> });
  await begin([card('a'), card('b')]);
  const event = { nativeEvent: { pageX: 210, timestamp: 100 } } as unknown as GestureResponderEvent;
  const g = (dx: number, vx = 0) => ({ dx, dy: 0, vx, vy: 0 }) as PanResponderGestureState;
  const throwOff = (pan: (typeof pans)[number]) => act(async () => {
    pan.onStartShouldSetPanResponderCapture!({ nativeEvent: { pageX: 10, timestamp: 0 } } as unknown as GestureResponderEvent, g(0));
    pan.onMoveShouldSetPanResponder!(event, g(20));
    pan.onPanResponderGrant!(event, g(0));
    pan.onPanResponderMove!(event, g(200));
    pan.onPanResponderRelease!(event, g(200, 1.5));
  });
  const across = (key: string) => views().get(key)!.findAll((n) => typeof n.type === 'string').reduce((sum, v) => sum + ((flat(v.props.style).transform ?? []) as Record<string, number>[]).reduce((s, m) => s + (m.translateX ?? 0), 0), 0);
  await throwOff(pans[0]);
  expect(cleared).toEqual(['a']);
  await show([card('b')], new Map([['a', 'thrown']]));
  const springs = jest.spyOn(Animated, 'spring');
  await wait(900);
  // Beyond its own width (the test's screen is wider than the column that the cards stand in), where nothing of it is seen any more.
  expect(across('a')).toBeGreaterThan(COLUMN);
  // A phone so busy that it runs everything that was due in one go, before anything is drawn.
  await wait(3000);
  expect([[...views().keys()], springs.mock.calls.filter(([, to]) => (to as { toValue: number }).toValue === 0)]).toEqual([['b'], []]);
  springs.mockRestore();
  // The phone kept this one: it stays in the list, and is seen again.
  await throwOff(pans[1]);
  await wait(900);
  expect(across('b')).toBeGreaterThan(COLUMN);
  await wait(2500);
  expect([cleared, Math.round(across('b'))]).toEqual([['a', 'b'], 0]);
  spy.mockRestore();
});
