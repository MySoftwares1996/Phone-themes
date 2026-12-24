import { requireOptionalNativeModule } from 'expo';
import * as IntentLauncher from 'expo-intent-launcher';

type Files = {
  documentDirectory: string;
  copyAsync: (options: { from: string; to: string }) => Promise<void>;
  deleteAsync: (uri: string, options: { idempotent: boolean }) => Promise<void>;
};

// Expo's file module is already inside the installed app (the `expo` package brings it). Asking for it by name keeps
// package.json, and with it over-the-air updates, unchanged.
const files = () => requireOptionalNativeModule<Files>('ExponentFileSystem');

export const canUsePhoto = () => !!files();

/**
 * Lets the person pick a photo and keeps a copy of it for the home screen. Resolves with the copy's address, or null
 * when nothing was picked. `old` (the copy used until now) is removed.
 */
export async function pickWallpaper(old: string): Promise<string | null> {
  const fs = files();
  if (!fs) return null;
  const result = await IntentLauncher.startActivityAsync('android.intent.action.OPEN_DOCUMENT', {
    type: 'image/*',
    category: 'android.intent.category.OPENABLE',
  });
  if (result.resultCode !== -1 || !result.data) return null;
  // A new name each time, so the old picture is not shown from memory.
  const to = `${fs.documentDirectory.replace(/\/?$/, '/')}wallpaper-${Date.now()}`;
  await fs.copyAsync({ from: result.data, to });
  if (old) await fs.deleteAsync(old, { idempotent: true });
  return to;
}
