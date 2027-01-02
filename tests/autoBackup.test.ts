// Automatic backup into a folder of the person's: when one is due, the file's name, and "Keep last" in the folder (a
// stand-in for Android's folder).
import { due, fileName, readAuto, type AutoBackup } from '../src/support/autoBackup';
import { keepNewest, listBackups, writeBackup } from '../src/support/backupFolder';

jest.mock('../modules/launcher-kit', () => {
  const store = new Map<string, string>();
  return {
    LauncherKit: {
      addListener: () => ({ remove: () => {} }),
      getSetting: (k: string) => store.get(k) ?? null,
      setSetting: (k: string, v: string) => void store.set(k, v),
    },
  };
});
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));

// A folder as Android gives it: files by address, made and deleted.
const mockDisk = new Map<string, { name: string; text: string }>();
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(u: string) {
      this.uri = u;
    }
    get name() {
      return mockDisk.get(this.uri)!.name;
    }
    get size() {
      return mockDisk.get(this.uri)!.text.length;
    }
    modificationTime = 0;
    write(text: string) {
      mockDisk.get(this.uri)!.text = text;
    }
    async text() {
      return mockDisk.get(this.uri)!.text;
    }
    delete() {
      mockDisk.delete(this.uri);
    }
  }
  class Directory {
    uri: string;
    constructor(u: string) {
      this.uri = u;
    }
    list() {
      return [...mockDisk.keys()].filter((u) => u.startsWith(this.uri + '/')).map((u) => new File(u));
    }
    createFile(name: string) {
      const uri = `${this.uri}/${name}`;
      mockDisk.set(uri, { name, text: '' });
      return new File(uri);
    }
  }
  return { File, Directory, Paths: {} };
});

const ON: AutoBackup = { on: true, every: 'day', keep: 10, folder: 'content://tree/Documents', place: 'Documents' };
const H = 60 * 60 * 1000;
const at = (ms: number) => ({ at: new Date(ms).toISOString(), name: 'x', size: 1 });

test('when a backup is due', () => {
  const now = Date.parse('2027-01-02T10:00:00Z');
  expect(due(ON, null, now, null)).toBe(true);
  expect(due(ON, at(now - 2 * H), now, null)).toBe(false);
  expect(due(ON, at(now - 24 * H), now, null)).toBe(true);
  expect(due({ ...ON, every: 'week' }, at(now - 3 * 24 * H), now, null)).toBe(false);
  expect(due({ ...ON, every: 'week' }, at(now - 7 * 24 * H), now, null)).toBe(true);
  // After every change: a minute after the last change, not before, and not without one.
  expect(due({ ...ON, every: 'change' }, at(now - H), now, null)).toBe(false);
  expect(due({ ...ON, every: 'change' }, at(now - H), now, now - 20_000)).toBe(false);
  expect(due({ ...ON, every: 'change' }, at(now - H), now, now - 61_000)).toBe(true);
  expect(due({ ...ON, every: 'hand' }, null, now, now - H)).toBe(false);
  expect(due({ ...ON, on: false }, null, now, null)).toBe(false);
  // No folder picked yet: nowhere to put it.
  expect(due({ ...ON, folder: null }, null, now, null)).toBe(false);
});

test('its settings, also from a damaged text', () => {
  expect(readAuto('{broken')).toEqual({ on: false, every: 'day', keep: 10, folder: null, place: null });
  expect(readAuto(JSON.stringify(ON))).toEqual(ON);
  expect(readAuto(JSON.stringify({ every: 'hourly', keep: 7, folder: '' }))).toMatchObject({ every: 'day', keep: 10, folder: null });
});

test('the name sorts by time', () => {
  expect(fileName(new Date(2027, 0, 2, 16, 5))).toBe('Phone Themes backup 2027-01-02 1605.json');
});

test('the folder: new files, newest first, only the newest kept, other files left alone', () => {
  const folder = ON.folder!;
  mockDisk.set(`${folder}/notes.txt`, { name: 'notes.txt', text: 'mine' });
  for (let d = 1; d <= 4; d++) writeBackup(folder, fileName(new Date(2027, 0, d, 9, 30)), `{"day":${d}}`);
  expect(listBackups(folder).map((f) => f.name)).toEqual([4, 3, 2, 1].map((d) => `Phone Themes backup 2027-01-0${d} 0930.json`));
  expect(keepNewest(folder, 2)).toBe(2);
  expect(listBackups(folder).map((f) => f.name)).toEqual(['Phone Themes backup 2027-01-04 0930.json', 'Phone Themes backup 2027-01-03 0930.json']);
  expect(mockDisk.has(`${folder}/notes.txt`)).toBe(true);
});
