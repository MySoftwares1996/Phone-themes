// The lock screen's photo through choosing, Cancel, depth and Undo theme. The phone's own part is played by a folder
// of names, with the picker clearing away `lock_photo…` files as the Android code does.
import { LauncherKit } from '../modules/launcher-kit';
import { DEFAULT_LOCK, loadLock, loadScreens, saveLock, saveScreens, sharePhoto } from '../src/lockscreen/config';
import { clearKeptFiles, clearTurnPhotos, cutOutLockPhoto, pickPhoto, whereNow } from '../src/photoWallpaper';
import { applyTheme, undoTheme } from '../src/settings/themes';
import { makeBackup } from '../src/support/backup';
import { addPhotos, hangAlone, hangSeveral, joinPhoto } from '../src/wallpaper/choose';
import { NO_TURNS } from '../src/wallpaper/turns';

const mockFolder = new Map<string, string>();
const mockName = (uri: string) => uri.replace('file:///app/', '');
const mockCut = jest.fn();
jest.mock('../modules/launcher-kit', () => {
  const store = new Map<string, string>();
  return {
    LauncherKit: { store, addListener: () => ({ remove: () => {} }), getSetting: (k: string) => store.get(k) ?? null, setSetting: (k: string, v: string) => void store.set(k, v) },
  };
});
jest.mock('expo', () => ({
  requireOptionalNativeModule: () => ({
    documentDirectory: 'file:///app/',
    copyAsync: async ({ from, to }: { from: string; to: string }) => {
      if (!mockFolder.has(mockName(from))) throw new Error('no such file');
      mockFolder.set(mockName(to), mockFolder.get(mockName(from))!);
    },
    deleteAsync: async (uri: string) => void mockFolder.delete(mockName(uri)),
    readDirectoryAsync: async () => [...mockFolder.keys()],
  }),
}));

let clock = 1000;
const pick = (picture: string | null) =>
  Object.assign(LauncherKit as object, {
    pickLockPhotoAsync: async () => {
      if (!picture) return null;
      [...mockFolder.keys()].filter((n) => n.startsWith('lock_photo')).forEach((n) => mockFolder.delete(n));
      const name = `lock_photo_${clock++}.jpg`;
      mockFolder.set(name, picture);
      return `file:///app/${name}`;
    },
    // As the Android side does: the first such file there is.
    cutOutLockPhotoAsync: async () => {
      const name = [...mockFolder.keys()].find((n) => n.startsWith('lock_photo_') && n.endsWith('.jpg'));
      mockCut(name && mockFolder.get(name));
      return 'file:///app/lock_photo_front_1.png';
    },
  });
const seen = (uri: string) => mockFolder.get(mockName(uri));
const pickForLock = async () => (await pickPhoto('lock', ''))!.lock!;

beforeEach(() => {
  (LauncherKit as unknown as { store: Map<string, string> }).store.clear();
  mockFolder.clear();
  mockCut.mockClear();
  mockFolder.set('lock_photo_1.jpg', 'beach');
  mockFolder.set('lock_photo_front_1.png', 'beach person');
  saveLock({ ...DEFAULT_LOCK, wallpaper: 'photo', depth: true, photo: 'file:///app/lock_photo_1.jpg', cutout: 'file:///app/lock_photo_front_1.png' });
});

test('Cancel after choosing another photo brings the old photo and its cut-out back', async () => {
  const before = loadScreens();
  for (const picture of ['hills', 'river']) {
    pick(picture);
    const photo = await pickForLock();
    sharePhoto(photo);
    expect(seen(loadLock().photo)).toBe(picture);
  }
  saveScreens(before.screens.map((s) => ({ ...s, photo: whereNow(s.photo), cutout: whereNow(s.cutout) })), before.at);
  expect(seen(loadLock().photo)).toBe('beach');
  expect(seen(loadLock().cutout)).toBe('beach person');
  // The one never shown again goes the next time the editor opens; those in use stay.
  await clearKeptFiles();
  expect([...mockFolder.values()].sort()).toEqual(['beach', 'beach person', 'river']);
});

