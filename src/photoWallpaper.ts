import { requireOptionalNativeModule } from 'expo';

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

export const canUsePhoto = () => !!files() && !!picker();

/**
 * Lets the person pick a photo and keeps a copy of it for the home screen. Resolves with the copy's address, or null
 * when nothing was picked. `old` (the copy used until now) is removed.
 */
export async function pickWallpaper(old: string): Promise<string | null> {
  const fs = files();
  const photos = picker();
  if (!fs || !photos) return null;
  let picked: string;
  try {
    picked = (await photos.pickFileAsync({ mimeTypes: ['image/*'] })).uri;
  } catch (e) {
    // Closed without choosing.
    if (/cancel/i.test(String((e as Error)?.message))) return null;
    throw e;
  }
  // A new name each time, so the old picture is not shown from memory.
  const to = `${fs.documentDirectory.replace(/\/?$/, '/')}wallpaper-${Date.now()}`;
  await fs.copyAsync({ from: picked, to });
  if (old) await fs.deleteAsync(old, { idempotent: true });
  return to;
}
