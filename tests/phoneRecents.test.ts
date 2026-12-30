import { coverPhoneRecents } from '../src/phoneRecents';

const mockKit = { openRecents: jest.fn(() => true), hasUsageAccess: () => true, getUsedApps: jest.fn(), getRecentLogAsync: jest.fn() };
jest.mock('../modules/launcher-kit', () => ({
  get LauncherKit() {
    return mockKit;
  },
}));

let now = 1_000_000;
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  mockKit.getRecentLogAsync.mockImplementation(async () => void (now += 60));
});

test('the phone’s own list that stayed in front is covered, but not before the Android side had its chance', async () => {
  const at = now + 40;
  mockKit.getUsedApps.mockImplementation(() => (now >= at ? [{ packageName: 'com.android.launcher', at }] : []));
  const asked: number[] = [];
  mockKit.openRecents.mockImplementation(() => (asked.push(now - at), true));
  await coverPhoneRecents(() => true);
  expect(asked[0]).toBeGreaterThanOrEqual(160);
  expect(asked[0]).toBeLessThan(260);
});

test('any other app is left alone, at once', async () => {
  mockKit.getUsedApps.mockReturnValue([{ packageName: 'com.whatsapp', at: now }]);
  await coverPhoneRecents(() => true);
  expect(mockKit.openRecents).not.toHaveBeenCalled();
  expect(mockKit.getUsedApps).toHaveBeenCalledTimes(1);
});

test('the phone’s list of a while ago does not count, and the home screen being back ends it', async () => {
  mockKit.getUsedApps.mockReturnValue([{ packageName: 'com.android.launcher', at: now - 1700 }]);
  await coverPhoneRecents(() => true);
  expect(mockKit.openRecents).not.toHaveBeenCalled();
  mockKit.getUsedApps.mockReturnValue([{ packageName: 'com.android.launcher', at: now }]);
  let looks = 0;
  await coverPhoneRecents(() => looks++ < 1);
  expect(mockKit.openRecents).not.toHaveBeenCalled();
});
