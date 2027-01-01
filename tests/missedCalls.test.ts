// One missed call is one notification: the phone's call service and the Phone app in here both tell of it.
import type { AppNotification } from '../modules/launcher-kit';

let mockChanged = () => {};
const mockOff = jest.fn();
jest.mock('../modules/launcher-kit', () => ({
  LauncherKit: { hasNotificationAccess: () => true, getNotifications: jest.fn(() => []), dismissNotification: jest.fn(), addListener: (_: string, fn: () => void) => ((mockChanged = fn), { remove: mockOff }) },
}));

import { keepMissedOnce, missedOnce, toldTwice } from '../src/hooks/missedCalls';

const mockKit = jest.requireMock('../modules/launcher-kit').LauncherKit as { getNotifications: jest.Mock; dismissNotification: jest.Mock };
const AT = 1_000_000_000;
const n = (key: string, packageName: string, title: string, text: string, more: Partial<AppNotification> = {}): AppNotification => ({ key, packageName, appName: 'x', icon: 'sign', title, text, postTime: AT, clearable: true, ...more });
const ours = n('ours', 'com.phonethemes.launcher', 'Missed call', '+91 40 0000 0000');
const phones = n('phones', 'com.android.server.telecom', 'Missed call', '+91 4000000000', { postTime: AT + 900 });
const keys = (list: AppNotification[]) => list.map((one) => one.key);

beforeEach(() => jest.clearAllMocks());

test('the one from here stays, with the name and the sign of the Phone app', () => {
  const list = missedOnce([phones, ours, n('chat', 'app.chat', 'Ravi', 'Hello')]);
  expect(keys(list)).toEqual(['ours', 'chat']);
  expect(list[0]).toMatchObject({ packageName: 'launcherkit.dialer', appName: 'Phone', icon: null, text: ours.text });
});

test('the phone counts them after several calls, or says it in another language', () => {
  for (const one of [n('phones', 'com.android.server.telecom', '2 missed calls', 'Ravi, Amma'), n('phones', 'com.coloros.incallui', 'मिस्ड कॉल', '+91-40-0000-0000'), n('phones', 'com.android.phone', 'Verpasster Anruf', '040 0000 0000')]) {
    expect(keys(missedOnce([one, ours]))).toEqual(['ours']);
  }
});

test('nothing else goes', () => {
  const others = [
    // With none from here (its notifications are off, or the call never came to it) the phone's stays.
    [phones],
    // Another app's call, a call of another time, and something else of the phone's.
    [n('chat', 'com.whatsapp', 'Missed voice call', '+91 40 0000 0000'), ours],
    [{ ...phones, postTime: AT - 3_600_000 }, ours],
    [n('net', 'com.android.phone', 'Data limit reached', 'Mobile data is off'), ours],
    // The launcher's own reminder.
    [n('own', 'com.phonethemes.launcher', 'Pay the bill', 'Today'), ours],
  ];
  for (const list of others) expect(keys(missedOnce(list))).toEqual(keys(list));
  expect(missedOnce(others[0])).toBe(others[0]);
});

test('it is taken off the phone itself as it comes, never the one from here', () => {
  const stop = keepMissedOnce();
  expect(mockKit.dismissNotification).not.toHaveBeenCalled();
  mockKit.getNotifications.mockReturnValue([phones, ours]);
  mockChanged();
  expect(mockKit.dismissNotification.mock.calls).toEqual([['phones']]);
  // One that Android keeps is only left out of the lists.
  mockKit.getNotifications.mockReturnValue([{ ...phones, clearable: false }, ours]);
  mockChanged();
  expect(mockKit.dismissNotification).toHaveBeenCalledTimes(1);
  expect(toldTwice([{ ...phones, clearable: false }, ours])).toHaveLength(1);
  mockKit.getNotifications.mockImplementation(() => { throw new Error('reconnecting'); });
  expect(mockChanged).not.toThrow();
  stop();
  expect(mockOff).toHaveBeenCalled();
});

test('the morning\'s list of calls to return and the reminder of one wear the Phone app\'s sign too', () => {
  const digest = n('digest', 'com.phonethemes.launcher', '2 missed calls to return', 'Ravi, Amma');
  const one = n('one', 'com.phonethemes.launcher', '1 missed call to return', 'Ravi');
  const remind = n('remind', 'com.phonethemes.launcher', 'Call back Ravi', 'You asked to be reminded about this call.');
  const own = n('own', 'com.phonethemes.launcher', 'Pay the bill', 'Today');
  const list = missedOnce([digest, one, remind, own]);
  expect(list.map((x) => x.packageName)).toEqual(['launcherkit.dialer', 'launcherkit.dialer', 'launcherkit.dialer', 'com.phonethemes.launcher']);
  expect(list.slice(0, 3).every((x) => x.appName === 'Phone' && x.icon === null)).toBe(true);
});

test('a newer APK names the Phone app itself: still once, and never taken for the phone\'s own', () => {
  const named = { ...ours, packageName: 'launcherkit.dialer', appName: 'Phone' };
  expect(toldTwice([named, phones]).map((x) => x.key)).toEqual(['phones']);
  expect(keys(missedOnce([phones, named]))).toEqual(['ours']);
  expect(toldTwice([named, { ...named, key: 'second' }])).toHaveLength(0);
});
