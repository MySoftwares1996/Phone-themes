import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { PermissionsAndroid, Platform } from 'react-native';

import type { Contact, RecentCall } from '../modules/launcher-kit';

const mockPhone = { contacts: [] as unknown[], calls: [] as unknown[], called: [] as string[] };
jest.mock('../modules/launcher-kit', () => {
  const { shared } = require('./helpers');
  Object.assign(shared.kit, {
    getContactsAsync: () => Promise.resolve(mockPhone.contacts),
    getRecentCallsAsync: () => Promise.resolve(mockPhone.calls),
    placeCall: (n: string) => (mockPhone.called.push(n), true),
  });
  return { LauncherKit: shared.kit };
});

import { ConfirmDialog } from '../src/components/ConfirmDialog';
import { CallsWidget, FavouritesWidget } from '../src/widgets/parts/device';
import type { PlacedWidget } from '../src/widgets/widgetLayout';

const contact = (name: string, starred = false): Contact => ({ id: name, name, starred, number: '+91 98765 43210' });
const call = (name: string, type: RecentCall['type']): RecentCall => ({ id: name, number: '12345', name, type, date: 1 });

let allowed = false;
let answer = PermissionsAndroid.RESULTS.GRANTED as string;
const asked: string[][] = [];
let tree: ReactTestRenderer;
let question: ReactTestRenderer;
const texts = () => JSON.stringify(tree.toJSON());
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(50)));
async function show(type: 'favourites' | 'calls') {
  const Widget = type === 'calls' ? CallsWidget : FavouritesWidget;
  const widget = { id: 'w', type, size: 'medium' } as PlacedWidget;
  act(() => void (tree = create(<Widget widget={widget} width={340} height={160} active apps={[]} />)));
  await settle();
}
const press = async (label: string) => {
  const node = tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0];
  act(() => node.props.onPress());
  await settle();
};

const os = Platform.OS;
beforeEach(() => {
  jest.useFakeTimers();
  (Platform as { OS: string }).OS = 'android';
  allowed = false;
  answer = PermissionsAndroid.RESULTS.GRANTED;
  asked.length = 0;
  Object.assign(mockPhone, { contacts: [], calls: [], called: [] });
  jest.spyOn(PermissionsAndroid, 'check').mockImplementation(async () => allowed);
  jest.spyOn(PermissionsAndroid, 'requestMultiple').mockImplementation(async (list) => {
    asked.push(list.map((p) => p.replace('android.permission.', '')));
    allowed = answer === PermissionsAndroid.RESULTS.GRANTED;
    return Object.fromEntries(list.map((p) => [p, answer])) as never;
  });
});
afterEach(() => {
  act(() => tree.unmount());
  (Platform as { OS: string }).OS = os;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('Favourites asks when it is tapped, never by itself, then shows the starred contacts and calls one', async () => {
  mockPhone.contacts = [contact('Asha'), contact('Maya', true)];
  await show('favourites');
  expect(asked).toEqual([]);
  expect(texts()).toContain('Show contacts');
  await press('Favourites');
  expect(asked).toEqual([['READ_CONTACTS', 'CALL_PHONE']]);
  expect(texts()).toContain('Maya');
  expect(texts()).not.toContain('Asha');
  // Asked first: a brush of the screen calls nobody.
  act(() => void (question = create(<ConfirmDialog />)));
  await press('Call Maya');
  expect(mockPhone.called).toEqual([]);
  expect(JSON.stringify(question.toJSON())).toContain('Call Maya?');
  act(() => question.root.findAll((n) => n.props?.accessibilityLabel === 'Call' && !!n.props.onPress)[0].props.onPress());
  expect(mockPhone.called).toEqual(['+919876543210']);
  act(() => question.unmount());
});

test('Recent calls does the same for the call history', async () => {
  mockPhone.calls = [call('Ravi', 'missed')];
  await show('calls');
  expect(texts()).toContain('Show calls');
  await press('Recent calls');
  expect(asked).toEqual([['READ_CALL_LOG', 'CALL_PHONE']]);
  expect(texts()).toContain('Ravi');
  expect(texts()).toContain('missed');
});

test('refused, it keeps offering; allowed with nothing to show, it says so', async () => {
  answer = PermissionsAndroid.RESULTS.DENIED;
  await show('calls');
  await press('Recent calls');
  expect(texts()).toContain('Show calls');
  answer = PermissionsAndroid.RESULTS.GRANTED;
  await press('Recent calls');
  expect(texts()).toContain('No calls yet');
  expect(texts()).not.toContain('Show calls');
});