test('a home screen photo leaves the lock screen’s photo, cut-out and depth alone', async () => {
  pick('city');
  await pickPhoto('home', '');
  expect(seen(loadLock().photo)).toBe('beach');
  expect(seen(loadLock().cutout)).toBe('beach person');
  await cutOutLockPhoto(loadLock().photo);
  expect(mockCut).toHaveBeenCalledWith('beach');
});

test('one photo for both screens: each keeps a file of its own', async () => {
  pick('city');
  const got = (await pickPhoto('both', ''))!;
  expect(got.home).not.toBe(got.lock);
  expect(seen(got.home!)).toBe('city');
  expect(seen(got.lock!)).toBe('city');
  // The next one for the home screen takes the old file away, and leaves the lock screen's alone.
  sharePhoto(got.lock!);
  pick('river');
  const next = (await pickPhoto('home', got.home!))!;
  expect(next.lock).toBeUndefined();
  expect(seen(got.home!)).toBeUndefined();
  expect(seen(loadLock().photo)).toBe('city');
});

test('a photo whose file is gone does not stop a new one from being chosen', async () => {
  mockFolder.clear();
  pick('hills');
  expect(seen(await pickForLock())).toBe('hills');
});

test('Undo theme after a new photo shows the new photo, not a missing file', async () => {
  const update = jest.fn();
  applyTheme('midnight', { theme: 'original', iconShape: 'system' }, update);
  pick('hills');
  sharePhoto(await pickForLock());
  undoTheme(update);
  expect(loadLock().wallpaper).toBe('photo');
  expect(seen(loadLock().photo)).toBe('hills');
});

test('photos that take turns have files of their own, and go once no screen shows them', async () => {
  const chosen: string[] = [];
  for (const picture of ['hills', 'river', 'city']) {
    pick(picture);
    chosen.push((await addPhotos())[0]);
  }
  expect(chosen.map(seen)).toEqual(['hills', 'river', 'city']);
  // The lock screen's own photo went through it all.
  expect(seen(loadLock().photo)).toBe('beach');
  pick(null);
  expect(await addPhotos()).toEqual([]);
  // One that is up already joins them, and stays where it is.
  const beach = (await joinPhoto(loadLock().photo))!;
  expect([seen(beach), seen(loadLock().photo)]).toEqual(['beach', 'beach']);

  hangSeveral({ ...NO_TURNS, ids: ['glass-copper', chosen[1]] }, 'lock', () => {});
  await clearTurnPhotos([chosen[0]]);
  expect([...chosen, beach].map(seen)).toEqual(['hills', 'river', undefined, undefined]);
  expect(seen(loadLock().photo)).toBe('beach');
});

test('back to one wallpaper: the photo that is up stays, as a file that the turns do not take away', async () => {
  pick('hills');
  const turn = (await addPhotos())[0];
  const update = jest.fn();
  await hangAlone(turn, 'both', '', update);
  const home = update.mock.calls[0][0];
  expect([home.wallpaper, seen(home.photo), loadLock().wallpaper, seen(loadLock().photo)]).toEqual(['photo', 'hills', 'photo', 'hills']);
  await clearTurnPhotos([]);
  expect([seen(turn), seen(home.photo), seen(loadLock().photo)]).toEqual([undefined, 'hills', 'hills']);
});

test('a saved file holds the wallpapers that take turns, but no address of a photo', async () => {
  pick('hills');
  const turn = (await addPhotos())[0];
  const several = { ...NO_TURNS, ids: ['glass-copper', turn, 'petals-ocean'] };
  hangSeveral(several, 'lock', () => {});
  LauncherKit!.setSetting('launcherSettings', JSON.stringify({ version: 13, wallpaper: 'several', several }));
  const { data } = makeBackup(new Date());
  for (const key of ['launcherSettings', 'lockStyle']) expect(JSON.parse(data[key]).several.ids).toEqual(['glass-copper', 'petals-ocean']);
  expect(JSON.stringify(data)).not.toContain('turn-');
});
