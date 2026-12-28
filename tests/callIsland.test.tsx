import { act, create } from 'react-test-renderer';

const mockCall = { ui: null as null | Record<string, unknown>, audio: { route: 1, mask: 1, muted: false } };
const mockDid: string[] = [];
jest.mock('../modules/launcher-kit', () => ({ LauncherKit: { ...require('./helpers').shared.kit } }));
jest.mock('../src/dialer/calls', () => ({ useCallState: () => ({ ui: mockCall.ui, audio: mockCall.audio }) }));
jest.mock('../src/dialer/native', () => ({
  CALL_STATE: { RINGING: 2, HOLDING: 3, ACTIVE: 4, DISCONNECTED: 7 },
  ROUTE: { EARPIECE: 1, SPEAKER: 8 },
  quiet: () => {},
  Native: {
    openInCall: async () => void mockDid.push('open'),
    openKeypad: async () => void mockDid.push('keypad'),
    hangUp: async () => void mockDid.push('end'),
    setMuted: async (m: boolean) => void mockDid.push(`mute ${m}`),
    setRoute: async (r: number) => void mockDid.push(`route ${r}`),
  },
}));

import { CallIsland } from '../src/components/CallIsland';

test('the call pill shows only during a call, returns to it, and holds its buttons', () => {
  let tree!: ReturnType<typeof create>;
  act(() => void (tree = create(<CallIsland />)));
  expect(tree.toJSON()).toBeNull();
  mockCall.ui = { state: 2, name: 'Ravi Kumar', number: '+91 90000 00000', connectTimeMs: 0 };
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
