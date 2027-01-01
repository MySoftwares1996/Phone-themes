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
const functions = (code: string) => all(code, /\b(?:Async)?Function\("(\w+)"\)/g);
const native = functions(launcherKotlin);
// Native code that waits in pending/ for the next APK. The app knows its functions already.
const parked = readdirSync(join(root, 'pending')).filter((f) => f.endsWith('.patch')).map((f) => readFileSync(join(root, 'pending', f), 'utf8')).join('\n');
const parkedFor = (part: string) => parked.split(/^diff --git /m).filter((d) => d.split('\n')[0].includes(part)).join('\n').replace(/^[^+].*$/gm, '');
const waitingControl = functions(parkedFor('ControlCenterModule.kt')).filter((name) => !functions(controlKotlin).includes(name));
const waiting = functions(parkedFor('modules/launcher-kit/')).filter((name) => !functions(kotlin).includes(name) && !waitingControl.includes(name));

test('the app declares exactly the functions the Android code has', () => {
  expect(native.length).toBeGreaterThan(20);
  expect(all(declared, /^ {2}(\w+)\??\(/gm).filter((n) => !n.startsWith('on') && !waiting.includes(n))).toEqual(native);
});

const own = (dir: string): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? own(`${dir}/${f.name}`) : /\.tsx?$/.test(f.name) ? [`${dir}/${f.name}`] : []));

test('the phone’s log is read for the problem report and for nothing else', () => {
  // All orders to the phone wait in one line, Answer and End too, and reading the log holds it up. Until 1 January 2027 that was
  // done up to twelve times on each way out of the home screen: a call was answered long after the slide.
  const readers = ['App.tsx', ...own('src')].filter((f) => readFileSync(join(root, f), 'utf8').includes('getRecentLogAsync'));
  expect(readers).toEqual(['src/support/report.ts']);
});

test('what waits for the next APK is declared as something that can be missing', () => {
  const maybe = (list: string) => all(list, /^ {2}(\w+)\?\(/gm);
  expect(waiting.filter((name) => !maybe(declared).includes(name))).toEqual([]);
  expect(waitingControl.filter((name) => !maybe(controlDeclared).includes(name))).toEqual([]);
});

test('so is what waits for the keyboard', () => {
  const keys = readFileSync(join(root, 'modules/keyboard/android/src/main/java/com/phonethemes/keys/KeyboardModule.kt'), 'utf8');
  const maybe = all(readFileSync(join(root, 'src/keyboard.ts'), 'utf8'), /\b(\w+)\?\(/g);
  expect(functions(parkedFor('modules/keyboard/')).filter((name) => !functions(keys).includes(name) && !maybe.includes(name))).toEqual([]);
});

test('the Control Center declares exactly the functions its Android code has', () => {
  const native = functions(controlKotlin);
  expect(native.length).toBeGreaterThan(10);
  expect(all(controlDeclared, /^ {2}(\w+)\??\(/gm).filter((name) => !waitingControl.includes(name))).toEqual(native);
});

test('every screen or service in the manifest exists in the Android code', () => {
  const classes = all(manifest, /android:name="expo\.modules\.launcherkit\.(\w+)"/g);
  expect(classes).toEqual(['ControlCenterReceiver', 'LockScreenActivity', 'LockScreenService', 'NotificationCenterService', 'PanelActivity', 'RecordConsentActivity', 'ScreenRecordService']);
  for (const name of classes) expect(kotlin).toContain(`class ${name}`);
});

test('the app asks for no more than its widgets, the swipe down and the Control Center need', () => {
  expect(all(manifest, /uses-permission android:name="[\w.]+\.permission\.(\w+)"/g)).toEqual([
    'ACCESS_COARSE_LOCATION',
    // The name of the Wi-Fi network in the Control Center (the owner agreed, 30 Dec).
    'ACCESS_FINE_LOCATION',
    'ACCESS_NETWORK_STATE',
    'ACCESS_NOTIFICATION_POLICY',
    'ACCESS_WIFI_STATE',
    'BLUETOOTH',
    'BLUETOOTH_CONNECT',
    'CALL_PHONE',
    'EXPAND_STATUS_BAR',
    'FOREGROUND_SERVICE',
    'FOREGROUND_SERVICE_MEDIA_PROJECTION',
    'PACKAGE_USAGE_STATS',
    'POST_NOTIFICATIONS',
    // Names and symbols of apps without a Home screen icon, whose notifications showed an empty tile. Granted on installing.
    'QUERY_ALL_PACKAGES',
    'READ_CALENDAR',
    'READ_CALL_LOG',
    'READ_CONTACTS',
    'RECEIVE_BOOT_COMPLETED',
    'SCHEDULE_EXACT_ALARM',
    'SET_ALARM',
    // The home picture as the phone's wallpaper (the owner agreed, 30 Dec). Both are granted on installing.
    'SET_WALLPAPER',
    'USE_EXACT_ALARM',
    'WAKE_LOCK',
    'WRITE_SETTINGS',
  ]);
});
