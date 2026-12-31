// The call screen goes into the pill at the top: a finger that goes up on it, and Back (the owner's yes to the preview, 31 Dec).
import React from 'react';
import {BackHandler} from 'react-native';
import renderer, {act} from 'react-test-renderer';

const mockKit = {pulled: 0, leaves: 0, can: true};
jest.mock('../../modules/launcher-kit', () => ({LauncherKit: {
  ...require('../helpers').shared.kit,
  callPulled: () => void mockKit.pulled++,
  callLeaves: () => (mockKit.leaves++, mockKit.can),
}}));
jest.mock('react-native-safe-area-context', () => {
  const {createContext, useContext} = jest.requireActual('react');
  const SafeAreaInsetsContext = createContext({top: 24, bottom: 16, left: 0, right: 0});
  return {SafeAreaInsetsContext, SafeAreaProvider: ({children}: {children: unknown}) => children, useSafeAreaInsets: () => useContext(SafeAreaInsetsContext)};
});
jest.mock('expo', () => {
  const mockPhone: {call: object | null} = {call: null};
  const native = new Proxy({}, {
    get: (_t, name: string) => {
      if (name === 'addListener') return () => ({remove: () => {}});
      if (name === 'front') return () => 'incall';
      if (name === 'getPhoneStatus') return () => ({});
      return async () => (name === 'getCallState' ? JSON.stringify(mockPhone.call) : name === 'getPrefs' ? '{}' : /^get(Recordings|Contacts|Recents)$/.test(name) ? '[]' : name === 'isRecording' ? false : null);
    },
  });
  return {requireOptionalNativeModule: () => native, mockPhone};
});

import {CallRoot} from '../../src/dialer/root';
import {Hand} from '../hand';

const {mockPhone} = jest.requireMock('expo') as {mockPhone: {call: object | null}};
const CALL = {number: '+910000000198', name: 'Asha Test', connectTimeMs: 1, callCount: 1, canMerge: false, isConference: false, canHold: true, heldLabel: null, simLabel: null, participants: []};

type Heard = Parameters<typeof BackHandler.addEventListener>[1];
let backs: Heard[] = [];
const back = () => [...backs].reverse().some(f => f({} as Parameters<Heard>[0]) === true);
let tree: renderer.ReactTestRenderer;
const open = async (state: number) => {
  mockPhone.call = {...CALL, state};
  await act(async () => void (tree = renderer.create(<CallRoot />)));
  for (let i = 0; i < 20; i++) await act(async () => void jest.advanceTimersByTime(50));
};

beforeEach(() => {
  jest.useFakeTimers();
  Object.assign(mockKit, {pulled: 0, leaves: 0, can: true});
  backs = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, f) => (backs.push(f), {remove: () => void (backs = backs.filter(x => x !== f))}));
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test.each([['ringing', 2], ['answered', 4]])('%s: a finger that goes up takes the page along, and Back takes it to the pill', async (_n, state) => {
  await open(state);
  // The outermost of what listens is the page itself.
  const page = tree.root.findAll(n => typeof n.type === 'string' && !!n.props.onMoveShouldSetResponder)[0];
  const pull = (dx: number, dy: number) => {
    const h = new Hand(page);
    h.down(180, 500);
    h.move(dx, dy);
    h.up();
  };
  pull(0, 60);
  pull(80, -30);
  pull(0, -6);
  expect(mockKit.pulled).toBe(0);
  pull(4, -40);
  expect(mockKit.pulled).toBe(1);
  expect(tree.root.findAll(n => n.props.nativeID === 'call-face' && typeof n.type === 'string')).toHaveLength(1);
  act(() => void expect(back()).toBe(true));
  expect(mockKit.leaves).toBe(1);
  // Where the pill can't take it, Android does as it always did.
  mockKit.can = false;
  expect(back()).toBe(false);
});

test('Back closes the keypad first', async () => {
  await open(4);
  const pad = tree.root.findAll(n => /keypad/i.test(n.props.label ?? n.props.accessibilityLabel ?? '') && typeof n.props.onPress === 'function')[0];
  await act(async () => pad.props.onPress());
  act(() => void expect(back()).toBe(true));
  expect(mockKit.leaves).toBe(0);
  act(() => void expect(back()).toBe(true));
  expect(mockKit.leaves).toBe(1);
});
