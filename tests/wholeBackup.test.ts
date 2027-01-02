// Backup and Restore: the whole app in one file, brought back part by part. The phone is played by a map of settings,
// a folder of files and small stand-ins for the Phone app, Messages, the keyboard and the Control Center.
import { LauncherKit } from '../modules/launcher-kit';
import { makeBackup } from '../src/support/backup';
import { applyWholeBackup, makeWholeBackup, partsIn, readWholeBackup, type Sources } from '../src/support/wholeBackup';

jest.mock('../modules/launcher-kit', () => {
  const store = new Map<string, string>();
  return {
    LauncherKit: { store, addListener: () => ({ remove: () => {} }), getSetting: (k: string) => store.get(k) ?? null, setSetting: (k: string, v: string) => void store.set(k, v) },
  };
});
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));

const store = (LauncherKit as unknown as { store: Map<string, string> }).store;
const FOLDER = 'file:///data/user/0/app/files/';

function phone() {
  const files = new Map<string, string>();
  const cc = new Map<string, string>();
  const prefs: Record<string, boolean | number | string> = {};
  const blocked: string[] = [];
  const messages = new Map<string, unknown>();
  const keyboard: Record<string, boolean | string> = {};
  const s: Sources = {
    read: (k) => store.get(k) ?? '',
    write: (k, v) => void store.set(k, v),
    folder: FOLDER,
    readFile: (n) => (files.has(n) ? { base64: files.get(n)!, size: files.get(n)!.length } : null),
    writeFile: (n, b) => void files.set(n, b),
    cc: { read: (k) => cc.get(k) ?? null, write: (k, v) => void cc.set(k, v) },
    phone: {
      prefs: async () => ({ ...prefs }),
      blocked: async () => [...blocked],
      setPref: (k, v) => void (prefs[k] = v),
      block: async (n) => void blocked.push(n),
    },
    messages: { saved: (k) => messages.get(k) ?? null, save: (k, v) => void messages.set(k, v) },
    keyboard: { options: () => JSON.stringify(keyboard), setFlag: (k, on) => void (keyboard[k] = on), setWord: (k, v) => void (keyboard[k] = v) },
  };
  return { s, files, cc, prefs, blocked, messages, keyboard };
}

beforeEach(() => store.clear());

test('everything goes in, photos too, and comes back on an empty phone', async () => {
  const a = phone();
  a.files.set('kept_1.jpg', 'UEhPVE8=');
  store.set('launcherSettings', JSON.stringify({ version: 13, columns: 5, wallpaper: 'photo', photo: `${FOLDER}kept_1.jpg`, iconShape: 'round' }));
  store.set('themeMode', 'dark');
  store.set('weightLog', JSON.stringify([{ at: 1, kg: 70 }]));
  store.set('night', JSON.stringify({ from: 1320, to: 420 }));
  a.cc.set('settings', '{"order":["wifi"]}');
  a.prefs.dial_tones = false;
  a.prefs.onboarded = true; // of this install: it stays out
  a.blocked.push('5550001');
  a.messages.set('delivered', false);
  a.keyboard.sound = true;
  a.keyboard.shorts = '{"omw":"On my way"}';

  const file = await makeWholeBackup(new Date('2027-01-02T08:10:00Z'), a.s);
  const text = JSON.stringify(file);
  expect(text).not.toContain(FOLDER);
  expect(file.whole?.files).toEqual({ 'kept_1.jpg': 'UEhPVE8=' });
  expect(file.whole?.phone?.prefs).toEqual({ dial_tones: false });

  store.clear();
  const b = phone();
  const read = readWholeBackup(text)!;
  expect(read).not.toBeNull();
  const all = partsIn(read);
  expect(all).toEqual(expect.arrayContaining(['home', 'look', 'control', 'phone', 'messages', 'keyboard', 'health', 'switches']));
  const back = await applyWholeBackup(read, all, b.s);
  expect(back).toEqual(all);
  expect(b.files.get('kept_1.jpg')).toBe('UEhPVE8=');
  expect(JSON.parse(store.get('launcherSettings')!)).toMatchObject({ columns: 5, wallpaper: 'photo', photo: `${FOLDER}kept_1.jpg`, iconShape: 'round' });
  expect(store.get('themeMode')).toBe('dark');
  expect(store.get('night')).toBe(JSON.stringify({ from: 1320, to: 420 }));
  expect(b.cc.get('settings')).toBe('{"order":["wifi"]}');
  expect(b.prefs).toEqual({ dial_tones: false });
  expect(b.blocked).toEqual(['5550001']);
  expect(b.messages.get('delivered')).toBe(false);
  expect(b.keyboard).toEqual({ sound: true, shorts: '{"omw":"On my way"}' });
});

