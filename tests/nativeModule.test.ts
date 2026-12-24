import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

/**
 * The app and its Android code are built apart: a function one side expects and the other does not have only shows up
 * on the phone. So their lists are compared here.
 */
const root = join(__dirname, '..');
const android = join(root, 'modules/launcher-kit/android/src/main');
const kotlinDir = join(android, 'java/expo/modules/launcherkit');
const kotlin = readdirSync(kotlinDir).map((f) => readFileSync(join(kotlinDir, f), 'utf8')).join('\n');
const manifest = readFileSync(join(android, 'AndroidManifest.xml'), 'utf8');
const declared = readFileSync(join(root, 'modules/launcher-kit/src/LauncherKitModule.ts'), 'utf8');

const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1]).sort();

test('the app declares exactly the functions the Android code has', () => {
  const native = all(kotlin, /\b(?:Async)?Function\("(\w+)"\)/g);
  expect(native.length).toBeGreaterThan(20);
  expect(all(declared, /^ {2}(\w+)\??\(/gm).filter((n) => !n.startsWith('on'))).toEqual(native);
});

test('every screen or service in the manifest exists in the Android code', () => {
  const classes = all(manifest, /android:name="expo\.modules\.launcherkit\.(\w+)"/g);
  expect(classes).toEqual(['LockScreenActivity', 'LockScreenService', 'NotificationCenterService']);
  for (const name of classes) expect(kotlin).toContain(`class ${name}`);
});

test('the app asks for no more than its widgets and the swipe down need', () => {
  expect(all(manifest, /uses-permission android:name="[\w.]+\.permission\.(\w+)"/g)).toEqual([
    'ACCESS_COARSE_LOCATION',
    'BLUETOOTH',
    'BLUETOOTH_CONNECT',
    'CALL_PHONE',
    'EXPAND_STATUS_BAR',
    'READ_CALENDAR',
    'READ_CALL_LOG',
    'READ_CONTACTS',
    'SET_ALARM',
  ]);
});
