import { requireOptionalNativeModule } from 'expo';

import { LauncherKit } from '../modules/launcher-kit';
import { loadScreens, saveScreens } from './lockscreen/config';

type Files = {
  documentDirectory: string;
  copyAsync: (options: { from: string; to: string }) => Promise<void>;
  deleteAsync: (uri: string, options: { idempotent: boolean }) => Promise<void>;
};

type Picker = { pickFileAsync: (options: { mimeTypes: string[] }) => Promise<{ uri: string }> };

// Expo's file modules are already inside the installed app (the `expo` package brings them). Asking for them by name
// keeps package.json, and with it over-the-air updates, unchanged.
const files = () => requireOptionalNativeModule<Files>('ExponentFileSystem');
// Its own photo picker: the general "open another screen" module waits for one answer at a time, and here did not
// open the picker at all.
const picker = () => requireOptionalNativeModule<Picker>('FileSystem');

export const canUsePhoto = () => !!files() && !!(LauncherKit?.pickLockPhotoAsync || picker());

/**
 * The lock screen's picker clears away its own earlier copies (files named `lock_photo…`) each time it is used: before
 * borrowing it, the lock screen's photo is kept under another name.
 */
async function keepLockPhoto(fs: Files, folder: string) {
  const { screens, at } = loadScreens();
  const photo = screens.find((s) => s.photo.includes('/lock_photo'))?.photo;
  if (!photo) return;
  const kept = `${folder}kept_${Date.now()}.jpg`;
  await fs.copyAsync({ from: photo, to: kept });
  saveScreens(
    screens.map((s) => (s.photo === photo ? { ...s, photo: kept } : s)),
    at,
  );
}

/** The phone's picture chooser; null when it was closed without a choice. */
async function choose(fs: Files, folder: string): Promise<string | null> {
  // The one the lock screen uses, which is known to work; the other only for an app from before it.
  if (LauncherKit?.pickLockPhotoAsync) {
    await keepLockPhoto(fs, folder);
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
  const folder = fs.documentDirectory.replace(/\/?$/, '/');
  const picked = await choose(fs, folder);
  if (!picked) return null;
  // A new name each time, so the old picture is not shown from memory.
  const to = `${folder}wallpaper-${Date.now()}`;
  await fs.copyAsync({ from: picked, to });
  if (old) await fs.deleteAsync(old, { idempotent: true });
  return to;
}
