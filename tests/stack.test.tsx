// Several widgets in one place, turned with a swipe.
import { PanResponder, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import { act, create } from 'react-test-renderer';

import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => ({ LauncherKit: require('./helpers').shared.kit }));
const mockNow: { playing: any } = { playing: null };
jest.mock('../src/widgets/useWidgetData', () => ({
  useNowPlaying: () => ({ access: true, playing: mockNow.playing }),
  useBattery: () => null,
  useNextEvent: () => ({ state: { kind: 'loading' } }),
}));
jest.mock('../src/widgets/widgets', () => ({ WidgetView: (p: any) => require('react').createElement('shown', { type: p.widget.type, size: p.widget.size, active: p.active }) }));

import { setKept } from '../src/settings/kept';
import { inPlace, rightOne, stackable, withStack } from '../src/widgets/stack';
import { Stacked } from '../src/widgets/Stacked';
import { stackHeld } from '../src/widgets/stackTouch';
import { useWidgetLayout, type PlacedWidget } from '../src/widgets/widgetLayout';

const base: PlacedWidget = { id: 'a', type: 'weather', size: 'small' };
const noon = new Date(2027, 0, 1, 12).getTime();

beforeEach(() => {
  mockFake.store.clear();
  mockNow.playing = null;
  jest.useFakeTimers({ now: noon });
});
afterEach(() => jest.useRealTimers());

test('one more into the place and out of it again; each is as large as the place', () => {
  const two = withStack(base, 'notes', 'b');
  const three = withStack(two, 'music', 'c');
  expect(inPlace(three).map((w) => w.type)).toEqual(['weather', 'notes', 'music']);
  expect(withStack(withStack(three, 'notes', 'x'), 'music', 'x')).toEqual(base);
  // Recent calls has no small one: it waits until the place is large enough.
  const calls = { ...base, stack: [{ id: 'd', type: 'calls', size: 'medium' } as PlacedWidget] };
  expect(inPlace(calls)).toHaveLength(1);
  expect(inPlace({ ...calls, size: 'medium' }).map((w) => w.size)).toEqual(['medium', 'medium']);
  expect(stackable('small')).not.toContain('calls');
  expect(stackable('medium')).toEqual(expect.arrayContaining(['calls', 'money']));
  expect(stackable('medium').filter((t) => ['app', 'android', 'shortcuts'].includes(t))).toEqual([]);
});

test('the right one first', () => {
  const now = { hour: 12, playing: false, battery: 80, charging: false, eventIn: null };
  const types = ['notes', 'weather', 'music', 'battery', 'calendar', 'steps'] as const;
  const of = (p: Partial<typeof now> | { eventIn: number }) => types[rightOne([...types], { ...now, ...p })];
  expect(of({})).toBe('notes');
  expect(of({ hour: 7 })).toBe('weather');
  expect(of({ hour: 7, playing: true })).toBe('music');
  expect(of({ battery: 15 })).toBe('battery');
  expect(of({ battery: 15, charging: true })).toBe('notes');
  expect(of({ eventIn: 30 })).toBe('calendar');
  expect(rightOne(['notes', 'photos'], { ...now, hour: 7 })).toBe(0);
});

test('a swipe turns to the next one; music brings its own forward, but not right after a swipe', () => {
  const made = jest.spyOn(PanResponder, 'create');
  const w = withStack(withStack(base, 'notes', 'b'), 'music', 'c');
  let tree!: ReturnType<typeof create>;
  const draw = (active = true) => <Stacked widget={w} width={150} height={150} active={active} apps={[]} />;
  act(() => void (tree = create(draw())));
  const pan = made.mock.calls.at(-1)![0];
  made.mockRestore();
  const shown = () => tree.root.findAll((n) => (n.type as unknown) === 'shown').filter((n) => n.props.active).map((n) => n.props.type);
  act(() => jest.advanceTimersByTime(100));
  expect(shown()).toEqual(['weather']);
  const e = {} as GestureResponderEvent;
  const g = (dy: number, vy = 0) => ({ dx: 0, dy, vx: 0, vy }) as PanResponderGestureState;
  const swipe = (dy: number) => {
    expect(pan.onMoveShouldSetPanResponderCapture!(e, g(Math.sign(dy) * 12))).toBe(true);
    act(() => void pan.onPanResponderGrant!(e, g(0)));
    act(() => void pan.onPanResponderMove!(e, g(dy)));
    act(() => void pan.onPanResponderRelease!(e, g(dy)));
    act(() => jest.advanceTimersByTime(1500));
  };
  swipe(-80);
  expect(shown()).toEqual(['notes']);
  swipe(-20); // too little
  expect(shown()).toEqual(['notes']);
  mockNow.playing = { playing: true };
  act(() => tree.update(draw(false)));
  act(() => tree.update(draw()));
  expect(shown()).toEqual(['notes']);
  act(() => jest.advanceTimersByTime(11 * 60_000));
  act(() => tree.update(draw(false)));
  act(() => tree.update(draw()));
  expect(shown()).toEqual(['music']);
  swipe(-80); // the last one
  expect(shown()).toEqual(['music']);
  act(() => tree.unmount());
});

test('switched off, it stays where it was left; the home screen hears when the finger is on it', () => {
  setKept('stackRight', 'off');
  mockNow.playing = { playing: true };
  const w = withStack(base, 'music', 'c');
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<Stacked widget={w} width={150} height={150} active apps={[]} />)));
  act(() => jest.advanceTimersByTime(100));
  expect(tree.root.findAll((n) => (n.type as unknown) === 'shown' && n.props.active)[0].props.type).toBe('weather');
  const host = tree.root.findAll((n) => typeof n.type === 'string' && !!n.props.onTouchStart)[0];
  act(() => host.props.onTouchStart());
  expect(stackHeld()).toBe(true);
  act(() => host.props.onTouchEnd());
  expect(stackHeld()).toBe(false);
  act(() => tree.unmount());
});

test('a stack taken off for good takes the writing of all its widgets with it', () => {
  const w = withStack({ ...base, type: 'notes' }, 'countdown', 'b');
  mockFake.store.set('homeWidgets', JSON.stringify([w]));
  mockFake.store.set('note:a', '"milk"');
  mockFake.store.set('note:b', '{"title":"x"}');
  let layout!: ReturnType<typeof useWidgetLayout>;
  const Probe = () => {
    layout = useWidgetLayout();
    return null;
  };
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<Probe />)));
  expect(layout.widgets[0].stack).toHaveLength(1);
  act(() => layout.remove('a'));
  act(() => layout.forget(w));
  expect([mockFake.store.get('note:a'), mockFake.store.get('note:b')]).toEqual(['', '']);
  act(() => tree.unmount());
});
