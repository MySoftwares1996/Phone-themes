import { requireOptionalNativeModule } from 'expo';

import { LauncherKit } from '../modules/launcher-kit';
import { loadScreens, saveScreens } from './lockscreen/config';
import { noted } from './support/errorLog';

type Files = {
  documentDirectory: string;
  copyAsync: (options: { from: string; to: string }) => Promise<void>;
  deleteAsync: (uri: string, options: { idempotent: boolean }) => Promise<void>;
  readDirectoryAsync?: (uri: string) => Promise<string[]>;
};

type Picker = { pickFileAsync: (options: { mimeTypes: string[] }) => Promise<{ uri: string }> };

// Expo's file modules are already inside the installed app (the `expo` package brings them). Asking for them by name
// keeps package.json, and with it over-the-air updates, unchanged.
const files = () => requireOptionalNativeModule<Files>('ExponentFileSystem');
// Its own photo picker: the general "open another screen" module waits for one answer at a time, and here did not
// open the picker at all.
const picker = () => requireOptionalNativeModule<Picker>('FileSystem');

export const canUsePhoto = () => !!files() && !!(LauncherKit?.pickLockPhotoAsync || picker());

const folderOf = (fs: Files) => fs.documentDirectory.replace(/\/?$/, '/');

/** Files that got another name since the launcher started: the old address, and where it is now. */
const moved = new Map<string, string>();
export const whereNow = (address: string) => moved.get(address) ?? address;
/** The number in the newest kept file's name: never the same one twice, or a kept photo would be written over. */
let newest = 0;

/**
 * The lock screen's picker clears away its own earlier files (the photo and its cut-out, named `lock_photo…`) each
 * time it is used: before that, those in use are kept under another name.
 */
async function keepLockFiles(fs: Files) {
  const { screens, at } = loadScreens();
  const inUse = new Set(screens.flatMap((s) => [s.photo, s.cutout]).filter((f) => f.includes('/lock_photo')));
  if (!inUse.size) return;
  for (const file of inUse) {
    newest = Math.max(Date.now(), newest + 1);
    const kept = `${folderOf(fs)}kept_${newest}${file.slice(file.lastIndexOf('.'))}`;
    try {
      await fs.copyAsync({ from: file, to: kept });
      moved.set(file, kept);
    } catch (e) {
      // Already gone: there is nothing to keep, and a new photo can still be chosen.
      noted('photo wallpaper')(e);
    }
  }
  saveScreens(
    screens.map((s) => ({ ...s, photo: whereNow(s.photo), cutout: whereNow(s.cutout) })),
    at,
  );
}

/** A new photo for the lock screen; null when none was chosen. The one before stays, for Cancel. */
export async function pickLockPhoto(): Promise<string | null> {
  const fs = files();
  if (fs) await keepLockFiles(fs);
  return (await LauncherKit?.pickLockPhotoAsync?.()) ?? null;
}

/** Kept files no saved screen shows any more. Only while nothing can be cancelled back to them. */
export async function clearKeptFiles() {
  const fs = files();
  if (!fs?.readDirectoryAsync) return;
  const folder = folderOf(fs);
  const names = await fs.readDirectoryAsync(folder);
  const inUse = loadScreens().screens.flatMap((s) => [s.photo, s.cutout]);
  for (const name of names) {
    if (name.startsWith('kept_') && !inUse.some((f) => f.endsWith(`/${name}`))) await fs.deleteAsync(folder + name, { idempotent: true });
  }
}

/**
 * The person or thing cut out of the lock screen's photo. The Android side takes the first file named `lock_photo_….jpg`,
 * which after choosing a home screen photo is that one: the photo the lock screen shows is put there first, alone.
 */
export async function cutOutLockPhoto(photo: string): Promise<string | null> {
  const fs = files();
  if (fs?.readDirectoryAsync) {
    const folder = folderOf(fs);
    const isLockPhoto = (name: string) => /^lock_photo_\d+\.jpg$/.test(name);
    let name = photo.slice(photo.lastIndexOf('/') + 1);
    if (!isLockPhoto(name)) {
      name = `lock_photo_${Date.now()}.jpg`;
      await fs.copyAsync({ from: photo, to: folder + name });
    }
    for (const other of await fs.readDirectoryAsync(folder)) {
      if (isLockPhoto(other) && other !== name) await fs.deleteAsync(folder + other, { idempotent: true });
    }
  }
  return (await LauncherKit?.cutOutLockPhotoAsync?.()) ?? null;
}

/** The phone's picture chooser; null when it was closed without a choice. */
async function choose(fs: Files): Promise<string | null> {
  // The one the lock screen uses, which is known to work; the other only for an app from before it.
  if (LauncherKit?.pickLockPhotoAsync) {
    await keepLockFiles(fs);
    return LauncherKit.pickLockPhotoAsync();
  }
  try {
    return (await picker()!.pickFileAsync({ mimeTypes: ['image/*'] })).uri;
  } catch (e) {
    // Closed without choosing.
    if (/cancel/i.test(String((e as Error)?.message))) return null;
    throw e;
  }
}

/**
 * Lets the person pick a photo and keeps a copy of it for the home screen. Resolves with the copy's address, or null
 * when nothing was picked. `old` (the copy used until now) is removed.
 */
export async function pickWallpaper(old: string): Promise<string | null> {
  const fs = files();
  if (!fs || !canUsePhoto()) return null;
  const picked = await choose(fs);
  if (!picked) return null;
  // A new name each time, so the old picture is not shown from memory.
  const to = `${folderOf(fs)}wallpaper-${Date.now()}`;
  await fs.copyAsync({ from: picked, to });
  if (old) await fs.deleteAsync(old, { idempotent: true });
  return to;
}
