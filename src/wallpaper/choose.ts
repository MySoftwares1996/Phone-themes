import { ToastAndroid, Platform } from 'react-native';

import { loadLock, saveLock, shareCutout, sharePhoto } from '../lockscreen/config';
import { rereadLock } from '../lockscreen/useLock';
import { cutOutLockPhoto, pickPhoto, type Where } from '../photoWallpaper';
import { noted } from '../support/errorLog';

type Update = (patch: { wallpaper?: string; photo?: string }) => void;

/** Puts a wallpaper on the home screen, on the lock screen in use, or on both. */
export function hang(choice: string, where: Where, update: Update) {
  if (where !== 'lock') update({ wallpaper: choice });
  if (where !== 'home') {
    saveLock({ ...loadLock(), wallpaper: choice });
    rereadLock();
  }
}

/**
 * Finds the person or thing in the lock screen's photo, on the phone itself, so that it can stand before the clock.
 * What came of it: 'done', 'none' (nothing in it can, without hiding the time) or 'later' (the phone is not ready).
 */
export async function findDepth(): Promise<'done' | 'none' | 'later'> {
  const { photo } = loadLock();
  const cutout = await cutOutLockPhoto(photo);
  if (cutout == null) return 'later';
  if (cutout === '') return 'none';
  // Another photo was chosen meanwhile: this one's cut-out is of no use.
  if (loadLock().photo === photo) {
    shareCutout(cutout);
    rereadLock();
  }
  return 'done';
}

/** Lets the person pick a photo, puts it up, and then looks for its depth. `old` is the home screen's photo until now. */
export async function hangPhoto(where: Where, old: string, update: Update): Promise<boolean> {
  try {
    const got = await pickPhoto(where, old);
    if (got?.home) update({ wallpaper: 'photo', photo: got.home });
    if (got?.lock) {
      sharePhoto(got.lock);
      saveLock({ ...loadLock(), wallpaper: 'photo', photo: got.lock, cutout: '' });
      findDepth().catch(noted('photo wallpaper'));
    }
    // Closed without a choice too: the photo in use may have got another name meanwhile.
    rereadLock();
    return !!got;
  } catch (e) {
    noted('photo wallpaper')(e);
    if (Platform.OS === 'android') ToastAndroid.show('Could not use that photo', ToastAndroid.SHORT);
    return false;
  }
}
