// Automatic backup into Google Drive: when one is due, the file's name, and the calls to Drive (a stand-in for Google's
// server) with "Keep last".
import { LauncherKit } from '../modules/launcher-kit';
import { due, fileName, readAuto, type AutoBackup } from '../src/support/autoBackup';
import { driveBuiltIn, keepNewest, listBackups, uploadBackup } from '../src/support/drive';

jest.mock('../modules/launcher-kit', () => {
  const store = new Map<string, string>();
  return {
    LauncherKit: {
      store,
      addListener: () => ({ remove: () => {} }),
      getSetting: (k: string) => store.get(k) ?? null,
      setSetting: (k: string, v: string) => void store.set(k, v),
      driveTokenAsync: async () => 'key-1',
    },
  };
});
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));

const ON: AutoBackup = { on: true, drive: true, every: 'day', keep: 10, wifi: true };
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
  expect(due({ ...ON, drive: false }, null, now, null)).toBe(false);
});

test('its settings, also from a damaged text', () => {
  expect(readAuto('{broken')).toEqual({ on: false, drive: false, every: 'day', keep: 10, wifi: true });
  expect(readAuto(JSON.stringify({ on: true, drive: true, every: 'week', keep: 20, wifi: false }))).toEqual({ on: true, drive: true, every: 'week', keep: 20, wifi: false });
  expect(readAuto(JSON.stringify({ every: 'hourly', keep: 7 }))).toMatchObject({ every: 'day', keep: 10 });
});

test('the name sorts by time', () => {
  expect(fileName(new Date(2027, 0, 2, 16, 5))).toBe('Phone Themes backup 2027-01-02 1605.json');
});

test('Drive: a folder of its own, a new file, and only the newest kept', async () => {
  expect(driveBuiltIn()).toBe(true);
  const files: { id: string; name: string; createdTime: string; parents: string[] }[] = [];
  const deleted: string[] = [];
  let n = 0;
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer key-1');
    const ok = (o: unknown) => ({ ok: true, status: 200, json: async () => o, text: async () => JSON.stringify(o) });
    if (init?.method === 'DELETE') {
      deleted.push(url.split('/files/')[1]!);
      return ok({});
    }
    if (url.includes('/upload/')) {
      const meta = JSON.parse(String(init?.body).split('\r\n\r\n')[1]!.split('\r\n')[0]!);
      const f = { id: `f${++n}`, name: meta.name, createdTime: new Date(2027, 0, n).toISOString(), parents: meta.parents };
      files.push(f);
      return ok(f);
    }
    if (init?.method === 'POST') return ok({ id: 'folder-1' });
    const q = decodeURIComponent(url.split('q=')[1]!.split('&')[0]!);
    if (q.includes('application/vnd.google-apps.folder')) return ok({ files: [] });
    return ok({ files: [...files].reverse() });
  }) as unknown as typeof fetch;

  for (let i = 0; i < 4; i++) await uploadBackup(`Phone Themes backup ${i}.json`, '{}');
  expect(files.every((f) => f.parents[0] === 'folder-1')).toBe(true);
  expect((await listBackups()).map((f) => f.id)).toEqual(['f4', 'f3', 'f2', 'f1']);
  expect(await keepNewest(2)).toBe(2);
  expect(deleted).toEqual(['f2', 'f1']);
  expect((LauncherKit as unknown as { store: Map<string, string> }).store.size).toBe(0);
});
