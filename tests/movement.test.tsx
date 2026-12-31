// Settings → Movement and touch: how fast everything moves, what is felt, how apps open, and the swipe back over a centre.
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { shared as mockFake } from './helpers';

const mockOpened: unknown[] = [];
const mockOwnPhone = jest.fn();
const mockHeard = new Map<string, (event: { part: number }) => void>();
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  const own: Record<string, unknown> = {};
  return { own, LauncherKit: new Proxy(own, { get: (_, name: string) => (name in own ? own[name] : shared.kit[name]) }) };
});
jest.mock('expo-intent-launcher', () => ({ openApplication: (name: string) => void mockOpened.push(name) }));
jest.mock('../src/dialer/native', () => ({ hasDialer: true, openDialer: () => mockOwnPhone(), front: () => null, onFront: () => {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/controlcenter/native', () => ({ controlCenter: { setPanelBack: jest.fn() }, readSaved: () => null, writeSaved: () => {} }));
jest.mock('../src/controlcenter/Controls', () => ({ Controls: () => null }));
jest.mock('../src/controlcenter/Now', () => ({ Now: () => null }));

import { Animated, BackHandler } from 'react-native';
import { MovementSettings } from '../src/components/help/movement';
import { ChoiceSheet } from '../src/components/help/choice';
import { Panel } from '../src/controlcenter/Panel';
import { useStepBack } from '../src/controlcenter/useStepBack';
import { feel, setVibration } from '../src/design/feel';
import { atPace, paced, setPace } from '../src/design/pace';
import { Glide, soft } from '../src/design/soft';
import { DIALER_ID, MESSAGES_ID } from '../src/recents';
import { LauncherSettingsProvider } from '../src/settings/LauncherSettings';
import { placeOf, startApp } from '../src/startApp';

/** What this build's native side can do, for one test. */
const mockKit: Record<string, unknown> = jest.requireMock('../modules/launcher-kit').own;
const saved = () => JSON.parse(mockFake.store.get('launcherSettings')!);
let tree: ReactTestRenderer | undefined;
const show = (node: React.ReactElement) => {
  act(() => {
    tree = create(node);
  });
  return tree!;
};
const named = (label: string): ReactTestInstance => tree!.root.findAll((n) => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === label || n.findAll((t) => t.props.children === label).length > 0)).at(-1)!;
const press = (label: string) => act(() => named(label).props.onPress());

beforeEach(() => {
  for (const name of Object.keys(mockKit)) delete mockKit[name];
  mockFake.store.clear();
  mockOpened.length = 0;
  mockHeard.clear();
  mockOwnPhone.mockClear();
  setPace('soft');
  setVibration('soft');
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
  jest.useRealTimers();
});

test('every movement goes at the speed chosen, with the same swing', () => {
  const usual = soft(10);
  expect(usual.stiffness).toBeCloseTo(72.25);
  expect(usual.damping).toBeCloseTo(17);
  expect(paced(420)).toBe(494);
  setPace('softest');
  expect(paced(420)).toBe(656);
  const slow = soft(10);
  // Critically damped still: never past its place.
  expect(slow.damping / (2 * Math.sqrt(slow.stiffness))).toBeCloseTo(1);
  expect(slow.stiffness).toBeLessThan(usual.stiffness);
  setPace('quick');
  expect(paced(420)).toBe(300);
  const sheet = atPace({ stiffness: 140, damping: 25 });
  expect(sheet.stiffness).toBeCloseTo(140 * 1.96);
  expect(sheet.damping / Math.sqrt(sheet.stiffness)).toBeCloseTo(25 / Math.sqrt(140));
});

test.each(['softest', 'soft', 'quick'] as const)('something sent on in the middle of its way knows where it is (%s)', (movement) => {
  jest.useFakeTimers({ now: 0 });
  setPace(movement);
  jest.spyOn(Animated, 'spring').mockReturnValue({ start: () => {}, stop: () => {}, reset: () => {} } as never);
  const at = new Glide(0, 10);
  at.to(100);
  jest.setSystemTime(100);
  const draws = Math.sqrt(soft(10).stiffness);
  // A spring that never swings past, a tenth of a second on its way.
  expect(at.where()).toBeCloseTo(100 - 100 * (1 + draws * 0.1) * Math.exp(-draws * 0.1), 5);
  jest.setSystemTime(5000);
  expect(at.where()).toBeCloseTo(100, 5);
  jest.mocked(Animated.spring).mockRestore();
});

test('each thing is felt its own way, strong or soft, and not at all when that is off', () => {
  const felt: unknown[] = [];
  mockKit.feel = (kind: string, strong: boolean) => felt.push([kind, strong]);
  mockKit.haptic = () => felt.push('old');
  feel('hold');
  setVibration('strong');
  feel('tick');
  setVibration('off');
  feel('on');
  expect(felt).toEqual([['hold', false], ['tick', true]]);
});

test('an app built before that has its one tick, where there always was one', () => {
  const felt = jest.fn();
  mockKit.haptic = felt;
  feel('tap');
  feel('back');
  expect(felt).toHaveBeenCalledTimes(1);
  setVibration('off');
  feel('tap');
  expect(felt).toHaveBeenCalledTimes(1);
});

test('an app comes out of the icon it was touched at, in the way chosen', () => {
  const from = jest.fn(() => true);
  mockKit.openAppFrom = from;
  const icon = { measureInWindow: (tell: (...at: number[]) => void) => tell(10, 20, 56, 56) };
  startApp('com.chat', placeOf(icon as never));
  startApp('com.work@10');
  mockFake.store.set('launcherSettings', JSON.stringify({ appsOpen: 'reveal' }));
  startApp(DIALER_ID);
  expect(from.mock.calls).toEqual([['com.chat', [10, 20, 56, 56], 'icon'], ['com.work@10', [], 'icon'], [DIALER_ID, [], 'reveal']]);
  expect(mockOpened).toEqual([]);
  from.mockReturnValue(false);
  expect(() => startApp('com.gone')).toThrow('there is no such app now');
});

test('the Phone app opens with its icon: its kept picture, which can be an empty one, is put aside for that moment', () => {
  jest.useFakeTimers();
  const hidden = () => JSON.parse(mockFake.store.get('recentsHidden') || '[]');
  const seen: string[][] = [];
  mockKit.openAppFrom = jest.fn(() => {
    seen.push(hidden());
    return true;
  });
  mockFake.store.set('recentsHidden', JSON.stringify(['com.bank']));
  startApp(DIALER_ID);
  startApp('com.chat');
  expect(seen).toEqual([['com.bank', DIALER_ID], ['com.bank', DIALER_ID]]);
  act(() => void jest.advanceTimersByTime(1100));
  expect(hidden()).toEqual(['com.bank']);
  // Hidden by the person: it stays so.
  mockFake.store.set('recentsHidden', JSON.stringify([DIALER_ID]));
  startApp(DIALER_ID);
  act(() => void jest.advanceTimersByTime(1100));
  expect(hidden()).toEqual([DIALER_ID]);
  jest.useRealTimers();
});

test('Messages: its card stays until the phone has done with moving the page, and only that one', () => {
  jest.useFakeTimers();
  const stays = () => JSON.parse(mockFake.store.get('recentsTune') || '{}').stays;
  const seen: unknown[] = [];
  mockKit.openAppFrom = jest.fn(() => { seen.push(stays()); return true; });
  mockFake.store.set('recentsTune', JSON.stringify({ sideBar: false }));
  startApp(MESSAGES_ID);
  startApp('com.chat');
  startApp(MESSAGES_ID);
  expect(seen).toEqual([640, undefined, 640]);
  act(() => void jest.advanceTimersByTime(1700));
  expect(JSON.parse(mockFake.store.get('recentsTune')!)).toEqual({ sideBar: false });
  jest.useRealTimers();
});

test('as the phone does it, or in an app built before that: the old way', () => {
  const profile = jest.fn();
  mockKit.launchProfileApp = profile;
  startApp('com.chat');
  mockKit.openAppFrom = jest.fn();
  mockFake.store.set('launcherSettings', JSON.stringify({ appsOpen: 'phone' }));
  startApp('com.mail');
  startApp('com.work@10');
  startApp(DIALER_ID);
  expect(mockOpened).toEqual(['com.chat', 'com.mail']);
  expect(profile).toHaveBeenCalledWith('com.work@10');
  expect(mockOwnPhone).toHaveBeenCalledTimes(1);
  expect(mockKit.openAppFrom).not.toHaveBeenCalled();
});

const page = (
  <LauncherSettingsProvider>
    <MovementSettings />
    <ChoiceSheet />
  </LauncherSettingsProvider>
);
const words = () => tree!.root.findAll((n) => typeof n.type === 'string' && (n.type as string) === 'Text').map((n) => n.props.children).flat().join('|');

test('the page offers what this build can do, and a choice counts at once', () => {
  jest.useFakeTimers();
  mockKit.haptic = jest.fn();
  show(page);
  expect(words()).toContain('Vibration');
  expect(words()).not.toContain('Apps open');
  expect(words()).not.toContain('Highest screen speed');
  press('Movement');
  press('Quick');
  expect(saved().movement).toBe('quick');
  expect(paced(420)).toBe(300);
  act(() => jest.advanceTimersByTime(2000));
  press('Vibration');
  // One strength only.
  expect(words()).not.toContain('Strong');
  press('Off');
  expect(saved().vibration).toBe('off');
  // Once for "Quick"; "Off" is not felt any more.
  expect(mockKit.haptic).toHaveBeenCalledTimes(1);
});

test('the new build has all four, and the screen takes over its speed at once', () => {
  jest.useFakeTimers();
  const speed = jest.fn();
  Object.assign(mockKit, { feel: jest.fn(), openAppFrom: jest.fn(), applyScreenSpeed: speed, screenSpeed: () => 119.99 });
  show(page);
  expect(words()).toContain('Up to 120 pictures a second');
  press('Highest screen speed');
  expect(mockFake.store.get('fastScreen')).toBe('off');
  expect(speed).toHaveBeenCalledTimes(1);
  press('Vibration');
  press('Strong');
  // Felt as it was chosen.
  expect(mockKit.feel).toHaveBeenLastCalledWith('tap', true);
  act(() => jest.advanceTimersByTime(2000));
  press('Apps open');
  press('In a circle');
  expect(saved().appsOpen).toBe('reveal');
});

describe('a swipe back over a centre', () => {
  const blur = jest.fn();
  const back = (part: number) => act(() => mockHeard.get('onPanelBack')!({ part }));
  beforeEach(() => {
    jest.useFakeTimers();
    blur.mockClear();
    Object.assign(mockKit, {
      panelBlur: blur,
      panelTint: jest.fn(),
      addListener: (name: string, hear: never) => (mockHeard.set(name, hear), { remove: () => mockHeard.delete(name) }),
    });
  });

  test('takes the page along, and brings it back when it is taken back', () => {
    show(<Panel kind="notifications" onClose={() => {}} blurred />);
    back(0.5);
    const [part, time] = blur.mock.calls.at(-1)!;
    expect(part).toBeGreaterThan(0.8);
    expect(part).toBeLessThan(1);
    expect(time).toBe(0);
    back(-1);
    expect(blur).toHaveBeenLastCalledWith(1, paced(300));
  });

  test('takes nothing along while something is open in it: that goes first', () => {
    const shut = jest.fn();
    const Open = () => (useStepBack(true, shut), null);
    show(
      <>
        <Panel kind="notifications" onClose={() => {}} blurred />
        <Open />
      </>,
    );
    back(0.5);
    expect(blur).not.toHaveBeenCalled();
  });

  test('is told to Android once something was done about it, so that only a stuck page is closed by the next one', () => {
    const { controlCenter } = jest.requireMock('../src/controlcenter/native');
    let press!: () => boolean;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, hear) => {
      press = hear as typeof press;
      return { remove: () => {} };
    });
    const shut = jest.fn();
    const Open = () => (useStepBack(true, shut), null);
    show(<Open />);
    controlCenter.setPanelBack.mockClear();
    expect(press()).toBe(true);
    expect(shut).toHaveBeenCalled();
    expect(controlCenter.setPanelBack).toHaveBeenCalledWith(true);
    jest.mocked(BackHandler.addEventListener).mockRestore();
  });
});
