import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { CallInfo } from '../modules/launcher-kit';
import { FallbackCallScreen, pickCall } from '../src/calls/FallbackCallScreen';
import { buildSetupChecks } from '../src/settings/health';

const mockKit = {
  calls: [] as unknown[],
  getCalls: () => mockKit.calls,
  finishDialer: jest.fn(),
  answerCall: jest.fn(),
  endCall: jest.fn(),
  setCallSpeaker: jest.fn(),
};
jest.mock('../modules/launcher-kit', () => ({
  get LauncherKit() {
    return mockKit;
  },
}));
jest.mock('../src/phoneApp', () => ({ openDefaultAppsSettings: jest.fn() }));
jest.mock('@expo/vector-icons', () => ({ MaterialIcons: () => null }));

const call = (state: CallInfo['state'], id = 'a') =>
  ({ id, number: '123', name: 'Maya', state, connectedAt: null, canHold: false, outgoing: false }) as CallInfo;

let tree: ReactTestRenderer | undefined;
const open = (forCall: boolean) => act(() => void (tree = create(<FallbackCallScreen call={forCall} />)));
const press = (label: string) =>
  act(() => tree!.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0].props.onPress());
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockKit.calls = [];
});
afterEach(() => {
  act(() => tree?.unmount());
  jest.useRealTimers();
});

test('an incoming call can be answered, then ended, and the screen closes after it', () => {
  mockKit.calls = [call('ringing')];
  open(true);
  wait(10);
  press('Answer');
  expect(mockKit.answerCall).toHaveBeenCalledWith('a');
  mockKit.calls = [call('active')];
  wait(500);
  press('End call');
  expect(mockKit.endCall).toHaveBeenCalledWith('a');
  expect(mockKit.finishDialer).not.toHaveBeenCalled();
  mockKit.calls = [call('ended')];
  wait(500);
  expect(mockKit.finishDialer).toHaveBeenCalled();
});

test('opened with no call it closes at once; opened for a call it waits for it', () => {
  open(false);
  wait(10);
  expect(mockKit.finishDialer).toHaveBeenCalled();
  act(() => tree!.unmount());
  mockKit.finishDialer.mockClear();
  open(true);
  wait(1000);
  expect(mockKit.finishDialer).not.toHaveBeenCalled();
  wait(2000);
  expect(mockKit.finishDialer).toHaveBeenCalled();
});

test('a ringing call comes before the one being talked on', () => {
  expect(pickCall([call('active', 'x'), call('ringing', 'y')])?.id).toBe('y');
  expect(pickCall([call('ended')])).toBeNull();
});

test('the setup list asks for another Phone app only while this app still is it', () => {
  const base = { isDefault: true, notificationAccess: true, overlayWanted: false, overlayPermitted: true, topEdge: true, topEdgeEnabled: true };
  expect(buildSetupChecks({ ...base, stillPhoneApp: true })[0].id).toBe('phoneApp');
  expect(buildSetupChecks(base).some((c) => c.id === 'phoneApp')).toBe(false);
});
