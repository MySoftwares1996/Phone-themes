// The shortcuts in the editor: they close the gap one leaves, make room for one that is carried, and end up in one grid.
import { PanResponder, ScrollView, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { EditGrid } from '../src/controlcenter/EditGrid';
import type { TileLook } from '../src/controlcenter/TileViews';
import { PageScroll } from '../src/design/PageScroll';

// The springs worked out in JavaScript, picture by picture: the phone's own, which would run them, is not here.
jest.mock('react-native/src/private/animated/NativeAnimatedHelper', () => {
  const real = jest.requireActual('react-native/src/private/animated/NativeAnimatedHelper');
  return { __esModule: true, default: { ...real.default, shouldUseNativeDriver: () => false } };
});
let mockStill = false;
jest.mock('../src/design/motionPrefs', () => ({ reduceMotion: () => mockStill, lasting: (ms: number) => ms }));

type Pan = Parameters<typeof PanResponder.create>[0];
const pans: Pan[] = [];
const WIDE = 80;
const TALL = 90;
const look = (id: string): TileLook => ({ id, name: id, icon: 'flashlight', color: '#000', state: '', on: false });
let tree: ReactTestRenderer;
let ids: string[] = [];
const said = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  mockStill = false;
  pans.length = 0;
  said.mockClear();
  const make = PanResponder.create;
  jest.spyOn(PanResponder, 'create').mockImplementation((config) => {
    pans.push(config);
    return make(config);
  });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const flat = (style: unknown): Record<string, unknown> => Object.assign({}, ...[style].flat(9));
const wait = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const grid = () => (
  <PageScroll>
    <EditGrid tiles={ids.map(look)} onChange={(next) => { said(next); ids = next; tree.update(grid()); }} />
  </PageScroll>
);
const draw = () => act(async () => { if (tree?.root) tree.update(grid()); else tree = create(grid()); });
const views = () => {
  const cells = tree.root.findByType(EditGrid).findAll((n) => typeof n.type === 'string');
  const found = cells.filter((n) => flat(n.props.style).position === 'absolute' && n.findAll((m) => typeof m.type === 'string' && flat(m.props.style).width === '25%').length === 1);
  return new Map(found.map((v) => [v.findAll((n) => n.props.accessible === true)[0].props.accessibilityLabel as string, v] as const));
};
/** Where one is seen: every movement on the views it lies on, taken together. */
const at = (id: string) => {
  let [x, y] = [0, 0];
  for (const v of views().get(id)!.findAll((n) => typeof n.type === 'string')) {
    for (const t of (flat(v.props.style).transform ?? []) as Record<string, number>[]) {
      x += t.translateX ?? 0;
      y += t.translateY ?? 0;
    }
  }
  return [x, y];
};
const cellOf = (id: string) => { const [x, y] = at(id); return Math.round(x / WIDE) + 4 * Math.round(y / TALL); };
const order = () => [...views().keys()].filter((id) => ids.includes(id)).sort((a, b) => cellOf(a) - cellOf(b));
/** The grid itself: the first that asks how wide it is. */
const outer = () => tree.root.findByType(EditGrid).findAll((n: ReactTestInstance) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')[0];
const height = () => flat(outer().props.style).height as number;
const begin = async (list: string[]) => {
  ids = list;
  tree = undefined as unknown as ReactTestRenderer;
  await draw();
  await act(async () => outer().props.onLayout({ nativeEvent: { layout: { width: WIDE * 4, height: 0 } } }));
  for (const [, v] of views()) await act(async () => v.props.onLayout({ nativeEvent: { layout: { width: WIDE, height: TALL } } }));
};
const event = {} as GestureResponderEvent;
const g = (dx: number, dy: number) => ({ dx, dy, vx: 0, vy: 0 }) as PanResponderGestureState;
/** The newest gesture of the shortcut that was drawn as number `i`. */
const pan = (i: number) => pans[i];
const minus = (id: string) => tree.root.findAll((n) => n.props.accessibilityLabel === `Remove ${id}` && typeof n.props.onPress === 'function')[0];

const SEVEN = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

test('they lie in rows of four, there at once as the editor opens', async () => {
  await begin(SEVEN);
  expect(SEVEN.map(at)).toEqual([[0, 0], [80, 0], [160, 0], [240, 0], [0, 90], [80, 90], [160, 90]]);
  expect(height()).toBe(180);
});

// Android cuts a view's place for a screen reader to the edges of each view round it: beside a parent as wide as one button,
// all but the first column were said to be further left, and "Remove Cast" stood on the camera's.
test('a screen reader is told where each of them really is', async () => {
  await begin(SEVEN);
  for (const id of SEVEN) {
    const row = views().get(id)!;
    expect(flat(row.props.style)).toMatchObject({ left: 0, right: 0 });
    expect(flat(row.props.style).width).toBeUndefined();
    const part = row.findAll((n) => typeof n.type === 'string' && flat(n.props.style).width === '25%');
    expect(part).toHaveLength(1);
    expect(at(id)[0]).toBeLessThanOrEqual(WIDE * 3);
  }
});

test('one is taken off: it fades where it was, the others close the gap without a jump, and an empty row goes', async () => {
  await begin(SEVEN.slice(0, 5));
  await act(async () => minus('b').props.onPress());
  expect(said).toHaveBeenLastCalledWith(['a', 'c', 'd', 'e']);
  // Still seen, but no longer to be touched.
  expect(views().get('b')!.props).toMatchObject({ pointerEvents: 'none', accessibilityElementsHidden: true });
  let was = at('c')[0];
  let most = 0;
  let going = false;
  for (let i = 0; i < 80; i++) {
    await wait(16);
    const now = at('c')[0];
    expect(now).toBeLessThanOrEqual(was + 0.001);
    // (Worked out in JavaScript, the wait before the first step is taken for a part of the way.)
    if (going) most = Math.max(most, was - now);
    going ||= now < was;
    was = now;
  }
  expect(most).toBeLessThan(7);
  expect(order()).toEqual(['a', 'c', 'd', 'e']);
  expect(['a', 'c', 'd', 'e'].map(cellOf)).toEqual([0, 1, 2, 3]);
  expect([views().has('b'), Math.round(height())]).toEqual([false, 90]);
});

test('a new one fades in at the end, and one put on again while it still goes is there again', async () => {
  await begin(['a', 'b', 'c', 'd']);
  ids = ['a', 'b', 'c', 'd', 'e'];
  await draw();
  // The row for it opens first: it does not lie over the words below.
  const seen = () => Math.min(...views().get('e')!.findAll((n) => typeof n.type === 'string' && flat(n.props.style).opacity !== undefined).map((n) => flat(n.props.style).opacity as number));
  await wait(130);
  expect([seen(), height() > 100]).toEqual([0, true]);
  await wait(1200);
  expect(seen()).toBe(1);
  expect([cellOf('e'), Math.round(height())]).toEqual([4, 180]);
  await act(async () => minus('e').props.onPress());
  await wait(100);
  ids = ['a', 'b', 'c', 'd', 'e'];
  await draw();
  await wait(1500);
  expect(views().get('e')!.props.pointerEvents).toBe('box-none');
  expect([order(), Math.round(height())]).toEqual([['a', 'b', 'c', 'd', 'e'], 180]);
});

test('carried over the others, these make room as it goes; let go, it glides from the finger to its place, never past it', async () => {
  await begin(SEVEN);
  const a = pan(0);
  await act(async () => void a.onPanResponderGrant!(event, g(0, 0)));
  // Sideways there is nothing to scroll: it comes along at once.
  await act(async () => void a.onPanResponderMove!(event, g(170, 5)));
  await wait(900);
  // With the finger, and the two it passed have moved up. Nothing is saved yet.
  expect(at('a').map(Math.round)).toEqual([170, 5]);
  expect(['b', 'c'].map(cellOf)).toEqual([0, 1]);
  expect(said).not.toHaveBeenCalled();
  await act(async () => void a.onPanResponderMove!(event, g(170, 95)));
  await wait(900);
  expect(['b', 'c', 'd', 'e', 'f', 'g'].map(cellOf)).toEqual([0, 1, 2, 3, 4, 5]);
  await act(async () => void a.onPanResponderRelease!(event, g(170, 95)));
  expect(said).toHaveBeenLastCalledWith(['b', 'c', 'd', 'e', 'f', 'g', 'a']);
  // From (170, 95) to (160, 90): straight there.
  for (let i = 0; i < 70; i++) {
    await wait(16);
    const [x, y] = at('a');
    expect(x).toBeGreaterThan(159);
    expect(x).toBeLessThan(171);
    expect(y).toBeGreaterThan(89);
    expect(y).toBeLessThan(96);
  }
  expect(order()).toEqual(['b', 'c', 'd', 'e', 'f', 'g', 'a']);
});

test('a finger that goes up or down at once scrolls the page; one that rests lifts the shortcut, and the page stands still until it is put down', async () => {
  await begin(SEVEN);
  const scrolls = () => tree.root.findByType(ScrollView).props.scrollEnabled as boolean;
  const a = pan(0);
  expect([a.onStartShouldSetPanResponder!(event, g(0, 0)), a.onShouldBlockNativeResponder!(event, g(0, 0))]).toEqual([true, false]);
  await act(async () => void a.onPanResponderGrant!(event, g(0, 0)));
  await act(async () => void a.onPanResponderMove!(event, g(2, 9)));
  await wait(600);
  await act(async () => void a.onPanResponderMove!(event, g(4, 90)));
  expect([at('a'), scrolls(), a.onPanResponderTerminationRequest!(event, g(4, 90))]).toEqual([[0, 0], true, true]);
  await act(async () => void a.onPanResponderTerminate!(event, g(4, 90)));
  await act(async () => void a.onPanResponderGrant!(event, g(0, 0)));
  await act(async () => void a.onPanResponderMove!(event, g(1, 2)));
  await wait(230);
  expect([scrolls(), a.onPanResponderTerminationRequest!(event, g(1, 2))]).toEqual([false, false]);
  await act(async () => void a.onPanResponderMove!(event, g(2, 92)));
  await wait(900);
  expect(at('a').map(Math.round)).toEqual([2, 92]);
  await act(async () => void a.onPanResponderRelease!(event, g(2, 92)));
  expect(scrolls()).toBe(true);
  expect(said).toHaveBeenLastCalledWith(['b', 'c', 'd', 'e', 'a', 'f', 'g']);
  // A tap is nothing.
  await act(async () => void a.onPanResponderGrant!(event, g(0, 0)));
  await act(async () => void a.onPanResponderRelease!(event, g(0, 0)));
  await wait(600);
  expect([scrolls(), said.mock.calls.length]).toEqual([true, 1]);
});

test('put down where it was, or taken away by the page, it goes home and nothing changes', async () => {
  await begin(SEVEN);
  for (const end of ['onPanResponderRelease', 'onPanResponderTerminate'] as const) {
    const c = pan(2);
    await act(async () => void c.onPanResponderGrant!(event, g(0, 0)));
    await wait(230);
    // Off to another place, and for the first of the two back again before it is let go.
    await act(async () => void c.onPanResponderMove!(event, g(-160, 90)));
    if (end === 'onPanResponderRelease') await act(async () => void c.onPanResponderMove!(event, g(10, -8)));
    await wait(300);
    await act(async () => void c[end]!(event, g(10, -8)));
    await wait(1500);
    expect(SEVEN.map(cellOf)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  }
  expect(said).not.toHaveBeenCalled();
});

test('with Android\u2019s "Remove animations" each is at its place at once', async () => {
  mockStill = true;
  await begin(SEVEN);
  await act(async () => minus('a').props.onPress());
  expect([...views().keys()]).toEqual(['b', 'c', 'd', 'e', 'f', 'g']);
  expect(['b', 'c', 'd', 'e', 'f', 'g'].map(cellOf)).toEqual([0, 1, 2, 3, 4, 5]);
});

test('whatever is done to them, and however quickly, they end up in one grid in the order that is saved', async () => {
  let seed = 7;
  const dice = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648), Math.floor((seed / 2147483648) * n));
  await begin(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']);
  const all = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];
  const first = new Map(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((id, i) => [id, pans[i]] as const));
  for (let step = 0; step < 60; step++) {
    const what = dice(3);
    if (what === 0 && ids.length > 2) await act(async () => minus(ids[dice(ids.length)]).props.onPress());
    else if (what === 1) {
      const more = all.filter((id) => !ids.includes(id));
      if (more.length) {
        const id = more[dice(more.length)];
        const made = pans.length;
        ids = [...ids, id];
        await draw();
        if (pans.length > made) first.set(id, pans[made]);
      }
    } else {
      const p = first.get(ids[dice(ids.length)])!;
      const [dx, dy] = [dice(480) - 240, dice(270) - 135];
      await act(async () => void p.onPanResponderGrant!(event, g(0, 0)));
      if (dice(3)) await wait(230);
      await act(async () => void p.onPanResponderMove!(event, g(dx, dy)));
      await wait(dice(200));
      await act(async () => void (dice(4) ? p.onPanResponderRelease! : p.onPanResponderTerminate!)(event, g(dx, dy)));
    }
    await wait(dice(250));
  }
  await wait(2500);
  expect(order()).toEqual(ids);
  expect(ids.map(cellOf)).toEqual(ids.map((_, i) => i));
  expect(Math.round(height())).toBe(Math.ceil(ids.length / 4) * TALL);
}, 30000);
