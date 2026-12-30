// Who has the finger where one thing that moves lies on another: React Native tells the one that asks that it has it, and only
// then asks the one that does. What was begun for a finger that never came stayed begun.
import { Animated, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Hand } from './hand';
import { shared as mockFake } from './helpers';

jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  return { LauncherKit: new Proxy(shared.kit, { get: (t: Record<string, unknown>, n: string) => (n in t ? t[n] : () => Promise.resolve(null)) }) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/controlcenter/native', () => ({ controlCenter: { setPanelBack: jest.fn() }, readSaved: () => null, writeSaved: () => {} }));
const mockLevel = jest.fn();
jest.mock('../src/controlcenter/Controls', () => ({
  Controls: () => {
    const { Slider } = require('../src/components/Slider');
    return <Slider orientation="vertical" accessibilityLabel="Brightness" value={0.5} onChange={mockLevel} onLongPress={() => {}} trackColor="#000" fillColor="#fff" />;
  },
}));
jest.mock('../src/controlcenter/Now', () => ({ Now: () => null }));

import { Panel } from '../src/controlcenter/Panel';
import { turning } from '../src/controlcenter/row';
import { dragging } from '../src/design/dragging';
import { WidgetsPage } from '../src/widgets/WidgetsPage';

let tree: ReactTestRenderer;
const drawn = (label: string) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === label)[0];

beforeEach(() => {
  mockFake.store.clear();
  mockLevel.mockClear();
  jest.useFakeTimers();
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

test('what is asked for and refused ends as if it had been taken away', () => {
  const [began, ended] = [jest.fn(), jest.fn()];
  const keeps = dragging({ onStartShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false }).panHandlers;
  const asks = dragging({ onMoveShouldSetPanResponder: (_, g) => g.dx > 6, onPanResponderGrant: began, onPanResponderTerminate: ended }).panHandlers;
  act(() => void (tree = create(<View {...asks}><View accessibilityLabel="Inner" {...keeps} /></View>)));
  const hand = new Hand(drawn('Inner'));
  hand.down(50, 50);
  hand.move(10, 0, 5);
  expect(began).toHaveBeenCalledTimes(1);
  expect(ended).toHaveBeenCalledTimes(1);
});

describe('a widget', () => {
  /** How large the widget is that has been told last. */
  let size = 0;
  const lifted = () => size === 1;
  beforeEach(() => {
    size = 0;
    jest.spyOn(Animated, 'spring').mockImplementation((value, to) => ({
      start: () => {
        const v = value as Animated.Value;
        // (Things that pop in go to 1 as well, at the pace chosen in Settings.)
        if ('stiffness' in to) return;
        size = to.toValue as number;
        const set = v.setValue.bind(v);
        v.setValue = (n: number) => (size = n, set(n));
      },
      stop: () => {}, reset: () => {},
    }) as never);
    mockFake.store.set('homeWidgets', JSON.stringify([{ id: 'a', type: 'battery', size: 'small' }, { id: 'b', type: 'clock', size: 'small' }]));
    act(() => void (tree = create(<WidgetsPage apps={[]} active onOpenSettings={() => {}} />)));
    const page = tree.root.findAll((n) => typeof n.type === 'string' && typeof n.props.onLayout === 'function')[0];
    act(() => page.props.onLayout({ nativeEvent: { layout: { width: 400, height: 800 } } }));
    const widget = tree.root.findAll((n) => typeof n.props.onLongPress === 'function' && n.props.accessibilityLabel !== 'Open Settings')[0];
    act(() => widget.props.onLongPress());
    act(() => tree.root.findAll((n) => n.props.accessibilityLabel === 'Move widgets' && !!n.props.onPress)[0].props.onPress());
  });
  afterEach(() => jest.restoreAllMocks());

  test('is lifted as it is moved, and set down again', () => {
    const hand = new Hand(drawn('Edit Clock widget'));
    hand.down(300, 100);
    hand.move(0, 40);
    expect(lifted()).toBe(true);
    hand.up();
    expect(lifted()).toBe(false);
  });

  test('is not lifted as its corner is pulled: it stayed a little too large', () => {
    const hand = new Hand(drawn('Resize Clock widget'));
    hand.down(380, 180);
    hand.move(0, 90);
    expect(lifted()).toBe(false);
    hand.up();
    expect(lifted()).toBe(false);
    // And it can be moved after that, as before.
    const next = new Hand(drawn('Edit Clock widget'));
    next.down(300, 100);
    next.move(0, 40);
    expect(lifted()).toBe(true);
    next.up();
  });
});

describe('a slider of the Control Center', () => {
  beforeEach(() => {
    act(() => void (tree = create(<Panel kind="controls" onClose={() => {}} />)));
    act(() => drawn('Brightness').props.onLayout({ nativeEvent: { layout: { width: 60, height: 160 } } }));
  });

  test('keeps the finger that wanders off to the side, and the page does not stand as if it were being turned', () => {
    const hand = new Hand(drawn('Brightness'));
    hand.down(250, 400);
    hand.move(0, -40);
    const bright = mockLevel.mock.calls.length;
    expect(bright).toBeGreaterThan(0);
    hand.move(120, 0);
    expect(hand.has?.props.accessibilityLabel).toBe('Brightness');
    expect(turning.now).toBe(false);
    hand.up();
    expect(turning.now).toBe(false);
  });

  test('lets a swipe across it go on to the page, as long as it has not been moved', () => {
    const hand = new Hand(drawn('Brightness'));
    hand.down(250, 400);
    hand.move(120, 0);
    expect(hand.has?.props.accessibilityLabel).not.toBe('Brightness');
    expect(mockLevel).not.toHaveBeenCalled();
    hand.up();
  });
});
