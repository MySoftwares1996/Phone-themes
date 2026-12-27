import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

/**
 * The app and its Android code are built apart: a function one side expects and the other does not have only shows up
 * on the phone. So their lists are compared here.
 */
const root = join(__dirname, '..');
const android = join(root, 'modules/launcher-kit/android/src/main');
const kotlinDir = join(android, 'java/expo/modules/launcherkit');
const files = readdirSync(kotlinDir);
const source = (names: string[]) => names.map((f) => readFileSync(join(kotlinDir, f), 'utf8')).join('\n');
const kotlin = source(files);
// Two modules in one library, each with its own list on the JavaScript side.
const controlKotlin = source(['ControlCenterModule.kt']);
const launcherKotlin = source(files.filter((f) => f !== 'ControlCenterModule.kt'));
const controlDeclared = readFileSync(join(root, 'src/controlcenter/native.ts'), 'utf8').split('type ControlCenterModule = {')[1].split('\n};')[0];
const manifest = readFileSync(join(android, 'AndroidManifest.xml'), 'utf8');
const declared = readFileSync(join(root, 'modules/launcher-kit/src/LauncherKitModule.ts'), 'utf8');

const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1]).sort();

test('the app declares exactly the functions the Android code has', () => {
  const native = all(launcherKotlin, /\b(?:Async)?Function\("(\w+)"\)/g);
  expect(native.length).toBeGreaterThan(20);
  expect(all(declared, /^ {2}(\w+)\??\(/gm).filter((n) => !n.startsWith('on'))).toEqual(native);
});

test('the Control Center declares exactly the functions its Android code has', () => {
  const native = all(controlKotlin, /\b(?:Async)?Function\("(\w+)"\)/g);
  expect(native.length).toBeGreaterThan(10);
  expect(all(controlDeclared, /^ {2}(\w+)\(/gm)).toEqual(native);
});

test('every screen or service in the manifest exists in the Android code', () => {
  const classes = all(manifest, /android:name="expo\.modules\.launcherkit\.(\w+)"/g);
  expect(classes).toEqual(['BankSetupReceiver', 'ControlCenterReceiver', 'LockScreenActivity', 'LockScreenService', 'NotificationCenterService', 'PanelActivity', 'RecordConsentActivity', 'ScreenRecordService']);
  for (const name of classes) expect(kotlin).toContain(`class ${name}`);
});

test('the app asks for no more than its widgets, the swipe down and the Control Center need', () => {
  expect(all(manifest, /uses-permission android:name="[\w.]+\.permission\.(\w+)"/g)).toEqual([
    'ACCESS_COARSE_LOCATION',
    // Bank mode's one-time setup, asked for when it is pressed.
    'ACCESS_LOCAL_NETWORK',
    'ACCESS_NETWORK_STATE',
    'ACCESS_NOTIFICATION_POLICY',
    'ACCESS_WIFI_STATE',
    'BLUETOOTH',
    'BLUETOOTH_CONNECT',
    'CALL_PHONE',
    'EXPAND_STATUS_BAR',
    'FOREGROUND_SERVICE',
    'FOREGROUND_SERVICE_MEDIA_PROJECTION',
    'POST_NOTIFICATIONS',
    'READ_CALENDAR',
    'READ_CALL_LOG',
    'READ_CONTACTS',
    'RECEIVE_BOOT_COMPLETED',
    'SCHEDULE_EXACT_ALARM',
    'SET_ALARM',
    'USE_EXACT_ALARM',
    // Automatic Bank mode, given only by its own one-time setup.
    'WRITE_SECURE_SETTINGS',
    'WRITE_SETTINGS',
  ]);
});
