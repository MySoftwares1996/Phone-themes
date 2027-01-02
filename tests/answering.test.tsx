// Between "Answer" and the call the network may take seconds, in which the phone goes on saying that it rings: the page tells of the answer.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

const mockPhone = { hears: {} as Record<string, (v: unknown) => void>, answers: 0, fails: false, front: null as string | null };
const mockRings = { state: 2, number: '5550001', name: 'Asha', simLabel: null, connectTimeMs: 0 };
jest.mock('../src/dialer/native', () => ({
  CALL_STATE: { RINGING: 2, ACTIVE: 4 },
  ROUTE: {},
  quiet: () => {},
  front: () => mockPhone.front,
  onFront: () => () => {},
  onNative: (event: string, hear: (v: unknown) => void) => void (mockPhone.hears[event] = hear),
  Native: {
    answer: async () => {
      mockPhone.answers++;
      if (mockPhone.fails) throw new Error('no call');
      return true;
    },
    callState: async () => mockRings,
    ended: async () => null,
    callAudio: async () => null,
    isRecording: async () => false,
    photo: async () => null,
    contacts: async () => [],
    spamFlags: async () => [],
  },
}));
jest.mock('../src/dialer/spamFlags', () => ({ useSpamFlags: () => () => false }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockStyle = { call_style: 0 };
const mockPref = (name: string) => (name === 'call_style' ? mockStyle.call_style : 0);
jest.mock('../src/dialer/prefs', () => ({ usePrefs: () => ({ get: (name: string) => mockPref(name) }), getPref: (name: string) => mockPref(name) }));

import { answerCall, callCovers, useCallState } from '../src/dialer/calls';
import { Ringing } from '../src/dialer/incall/Ringing';

const Page = () => {
  const { ui, taken } = useCallState();
  return ui ? <Ringing ui={ui} taken={taken} /> : null;
};
const words = (tree: ReactTestRenderer) => JSON.stringify(tree.toJSON());
const phone = (event: string, value: unknown) => act(async () => mockPhone.hears[event]!(value));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function rings() {
  let tree!: ReactTestRenderer;
  await act(async () => void (tree = create(<Page />)));
  await phone('callState', { ...mockRings });
  return tree;
}

test('an answer is told of at once, and can be given again when it did not connect', async () => {
  const tree = await rings();
  expect(words(tree)).toContain('Incoming call');
  expect(words(tree)).not.toContain('Connecting…');
  const knob = tree.root.findAll((n) => n.props.accessibilityLabel === 'Answer' && !!n.props.onAccessibilityTap)[0]!;
  await act(async () => knob.props.onAccessibilityTap());
  expect(mockPhone.answers).toBe(1);
  expect(words(tree)).toContain('Connecting…');
  expect(words(tree)).not.toContain('Incoming call');
  await act(async () => jest.advanceTimersByTime(15_100));
  expect(words(tree)).toContain('Incoming call');
  await act(async () => tree.unmount());
});

test('connected, over, failed or another one rings: nothing connects any more', async () => {
  const tree = await rings();
  const answer = () => act(async () => void answerCall().catch(() => {}));
  await answer();
  expect(words(tree)).toContain('Connecting…');
  await phone('callState', { ...mockRings, number: '5550002', name: 'Ravi' });
  expect(words(tree)).not.toContain('Connecting…');
  await answer();
  await phone('callState', { ...mockRings, number: '5550002', name: 'Ravi', state: 4 });
  expect(words(tree)).not.toContain('Connecting…');
  await phone('callState', { ...mockRings });
  mockPhone.fails = true;
  await answer();
  expect(words(tree)).not.toContain('Connecting…');
  await act(async () => tree.unmount());
});

test('the button that accepts goes the same way', async () => {
  mockStyle.call_style = 1;
  mockPhone.fails = false;
  const tree = await rings();
  const press = () => tree.root.findAll((n) => n.props.label === 'Accept' && !!n.props.onPress)[0]!;
  await act(async () => press().props.onPress());
  expect(words(tree)).toContain('Connecting…');
  expect(press().props.disabled).toBe(true);
  await act(async () => tree.unmount());
});

test('what lies under the call’s page asks the phone for nothing meanwhile', async () => {
  const tree = await rings();
  expect(callCovers()).toBe(true);
  await phone('callState', { ...mockRings, state: 4 });
  mockPhone.front = 'incall';
  expect(callCovers()).toBe(true);
  // In the pill, and the page of something else in front.
  mockPhone.front = null;
  expect(callCovers()).toBe(false);
  await act(async () => tree.unmount());
});
