// The call screen stays as long as the call lasts; only the person takes it away (the owner's film of 30 Dec, 1:31 pm).
import React from 'react';
import renderer, {act} from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const {createContext, useContext} = jest.requireActual('react');
  const SafeAreaInsetsContext = createContext({top: 24, bottom: 16, left: 0, right: 0});
  return {SafeAreaInsetsContext, SafeAreaProvider: ({children}: {children: unknown}) => children, useSafeAreaInsets: () => useContext(SafeAreaInsetsContext)};
});

// The phone of the owner.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({__esModule: true, default: () => ({width: 359, height: 789, scale: 3, fontScale: 1})}));

// The phone: every question waits in one line, as in Expo. `slow` is how long that line takes for each.
interface Phone {call: object | null; ended: object | null; slow: number; did: string[]; prefs: object; hears: Record<string, ((e: {json: string | null}) => void)[]>; line: Promise<unknown>}
jest.mock('expo', () => {
  const mockPhone: Phone = {call: null, ended: null, slow: 0, did: [], prefs: {}, hears: {}, line: Promise.resolve()};
  const act: Record<string, () => unknown> = {
    getCallState: () => mockPhone.call && JSON.stringify(mockPhone.call),
    getEnded: () => mockPhone.ended && JSON.stringify(mockPhone.ended),
    getCallAudio: () => null,
    isRecording: () => false,
    getPrefs: () => JSON.stringify(mockPhone.prefs),
    getRecordings: () => '[]',
    getContacts: () => '[]',
    getRecents: () => '[]',
    closeInCall: () => mockPhone.did.push('close'),
    openInCall: () => mockPhone.did.push('open'),
    placeCall: () => mockPhone.did.push('call'),
    toggleHold: () => mockPhone.did.push('hold'),
    swap: () => mockPhone.did.push('swap'),
    merge: () => mockPhone.did.push('merge'),
    openKeypad: () => mockPhone.did.push('add'),
    clearEnded: () => {
      mockPhone.ended = null;
      mockPhone.hears.callEnded?.forEach(f => f({json: null}));
    },
  };
  const native = new Proxy({}, {
    get: (_t, name: string) => {
      if (name === 'addListener') return (event: string, f: (e: {json: string | null}) => void) => ((mockPhone.hears[event] ??= []).push(f), {remove: () => {}});
      if (name === 'front') return () => 'incall';
      if (name === 'getPhoneStatus') return () => ({});
      return () => (mockPhone.line = mockPhone.line.then(() => (mockPhone.slow ? new Promise(r => setTimeout(r, mockPhone.slow)) : undefined)).then(() => (name in act ? act[name]() : true)));
    },
  });
  return {requireOptionalNativeModule: () => native, mockPhone};
});

import {CallRoot} from '../../src/dialer/root';

const {mockPhone} = jest.requireMock('expo') as {mockPhone: Phone};

const CALL = {state: 4, number: '+910000000198', name: 'Asha Test', connectTimeMs: 1, callCount: 1, canMerge: false, isConference: false, canHold: true, heldLabel: null, simLabel: null, participants: []};
const ENDED = {number: '+910000000198', name: 'Asha Test', durationSec: 9, simId: null};
const tells = (event: string, value: object | null) => act(async () => mockPhone.hears[event]?.forEach(f => f({json: value && JSON.stringify(value)})));
// Each step by itself: within one act() React would keep every change back until its end.
const wait = async (ms: number) => {
  for (let i = 0; i < ms / 50; i++)
    await act(async () => {
      jest.advanceTimersByTime(50);
      for (let k = 0; k < 12; k++) await Promise.resolve();
    });
};
const button = (label: string) => tree.root.findAll(n => n.props.label === label && typeof n.props.size === 'number')[0];
const words = (t: renderer.ReactTestRenderer) => t.root.findAll(n => typeof n.type === 'string').flatMap(n => n.children.filter((c): c is string => typeof c === 'string')).join(' | ');
let tree: renderer.ReactTestRenderer;
const open = () => act(async () => void (tree = renderer.create(<CallRoot />)));

beforeEach(() => {
  jest.useFakeTimers();
  Object.assign(mockPhone, {call: null, ended: null, slow: 0, did: [], prefs: {}, line: Promise.resolve()});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  act(() => tree.unmount());
  await tells('callState', null);
  await tells('callEnded', null);
  jest.useRealTimers();
});

test('a phone slow to answer does not cost a live call its screen', async () => {
  mockPhone.call = CALL;
  mockPhone.slow = 400; // the answers come after 0.8 s and later
  await open();
  await wait(12000);
  expect(button('End')).toBeTruthy();
  expect(mockPhone.did).toEqual([]);
});

test('a call the phone has told of is on the screen at once', async () => {
  mockPhone.call = CALL;
  mockPhone.slow = 5000;
  await tells('callState', CALL);
  await open();
  expect(button('End')).toBeTruthy();
});

test('with no call left it goes', async () => {
  await open();
  await wait(900);
  expect(mockPhone.did).toEqual(['close']);
});

test('an order to close that comes late, over a new call, is taken back', async () => {
  mockPhone.slow = 300;
  await open();
  for (let i = 0; i < 200 && !mockPhone.did.includes('close'); i++) await wait(50);
  mockPhone.call = CALL; // it had come while the order waited
  await wait(900);
  expect(mockPhone.did).toEqual(['close', 'open']);
});

