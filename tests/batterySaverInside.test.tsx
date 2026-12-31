// The owner's film of 31 Dec, 6:36 pm: Battery saver switched on inside the Control Center, and a button that stood there small.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Animated } from 'react-native';

const mockTint = jest.fn();
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const status = { powerSave: false, thermal: 0 };
  const own: Record<string, unknown> = { getPhoneStatus: () => status, panelTint: (...a: unknown[]) => mockTint(...a) };
  return { status, LauncherKit: new Proxy(own, { get: (_, name: string) => (name in own ? own[name] : shared.kit[name]) }) };
});
jest.mock('../src/hooks/changeEvents', () => {
  const told = new Set<() => void>();
  return { told, onStatusChanged: (fn: () => void) => (told.add(fn), () => told.delete(fn)), onNotificationsChanged: () => () => {} };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/controlcenter/native', () => ({ controlCenter: { setPanelBack: jest.fn() }, readSaved: () => null, writeSaved: () => {} }));
jest.mock('../src/controlcenter/Controls', () => ({ Controls: () => null }));
jest.mock('../src/controlcenter/Now', () => ({ Now: () => null }));

import { Panel } from '../src/controlcenter/Panel';
import { backAtOnce, useGive } from '../src/design/useGive';

const { status } = jest.requireMock('../modules/launcher-kit');
const told: Set<() => void> = jest.requireMock('../src/hooks/changeEvents').told;
let tree: ReactTestRenderer | undefined;
const show = (node: React.ReactElement) => act(() => void (tree = create(node)));
const saver = (on: boolean) => act(() => {
  Object.assign(status, { powerSave: on });
  told.forEach((fn) => fn());
});

beforeEach(() => {
  jest.useFakeTimers();
  mockTint.mockClear();
});
afterEach(() => {
  act(() => tree?.unmount());
  saver(false);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('Battery saver switched on in a frosted centre: it gets dark at once, and light again with the blur', () => {
  show(<Panel kind="controls" onClose={() => {}} blurred ground />);
  mockTint.mockClear();
  const goes = jest.spyOn(Animated, 'timing');
  saver(true);
  expect(mockTint.mock.calls.at(-1)![0]).toBeCloseTo(0.97);
  expect(goes.mock.calls.at(-1)![1]).toMatchObject({ toValue: 1 });
  // With the 0.65 the window draws by itself it comes to the 0.97 of a page without any blur.
  const more = tree!.root.findAll((n) => n.props.testID === 'bare')[0].props.style.flat(3).find((s: { backgroundColor?: string }) => s?.backgroundColor).backgroundColor;
  expect(1 - 0.35 * (1 - Number(more.match(/([\d.]+)\)/)[1]))).toBeCloseTo(0.97, 2);
  saver(false);
  expect(mockTint.mock.calls.at(-1)![0]).toBeCloseTo(0.56);
  expect(goes.mock.calls.at(-1)![1]).toMatchObject({ toValue: 0 });
});

test('a warm phone is no Battery saver: Android goes on blurring', () => {
  show(<Panel kind="controls" onClose={() => {}} blurred ground />);
  mockTint.mockClear();
  act(() => {
    Object.assign(status, { thermal: 3 });
    told.forEach((fn) => fn());
  });
  expect(mockTint).not.toHaveBeenCalled();
  Object.assign(status, { thermal: 0 });
});

test('a button is back at once for the still picture, and what is told late does not slow it down', () => {
  let give!: ReturnType<typeof useGive>;
  const Button = () => ((give = useGive()), null);
  show(<Button />);
  const springs = jest.spyOn(Animated, 'spring');
  const goes = jest.spyOn(Animated, 'timing');
  give.onPressIn();
  backAtOnce();
  expect(goes.mock.calls.at(-1)![1]).toMatchObject({ toValue: 1 });
  // Well before the picture is taken, 110 ms after the tap.
  expect(goes.mock.calls.at(-1)![1].duration).toBeLessThan(100);
  give.onPressOut();
  expect(springs).toHaveBeenCalledTimes(1);
  // The next press gives and comes back as ever.
  give.onPressIn();
  give.onPressOut();
  expect(springs).toHaveBeenCalledTimes(3);
});