test('parts that are switched off stay as they are on the phone', async () => {
  const a = phone();
  store.set('launcherSettings', JSON.stringify({ version: 13, columns: 5, iconShape: 'round', font: 'serif' }));
  store.set('themeMode', 'dark');
  store.set('homeWidgets', JSON.stringify([{ id: 'w1', type: 'clock', page: 0 }]));
  a.messages.set('delivered', false);
  a.keyboard.sound = true;
  const text = JSON.stringify(await makeWholeBackup(new Date(), a.s));

  // The phone has changed since.
  store.set('launcherSettings', JSON.stringify({ version: 13, columns: 4, iconShape: 'square', font: 'plain' }));
  store.set('themeMode', 'light');
  store.set('homeWidgets', JSON.stringify([{ id: 'w9', type: 'music', page: 0 }]));
  a.messages.set('delivered', true);
  a.keyboard.sound = false;

  const back = await applyWholeBackup(readWholeBackup(text)!, ['look'], a.s);
  expect(back).toEqual(['look']);
  // The look came back, the rest of the home screen did not.
  expect(JSON.parse(store.get('launcherSettings')!)).toMatchObject({ columns: 4, iconShape: 'round', font: 'serif' });
  expect(store.get('themeMode')).toBe('dark');
  expect(store.get('homeWidgets')).toBe(JSON.stringify([{ id: 'w9', type: 'music', page: 0 }]));
  expect(a.messages.get('delivered')).toBe(true);
  expect(a.keyboard.sound).toBe(false);
});

test('only the home screen: its look stays', async () => {
  const a = phone();
  store.set('launcherSettings', JSON.stringify({ version: 13, columns: 5, iconShape: 'round' }));
  const text = JSON.stringify(await makeWholeBackup(new Date(), a.s));
  store.set('launcherSettings', JSON.stringify({ version: 13, columns: 4, iconShape: 'square' }));
  await applyWholeBackup(readWholeBackup(text)!, ['home'], a.s);
  expect(JSON.parse(store.get('launcherSettings')!)).toMatchObject({ columns: 5, iconShape: 'square' });
});

test('a file of "Save my things" from before can still be restored', async () => {
  store.set('themeMode', 'dark');
  store.set('weightLog', JSON.stringify([{ at: 1, kg: 70 }]));
  const old = JSON.stringify(makeBackup(new Date()));
  store.clear();
  const file = readWholeBackup(old)!;
  expect(partsIn(file)).toEqual(['look', 'health']);
  expect(await applyWholeBackup(file, ['look', 'health'], phone().s)).toEqual(['look', 'health']);
  expect(store.get('themeMode')).toBe('dark');
});

test('a damaged or strange file is refused', () => {
  expect(readWholeBackup('nonsense')).toBeNull();
  const good = JSON.parse(JSON.stringify(makeBackup(new Date())));
  expect(readWholeBackup(JSON.stringify({ ...good, whole: { parts: 'all', more: {} } }))).toBeNull();
  expect(readWholeBackup(JSON.stringify({ ...good, whole: { parts: [], more: { night: 3 } } }))).toBeNull();
});