test('after the summary it closes by itself; Call Back keeps it for the new call', async () => {
  mockPhone.ended = ENDED;
  await open();
  await wait(3000);
  expect(words(tree)).toContain('Call ended');
  expect(mockPhone.did).toEqual([]);
  const again = tree.root.findAll(n => n.props.label === 'Call Back' && typeof n.props.onPress === 'function')[0];
  await act(async () => again.props.onPress());
  await wait(3000);
  expect(mockPhone.did).toEqual(['call']);
  mockPhone.call = CALL;
  await tells('callState', CALL);
  await wait(9000);
  expect(button('End')).toBeTruthy();
  expect(mockPhone.did).toEqual(['call']);
});

test('untouched, the summary goes after six seconds', async () => {
  mockPhone.ended = ENDED;
  await open();
  await wait(5000);
  expect(mockPhone.did).toEqual([]);
  await wait(2000);
  expect(mockPhone.did).toContain('close');
});

const card = () => tree.root.findAll(n => n.props.accessibilityLabel === 'Close' && typeof n.props.onPress === 'function');

test('"Close" leaves the card there until the phone has taken the screen away, and no empty one is seen', async () => {
  mockPhone.ended = ENDED;
  await open();
  await wait(1500);
  expect(words(tree)).toContain('Asha Test');
  await act(async () => card()[0].props.onPress());
  await wait(400);
  expect(mockPhone.did).toContain('close');
  expect(words(tree)).toContain('Asha Test');
  // The next call has the screen to itself, and its own card after it.
  await tells('callState', {...CALL, name: 'Ravi Test'});
  expect(words(tree)).toContain('Ravi Test');
  expect(words(tree)).not.toContain('Asha Test');
});

test('the page of a call that comes back out of the pill is there at once; the next call comes in softly', async () => {
  const {Appear} = jest.requireActual('../../src/design/Appear') as {Appear: React.ComponentType<{still?: boolean}>};
  const still = () => tree.root.findAllByType(Appear).some(a => a.props.still === true);
  mockPhone.call = CALL;
  await open();
  await wait(1000);
  expect(still()).toBe(false);
  act(() => tree.unmount());
  await open();
  expect(still()).toBe(true);
  mockPhone.call = null;
  await tells('callState', null);
  act(() => tree.unmount());
  await open();
  expect(still()).toBe(false);
});

test.each([true, false])('the six buttons stand three in a row (larger buttons: %s)', async big => {
  mockPhone.prefs = {big_buttons: big};
  mockPhone.call = {...CALL, state: 1};
  await open();
  await wait(1000);
  await tells('callState', CALL); // drawn with what was read meanwhile
  const six = ['Speaker', 'Record', 'Mute', 'More', 'End', 'Keypad'].map(button);
  expect(six.map(b => b.props.size)).toEqual(Array(6).fill(big ? 84 : 72));
  const around = (is: (style: {width?: number; flexWrap?: string}) => boolean) => {
    let n = six[0].parent;
    while (n && !is(n.props.style ?? {})) n = n.parent;
    return n!.props.style;
  };
  const place = around(s => !!s.width).width;
  const row = around(s => s.flexWrap === 'wrap');
  expect(row.width).toBe(3 * place);
  expect(row.width).toBeLessThanOrEqual(359 - 2 * 12);
});

test.each([
  ['a call', {}, 'Record', ['Add Call', 'Hold', 'Call Note'], []],
  ['a call on hold', {state: 3}, 'Resume', ['Add Call', 'Record', 'Call Note'], ['Add Call', 'Record']],
  ['a call that is not answered yet', {state: 1, canHold: false}, 'Record', ['Add Call', 'Hold', 'Call Note'], ['Add Call', 'Hold']],
  ['a second one on hold', {callCount: 2, heldLabel: 'Ravi Test', canHold: false}, 'Swap', ['Add Call', 'Hold', 'Record', 'Call Note'], ['Hold']],
  ['two that can be joined', {callCount: 2, heldLabel: 'Ravi Test', canMerge: true}, 'Merge', ['Add Call', 'Hold', 'Swap Calls', 'Record', 'Call Note'], []],
  ['several joined', {callCount: 2, isConference: true}, 'People', ['Add Call', 'Hold', 'Record', 'Call Note'], []],
])('%s: the middle button is the one wanted now, and the rest is behind More', async (_n, state, middle, more, off) => {
  mockPhone.call = {...CALL, ...state};
  await open();
  await wait(1000);
  expect(button(middle)).toBeTruthy();
  await act(async () => button('More').props.onPress());
  await wait(600);
  const {DropMenu} = jest.requireActual('../../src/dialer/components/overlay') as {DropMenu: React.ComponentType<{actions: {label: string; disabled?: boolean}[]}>};
  const actions = tree.root.findByType(DropMenu).props.actions as {label: string; disabled?: boolean}[];
  expect(actions.map(a => a.label)).toEqual(more);
  expect(actions.filter(a => a.disabled).map(a => a.label)).toEqual(off);
});

test('Hold, Add Call and the other call on hold do what they say', async () => {
  mockPhone.call = {...CALL, callCount: 2, heldLabel: 'Ravi Test', canMerge: true};
  await open();
  await wait(1000);
  const pick = async (label: string) => {
    await act(async () => button('More').props.onPress());
    await wait(600);
    const row = tree.root.findAll(n => typeof n.props.onPress === 'function' && n.findAll(c => (c.type as unknown) === 'Text' && c.props.children === label).length > 0).at(-1)!;
    await act(async () => row.props.onPress({nativeEvent: {}}));
    await wait(600);
  };
  await pick('Hold');
  await pick('Add Call');
  await act(async () => button('Merge').props.onPress());
  await act(async () => tree.root.findAll(n => n.props.accessibilityLabel === 'Ravi Test, on hold. Swap' && typeof n.props.onPress === 'function')[0].props.onPress());
  await wait(100);
  expect(mockPhone.did).toEqual(['hold', 'add', 'merge', 'swap']);
});
