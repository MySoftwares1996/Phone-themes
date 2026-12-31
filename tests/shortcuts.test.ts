// The four icons at the foot of the home screen, on a phone that has no app for one of them.
import { Linking, Platform, ToastAndroid } from 'react-native';

import { dockShortcuts, openShortcut } from '../src/apps';

const messages = dockShortcuts.find((s) => s.key === 'messages')!;

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(ToastAndroid, 'show').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

test('the messages app opens, and nothing is said', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue();
  await openShortcut(messages);
  expect(open).toHaveBeenCalledWith('sms:');
  expect(ToastAndroid.show).not.toHaveBeenCalled();
});

test('no app for it: the tap says so instead of doing nothing', async () => {
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No Activity found'));
  await openShortcut(messages);
  expect(ToastAndroid.show).toHaveBeenCalledWith('This phone has no app for Messages', ToastAndroid.SHORT);
});
