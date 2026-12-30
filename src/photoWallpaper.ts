import { requireOptionalNativeModule } from 'expo';
import { Dimensions } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { loadScreens, saveScreens } from './lockscreen/config';
import { noted } from './support/errorLog';
import { boxForFaces, WHOLE, type Box, type Cut } from './wallpaper/framing';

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

/**
 * The pictures chosen in the gallery `app`, or on the phone's file page (''); none when it was closed without a choice.
 * Only an app that can ask a gallery gives more than one.
 */
async function choose(fs: Files, app: string, many: boolean): Promise<string[]> {
  if (LauncherKit?.pickPhotosAsync) {
    // Looking for the new photo's depth clears the lock screen's files away.
    await keepLockFiles(fs);
    return LauncherKit.pickPhotosAsync(app, many);
  }
  // The one the lock screen uses, which is known to work; the other only for an app from before it.
  if (LauncherKit?.pickLockPhotoAsync) {
    await keepLockFiles(fs);
    const one = await LauncherKit.pickLockPhotoAsync();
    return one ? [one] : [];
  }
  try {
    return [(await picker()!.pickFileAsync({ mimeTypes: ['image/*'] })).uri];
  } catch (e) {
    // Closed without choosing.
    if (/cancel/i.test(String((e as Error)?.message))) return [];
    throw e;
  }
}

export type Where = 'both' | 'lock' | 'home';

/** Asks what is to be seen of a photo: null when that was closed, undefined to use the photo as it is. */
export type AskCut = (photo: string) => Promise<Cut | null | undefined>;

/** The longest side of a photo that fills the screen, and of one on a widget (pixels). */
const SCREEN = 2600;
const WIDGET_SIDE = 1600;
/** A part of a photo as a file of its own; the photo itself where the app cannot do that. */
const part = async (photo: string, box: Box, blur: boolean, most = SCREEN) => (await LauncherKit?.cutPhotoAsync?.(photo, box, blur, most)) || photo;

/**
 * Lets the person pick a photo for the home screen, the lock screen or both; null when nothing was picked. Each keeps
 * a file of its own. `old` (the home screen's until now) is removed when it gets another. `app`: the gallery to open.
 */
export async function pickPhoto(where: Where, old: string, app = '', ask?: AskCut): Promise<{ home?: string; lock?: string } | null> {
  const fs = files();
  if (!fs || !canUsePhoto()) return null;
  const [picked] = await choose(fs, app, false);
  if (!picked) return null;
  const cut = await ask?.(picked);
  if (cut === null) return null;
  if (!cut) return copied(fs, picked, picked, where, old);
  const sharp = await part(picked, cut.box, false);
  return copied(fs, cut.blur ? await part(picked, cut.box, true) : sharp, sharp, where, old);
}

/** The same for a photo that the launcher has already. */
export async function copyPhoto(from: string, where: Where, old: string) {
  const fs = files();
  return fs ? copied(fs, from, from, where, old) : null;
}

async function copied(fs: Files, home: string, lock: string, where: Where, old: string) {
  // A new name each time, so the old picture is not shown from memory.
  const copy = async (from: string, name: string) => {
    const to = folderOf(fs) + name;
    await fs.copyAsync({ from, to });
    return to;
  };
  const got: { home?: string; lock?: string } = {};
  if (where !== 'home') got.lock = lock.includes('/lock_photo') ? lock : await copy(lock, `kept_${Date.now()}.jpg`);
  if (where !== 'lock') {
    got.home = await copy(home, `wallpaper-${Date.now()}`);
    if (old) await fs.deleteAsync(old, { idempotent: true });
  }
  return got;
}

/** Photos among the wallpapers that take turns: files of their own, for the home and the lock screen alike. */
const TURN = 'turn-';
/** Those of a widget: its id follows. */
const WIDGET = 'widget-';

async function ownCopy(fs: Files, kind: string, from: string) {
  newest = Math.max(Date.now(), newest + 1);
  const to = `${folderOf(fs)}${kind}${newest}`;
  await fs.copyAsync({ from, to });
  return to;
}

/** One that is up already joins them. */
export async function copyTurnPhoto(from: string): Promise<string | null> {
  const fs = files();
  return fs ? ownCopy(fs, TURN, from) : null;
}

/** A photo is wider than the phone: cut so that the faces in it are seen, where the middle alone would miss them. */
async function facesInView(photo: string) {
  try {
    const look = await LauncherKit?.lookAtPhotoAsync?.(photo);
    const box = look && boxForFaces(look, Dimensions.get('window'));
    return box ? await part(photo, box, false) : photo;
  } catch (e) {
    noted('photo wallpaper')(e);
    return photo;
  }
}

/**
 * More photos for them, picked by the person in the gallery `app`, in that order; none when it was closed. A single one is
 * moved and zoomed by hand (`ask`).
 */
export async function pickTurnPhotos(app = '', ask?: AskCut): Promise<string[]> {
  const fs = files();
  if (!fs) return [];
  const picked = await choose(fs, app, true);
  const got: string[] = [];
  if (picked.length === 1 && ask) {
    const cut = await ask(picked[0]);
    if (cut === null) return [];
    if (cut) return [await ownCopy(fs, TURN, await part(picked[0], cut.box, false))];
  }
  for (const photo of picked) got.push(await ownCopy(fs, TURN, await facesInView(photo)));
  return got;
}

/** Photos for the widget `id`, whole, no larger than a page shows them. */
export async function pickWidgetPhotos(id: string, app = ''): Promise<string[]> {
  const fs = files();
  if (!fs) return [];
  const got: string[] = [];
  for (const photo of await choose(fs, app, true)) got.push(await ownCopy(fs, `${WIDGET}${id}-`, await part(photo, WHOLE, false, WIDGET_SIDE)));
  return got;
}

/** Those that have no turn any more, on the home screen (`home`) or on any saved lock screen. */
export const clearTurnPhotos = (home: string[]) => clear(TURN, () => [...home, ...loadScreens().screens.flatMap((s) => s.several.ids)]);

/** Those of the widget `id` that it does not show any more. */
export const clearWidgetPhotos = (id: string, inUse: string[] = []) => clear(`${WIDGET}${id}-`, () => inUse);

async function clear(kind: string, used: () => string[]) {
  const fs = files();
  if (!fs?.readDirectoryAsync) return;
  const folder = folderOf(fs);
  const names = (await fs.readDirectoryAsync(folder)) ?? [];
  const inUse = used();
  for (const name of names) {
    if (name.startsWith(kind) && !inUse.some((f) => f.endsWith(`/${name}`))) await fs.deleteAsync(folder + name, { idempotent: true });
  }
}
