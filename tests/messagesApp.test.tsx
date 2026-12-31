// The Messages app itself, worked by the names on it: list, chat, sending, later, codes. The phone side is a small copy.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Animated, AppState, PermissionsAndroid } from 'react-native';

import type { Asked, Chat, Message, Plan } from '../src/messages/native';
import { treeOf, type Tree } from './settingsTree';

const mockNow = Date.now();
const mockWho = (number: string, name: string | null = null, star = false) => ({ number, name, photo: null, star });
/** What comes with being the message app. */
let mockGiven = false;
const mockPhone = {
  ours: true,
  sent: [] as { text: string; to: string[]; at?: number; kind?: string }[],
  copied: '',
  saved: {} as Record<string, string | null>,
  chats: [] as Chat[],
  messages: [] as Message[],
  plans: [] as Plan[],
  gone: [] as unknown[],
  /** What Android does with the question: a yes, or it closes it unseen. */
  asks: true,
  lists: 0,
  recents: [] as boolean[],
  /** Before the messages of a chat are told. */
  slow: null as Promise<void> | null,
  listeners: {} as Record<string, ((e: { json: string | null }) => void)[]>,
};
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  requireOptionalNativeModule: (name: string) => {
    if (name !== 'Messages') return null;
    const p = mockPhone;
    const of: Record<string, unknown> = {
      isDefault: () => p.ours, front: () => 'messages', mayBeRestricted: () => false,
      chatsAsync: async () => JSON.stringify(p.chats), messagesAsync: async () => { await p.slow; return JSON.stringify(p.messages); },
      searchAsync: async (w: string) => JSON.stringify(p.messages.filter((m) => m.text.includes(w))),
      threadAsync: async () => 7, peopleAsync: async () => JSON.stringify([mockWho('9800000002', 'Priya')]),
      sendAsync: async (j: string) => { p.sent.push(JSON.parse(j)); return 7; }, planAsync: async (j: string) => { p.sent.push(JSON.parse(j)); return 'p'; },
      plannedAsync: async () => JSON.stringify(p.plans), deleteAsync: async (ids: string[]) => { p.gone.push(ids); return 1; }, deleteChatAsync: async (id: number) => { p.gone.push(id); return 1; },
      sims: () => JSON.stringify({ usual: 1, list: [{ sub: 1, slot: 1, name: 'A' }] }),
      saved: (k: string) => p.saved[k] ?? null, save: (k: string, v: string | null) => void (p.saved[k] = v), copy: (t: string) => void (p.copied = t),
      addListener: (n: string, l: never) => { (p.listeners[n] ??= []).push(l); return { remove() {} }; },
      askDefaultAsync: async () => (p.ours = p.asks), openDefaults: () => { p.lists++; return true; },
    };
    return new Proxy(of, { get: (t, n: string) => t[n] ?? (n.endsWith('Async') ? async () => null : () => null) });
  },
}));
jest.mock('../modules/launcher-kit', () => ({ LauncherKit: new Proxy({ addListener: () => ({ remove() {} }), getPhoneStatus: () => ({ darkTheme: false }), setRecentsOverride: (on: boolean) => void mockPhone.recents.push(on) } as Record<string, unknown>, { get: (t, n: string) => t[n] ?? (() => null) }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 40, bottom: 16, left: 0, right: 0 }), SafeAreaInsetsContext: require('react').createContext(null), SafeAreaProvider: ({ children }: { children: unknown }) => children,
}));

const message = (id: string, minutes: number, text: string, more: Partial<Message> = {}): Message => ({ id, thread: 7, at: mockNow - minutes * 60_000, text, mine: false, from: '9800000002', sub: 1, state: 'in', code: null, ...more });
let r: ReactTestRenderer;
let s: Tree;
const settle = () => act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
async function open(asked?: Asked) {
  const { MessagesRoot } = require('../src/messages/root');
  await act(async () => { r = create(<MessagesRoot asked={asked && JSON.stringify(asked)} />); });
  await settle();
  // The phone tells that it came to the front; what is the message app now is looked at again then.
  await act(async () => mockPhone.listeners.front.forEach((l) => l({ json: 'messages' })));
  await settle();
  s = treeOf(r);
}
/** Words on the screen, also those put together from parts. */
const sees = (text: string) => r.root.findAll((n) => typeof n.type === 'string' && [n.props.children].flat().filter((c) => typeof c === 'string').join('').includes(text)).length > 0;

