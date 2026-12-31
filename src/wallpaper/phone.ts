import { Image } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { shadeOf, type Backdrop } from '../scenery';
import type { Place } from './Picture';
import { PICTURE_TALL, placeOf, wallpaperById, type Wallpaper } from './wallpapers';

/**
 * What hangs behind the home screen, as the phone's side draws it: "address|left|top|width|height" in dp for each picture, only
 * the address of a photo, which fills the screen.
 */
export function layersOf({ picture, photo }: Backdrop, width: number, height: number): string[] {
  return photo ? [photo] : layersAt(picture, placeOf(picture, width, height));
}

/** The two pictures of a wallpaper that hangs there. */
function layersAt(picture: Wallpaper, at: Pick<Place, 'left' | 'top' | 'width'>): string[] {
  const layer = (source: number, from: number) =>
    [Image.resolveAssetSource(source)?.uri ?? '', at.left, at.top + from * at.width, at.width, (PICTURE_TALL - from) * at.width].join('|');
  return [layer(picture.back, 0), layer(picture.front, picture.cut)];
}

/**
 * How the lock screen's wallpaper hangs just now, `dark` as it is there. Woken before the lock screen is ready, the phone shows its
 * own one: this picture lies over that until then.
 */
export function tellLockPicture({ picture, photo }: { picture: Wallpaper | null; photo: string }, place: Place | null, dark: number) {
  const layers = photo ? [photo] : picture && place ? layersAt(picture, place) : [];
  if (layers.length) LauncherKit?.setLockPicture?.(layers, dark);
}

/** Behind wallpapers that take turns often: dark and quiet, so that it goes with each of them. */
const QUIET = { picture: wallpaperById('glass-black')!, photo: '' };
const QUIET_SHADE = 0.55;

/**
 * The home screen's picture is to be the phone's own wallpaper too, just as it hangs here: on the way home that one is seen until
 * the home screen is drawn. `null` leaves the phone's as it is. `often`: it is another one before long. The phone's own can only
 * be changed with the screen off, so a turn that was over would be seen there, in other colours, before each way home; a dark one
 * that stays is hung instead, and no app has its page started anew for other colours.
 */
export function tellPhoneWallpaper(ground: Backdrop | null, { width, height }: { width: number; height: number }, often = false) {
  if (!LauncherKit?.setPhoneWallpaper) return;
  if (!ground) return LauncherKit.setPhoneWallpaper('', [], 0);
  // Held sideways: the screen is turned back before the phone is put away.
  const [across, tall] = width < height ? [width, height] : [height, width];
  const hangs = often ? QUIET : ground;
  const key = [often ? 'quiet' : hangs.photo || hangs.picture.id, Math.round(across), Math.round(tall)].join('|');
  LauncherKit.setPhoneWallpaper(key, layersOf(hangs, across, tall), often ? QUIET_SHADE : shadeOf(hangs));
}
