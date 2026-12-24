// Opening another app's screen must not wait for it: a launch left waiting gets every later one refused.
const mockStart = jest.fn();
const mockWaiting = jest.fn(async () => ({ resultCode: 0 }));
let mockNative = true;

jest.mock('../modules/launcher-kit', () => ({
  get LauncherKit() {
    return mockNative ? { startScreen: (...a: unknown[]) => mockStart(...a) } : {};
  },
}));
jest.mock('expo-intent-launcher', () => ({ startActivityAsync: (...a: unknown[]) => mockWaiting(...(a as [])) }));
jest.mock('react-native', () => ({ Linking: { sendIntent: jest.fn() } }));
jest.mock('../src/components/InstalledAppIcon', () => ({ openApp: jest.fn() }));

import { launchIntent } from '../src/launch';

const INFO = 'android.settings.APPLICATION_DETAILS_SETTINGS';

beforeEach(() => jest.clearAllMocks());

test('an app\'s info page opens without waiting for a result', async () => {
  mockNative = true;
  await launchIntent(INFO, { data: 'package:a.b' });
  expect(mockStart).toHaveBeenCalledWith(INFO, 'package:a.b', null, 0x10000000);
  expect(mockWaiting).not.toHaveBeenCalled();
});

test('a build without the plain launch still opens it', async () => {
  mockNative = false;
  await launchIntent(INFO, { data: 'package:a.b' });
  expect(mockWaiting).toHaveBeenCalledWith(INFO, { data: 'package:a.b', flags: 0x10000000 });
});