/** Android's own pages come and go: what is told of that. */
function away() {
  const states: ((s: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, l: (s: string) => void) => { states.push(l); return { remove() {} }; }) as never);
  return states;
}

beforeEach(() => {
  mockGiven = false;
  jest.spyOn(PermissionsAndroid, 'check').mockImplementation(async () => mockGiven);
  // Animations stand at their end at once.
  for (const kind of ['timing', 'spring'] as const) jest.spyOn(Animated, kind).mockImplementation(((v: Animated.Value, c: { toValue: number }) => ({ start: (done?: (e: { finished: boolean }) => void) => { v.setValue?.(c.toValue); done?.({ finished: true }); }, stop() {}, reset() {} })) as never);
  Object.assign(mockPhone, {
    ours: true, asks: true, lists: 0, recents: [], slow: null, sent: [], copied: '', gone: [], plans: [],
    chats: [
      { id: 1, at: mockNow, last: '482913 is your OTP to log in.', picture: false, unread: 1, who: [mockWho('VM-DEMOBK-S')] },
      { id: 7, at: mockNow, last: 'Will you bring the cake?', picture: false, unread: 0, who: [mockWho('9800000002', 'Priya')] },
      { id: 9, at: mockNow, last: 'About the flat', picture: false, unread: 1, who: [mockWho('9800000077')] },
    ],
    messages: [message('s3', 1, 'Will you bring the cake?'), message('s2', 2, 'Sent it', { mine: true, state: 'failed' }), message('s1', 3, 'Hello')],
  });
});
afterEach(() => { act(() => r.unmount()); jest.restoreAllMocks(); });

test('the list: names, the code to copy, numbers without a name apart', async () => {
  await open();
  for (const words of ['DEMOBK', 'Priya', 'Unknown senders']) expect(sees(words)).toBe(true);
  expect(sees('About the flat')).toBe(false);
  await s.tap('Copy 482913');
  expect(mockPhone.copied).toBe('482913');
});

test('a chat asked for opens by itself; words go out to the right number', async () => {
  await open({ thread: 7 });
  expect(sees('Will you bring the cake?')).toBe(true);
  await s.type('Message', 'Yes');
  await s.tap('Send');
  await settle();
  expect(mockPhone.sent).toEqual([expect.objectContaining({ text: 'Yes', to: ['9800000002'], sub: 1 })]);
  expect(s.field('Message').props.value).toBe('');
});

test('the list is there as the app opens: nothing in it comes up a second time', async () => {
  await open();
  expect(sees('Priya')).toBe(true);
  expect(Animated.spring).not.toHaveBeenCalled();
});

const pages = () => r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Message').length;
const chat = 'Priya. Will you bring the cake?';
const row = () => r.root.findAll((n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).startsWith(chat))[0];

test('a chat comes with its messages in it, once, however often it is tapped', async () => {
  await open();
  await act(async () => { row().props.onPress(); row().props.onPress(); });
  await settle();
  expect(sees('Hello')).toBe(true);
  expect(pages()).toBe(1);
});

test('a phone that takes long to read them: the page comes all the same, and they follow', async () => {
  await open();
  let ready = () => {};
  mockPhone.slow = new Promise((done) => (ready = done));
  jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
  await act(async () => row().props.onPress());
  expect(pages()).toBe(0);
  await act(async () => { jest.advanceTimersByTime(200); });
  jest.useRealTimers();
  await settle();
  expect(pages()).toBe(1);
  expect(sees('Hello')).toBe(false);
  ready();
  await settle();
  expect(sees('Hello')).toBe(true);
});

test('words of another app wait in the field until the person sends them', async () => {
  await open({ to: ['+91 98000 00002'], text: 'On my way' });
  await settle();
  expect(s.field('Message').props.value).toBe('On my way');
  expect(mockPhone.sent).toEqual([]);
});

test('a screenshot tapped on our own keyboard goes into the chat that is open; without one it asks to whom', async () => {
  const uri = 'content://ours.keyspictures/image/5';
  const comes = () => act(async () => { for (const l of mockPhone.listeners.open ?? []) (l as unknown as (e: { json: string }) => void)({ json: JSON.stringify({ picture: uri, here: true }) }); });
  await open({ thread: 7 });
  await s.type('Message', 'Look');
  await comes();
  await settle();
  expect(s.field('Message').props.value).toBe('Look');
  await s.tap('Send');
  await settle();
  expect(mockPhone.sent).toEqual([expect.objectContaining({ text: 'Look', picture: uri, to: ['9800000002'] })]);
});

