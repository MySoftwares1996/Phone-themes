import { Image } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { shadeOf, type Backdrop } from '../scenery';
import type { Place } from './Picture';
import { PICTURE_TALL, placeOf, type Wallpaper } from './wallpapers';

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

const HOUR = 3_600_000;
let told = { quick: '', at: 0 };

/**
 * The home screen's picture is to be the phone's own wallpaper too, just as it hangs here: on the way home that one is seen until
 * the home screen is drawn. `null` leaves the phone's as it is. `quick`: names wallpapers that take turns faster than each hour.
 * The phone gets one of them an hour at most: with each it may start the pages of all apps anew, for its colours.
 */
export function tellPhoneWallpaper(ground: Backdrop | null, { width, height }: { width: number; height: number }, quick = '') {
  if (!LauncherKit?.setPhoneWallpaper) return;
  if (ground && quick && quick === told.quick && Date.now() - told.at < HOUR) return;
  told = { quick: ground ? quick : '', at: Date.now() };
  // Held sideways: the screen is turned back before the phone is put away.
  const [across, tall] = width < height ? [width, height] : [height, width];
  if (!ground) return LauncherKit.setPhoneWallpaper('', [], 0);
  const key = [ground.photo || ground.picture.id, Math.round(across), Math.round(tall)].join('|');
  LauncherKit.setPhoneWallpaper(key, layersOf(ground, across, tall), shadeOf(ground));
}
