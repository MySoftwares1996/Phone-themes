import { act, create } from 'react-test-renderer';

const mockCall = { ui: null as null | Record<string, unknown>, audio: { route: 1, mask: 1, muted: false } };
const mockDid: string[] = [];
jest.mock('../modules/launcher-kit', () => ({ LauncherKit: { ...require('./helpers').shared.kit } }));
jest.mock('../src/dialer/calls', () => ({ useCallState: () => ({ ui: mockCall.ui, audio: mockCall.audio }), answerCall: async () => void mockDid.push('answer') }));
jest.mock('../src/dialer/native', () => ({
  CALL_STATE: { RINGING: 2, HOLDING: 3, ACTIVE: 4, DISCONNECTED: 7 },
  ROUTE: { EARPIECE: 1, SPEAKER: 8 },
  quiet: () => {},
  Native: {
    openInCall: async () => void mockDid.push('open'),
    answer: async () => void mockDid.push('answer'),
    openKeypad: async () => void mockDid.push('keypad'),
    hangUp: async () => void mockDid.push('end'),
    setMuted: async (m: boolean) => void mockDid.push(`mute ${m}`),
    setRoute: async (r: number) => void mockDid.push(`route ${r}`),
  },
}));

import { CallIsland } from '../src/components/CallIsland';
import { CallCard } from '../src/controlcenter/CallCard';

test('the call pill shows only during a call, returns to it, and holds its buttons', () => {
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<CallIsland />)));
  expect(tree.toJSON()).toBeNull();
  mockCall.ui = { state: 2, name: 'Ravi Kumar', number: '+91 90000 00000', connectTimeMs: 0 };
  // Its screen comes up first.
  act(() => tree.update(<CallIsland />));
  expect(tree.toJSON()).toBeNull();
  mockCall.ui = { ...mockCall.ui, state: 4, connectTimeMs: Date.now() - 9000 };
  act(() => tree.update(<CallIsland />));
  const pill = () => tree.root.findAll((n) => /Return to the call/.test(n.props.accessibilityLabel ?? '') && !!n.props.onPress)[0];
  expect(pill().props.accessibilityLabel).toMatch(/0:(08|09)/);
  act(() => pill().props.onPress());
  act(() => pill().props.onLongPress());
  const press = (label: string) => act(() => tree.root.findAll((n) => n.props.accessibilityLabel === label && !!n.props.onPress)[0].props.onPress());
  press('Mute call');
  press('Speaker');
  press('End call');
  expect(mockDid).toEqual(['open', 'mute true', 'route 8', 'end']);
  // With the native pill over the screen, only its room is left.
  const { LauncherKit } = require('../modules/launcher-kit');
  LauncherKit.callIslandShowing = () => true;
  act(() => tree.update(<CallIsland />));
  expect(tree.root.findAll((n) => n.props.testID === 'pill-room').length).toBeGreaterThan(0);
  expect(pill()).toBeUndefined();
  delete LauncherKit.callIslandShowing;
  act(() => tree.unmount());
});

const { LauncherKit: kit } = require('../modules/launcher-kit');
const button = (tree: ReturnType<typeof create>, label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label && !!n.props.onPress)[0];

test('a call that rings on after its screen was left has its pill on the home screen, with Decline and Answer', async () => {
  jest.useFakeTimers();
  mockDid.length = 0;
  mockCall.ui = { state: 2, name: 'Ravi Kumar', number: '+91 90000 00000', connectTimeMs: 0 };
  // The bar's own pill of an older app stays away while it rings: it must not keep this one away too.
  kit.callInBar = () => true;
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<CallIsland />)));
  expect(tree.toJSON()).toBeNull();
  act(() => jest.advanceTimersByTime(1300));
  expect(button(tree, 'Incoming call from Ravi Kumar. Open the call')).toBeDefined();
  await act(async () => button(tree, 'Answer call').props.onPress());
  act(() => button(tree, 'Decline call').props.onPress());
  expect(mockDid).toEqual(['answer', 'open', 'end']);
  // The new app's pill has it, over every screen.
  kit.ringsInPill = () => true;
  act(() => tree.update(<CallIsland />));
  expect(tree.toJSON()).toBeNull();
  act(() => tree.unmount());
  delete kit.callInBar;
  delete kit.ringsInPill;
  jest.useRealTimers();
});

test('the Notification Center has a card for the call, ringing and answered', () => {
  let tree!: ReturnType<typeof create>;
  mockCall.ui = { state: 2, name: 'Ravi Kumar', number: '+91 90000 00000', connectTimeMs: 0 };
  act(() => void (tree = create(<CallCard />)));
  expect(JSON.stringify(tree.toJSON())).toContain('Incoming call');
  expect(button(tree, 'Answer call')).toBeDefined();
  mockCall.ui = { ...mockCall.ui, state: 4, connectTimeMs: Date.now() - 9000 };
  act(() => tree.update(<CallCard />));
  expect(JSON.stringify(tree.toJSON())).toContain('Ongoing call');
  expect(button(tree, 'End call')).toBeDefined();
  expect(button(tree, 'Answer call')).toBeUndefined();
  act(() => tree.unmount());
});