test('send later is a plan, not a message', async () => {
  await open({ thread: 7 });
  await s.type('Message', 'Happy birthday');
  await s.go('More to send', 'Send later', 'Midnight');
  await settle();
  if (s.named('Send later')) await s.tap('Send later');
  await settle();
  expect(mockPhone.sent).toHaveLength(1);
  expect(mockPhone.sent[0]).toMatchObject({ kind: 'send', text: 'Happy birthday', to: ['9800000002'] });
  expect(new Date(mockPhone.sent[0].at!).getHours()).toBe(0);
});

test('a sender with a name takes no answer', async () => {
  mockPhone.messages = [message('s9', 1, '482913 is your OTP to log in.', { thread: 1, from: 'VM-DEMOBK-S', code: '482913' })];
  await open({ thread: 1 });
  expect(sees('This sender takes no answers')).toBe(true);
  expect(s.field('Message')).toBeUndefined();
});

test('its page in Settings: off sends to Android, the choices are kept', async () => {
  const { MessageSettings } = require('../src/components/help/messages');
  await act(async () => { r = create(<MessageSettings />); });
  s = treeOf(r);
  expect(s.isOn('Theme messages')).toBe(true);
  expect(s.isOn('Delete codes after a day')).toBe(false);
  const press = (name: string) => act(async () => r.root.findAll((n) => n.props?.accessibilityRole === 'switch' && n.props.accessibilityLabel === name && typeof n.props.onPress === 'function').at(-1)!.props.onPress());
  await press('Delete codes after a day');
  expect(s.isOn('Delete codes after a day')).toBe(true);
  expect(mockPhone.saved.dropCodes).toBe('true');
});

test('before the phone has made it the message app, it only asks', async () => {
  mockPhone.ours = false;
  await open();
  expect(sees('DEMOBK')).toBe(false);
  await s.tap('Use this app');
  await settle();
  expect(sees('DEMOBK')).toBe(true);
});

test('Android closes its question unseen: its list opens by itself, and the recent apps stay away until the way back', async () => {
  const states = away();
  const { setRecentsInPlace } = require('../src/recentsInPlace');
  setRecentsInPlace(true);
  Object.assign(mockPhone, { ours: false, asks: false });
  await open();
  await s.tap('Use this app');
  await settle();
  expect(mockPhone.lists).toBe(1);
  expect(mockPhone.recents).toEqual([true, false]);
  expect(sees('Choose “Phone Themes”')).toBe(true);
  // Back from the question itself, a moment later: the list is only opening.
  await act(async () => states.forEach((l) => l('active')));
  expect(mockPhone.recents.at(-1)).toBe(false);
  // Chosen there, and back.
  mockPhone.ours = true;
  jest.spyOn(Date, 'now').mockReturnValue(mockNow + 60_000);
  await act(async () => states.forEach((l) => l('active')));
  await settle();
  expect(mockPhone.recents.at(-1)).toBe(true);
  expect(sees('DEMOBK')).toBe(true);
  setRecentsInPlace(false);
});

test('a yes to the question: no list, and the recent apps are back at once', async () => {
  const { setRecentsInPlace } = require('../src/recentsInPlace');
  setRecentsInPlace(true);
  mockPhone.ours = false;
  await open();
  await s.tap('Use this app');
  await settle();
  expect(mockPhone.lists).toBe(0);
  expect(mockPhone.recents).toEqual([true, false, true]);
  setRecentsInPlace(false);
});

test('it is the message app already, and only the old way of asking says no: the chats are there at once', async () => {
  Object.assign(mockPhone, { ours: false, asks: false });
  mockGiven = true;
  await open();
  expect(sees('DEMOBK')).toBe(true);
  expect(mockPhone.lists).toBe(0);
});

test('chosen in the list, but not let in: it asks, and the chats come', async () => {
  const states = away();
  Object.assign(mockPhone, { ours: false, asks: false });
  await open();
  await s.tap('Use this app');
  await settle();
  jest.spyOn(PermissionsAndroid, 'requestMultiple').mockImplementation(async () => { mockGiven = true; return { 'android.permission.READ_SMS': 'granted' } as never; });
  await s.tap('Allow messages');
  await settle();
  jest.spyOn(Date, 'now').mockReturnValue(mockNow + 60_000);
  await act(async () => states.forEach((l) => l('active')));
  await settle();
  expect(sees('DEMOBK')).toBe(true);
});
