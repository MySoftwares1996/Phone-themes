import { AppState, ToastAndroid, Platform } from 'react-native';

import { loadLock, saveLock, shareCutout, sharePhoto } from '../lockscreen/config';
import { rereadLock } from '../lockscreen/useLock';
import { clearWidgetPhotos, copyPhoto, copyTurnPhoto, cutOutLockPhoto, pickPhoto, pickTurnPhotos, pickWidgetPhotos, type Where } from '../photoWallpaper';
import { noted } from '../support/errorLog';
import { askCut } from './MoveAndZoom';
import { askPhotoApp } from './photoApps';
import type { Turns } from './turns';

type Update = (patch: { wallpaper?: string; photo?: string; several?: Turns }) => void;

/** Puts a wallpaper on the home screen, on the lock screen in use, or on both. */
export const hang = (choice: string, where: Where, update: Update) => put({ wallpaper: choice }, where, update);

/** The same for several that take turns. */
export const hangSeveral = (several: Turns, where: Where, update: Update) => put({ wallpaper: 'several', several }, where, update);

/** Lock and home screen out of the same turns: showing the same picture, or (`apart`) never the same one. */
export function hangApart(apart: boolean) {
  saveLock({ ...loadLock(), wallpaper: 'same', apart });
  rereadLock();
}

function put(patch: { wallpaper: string; several?: Turns }, where: Where, update: Update) {
  if (where !== 'lock') update(patch);
  if (where !== 'home') {
    saveLock({ ...loadLock(), ...patch });
    rereadLock();
  }
}

/** A photo that is up in its turn stays up, by itself now. */
export async function hangAlone(photo: string, where: Where, old: string, update: Update) {
  try {
    putUp(await copyPhoto(photo, where, old), update);
  } catch (e) {
    failed(e);
  }
}

/** The photo that is up joins those that take turns: its address there, or null. */
export async function joinPhoto(from: string): Promise<string | null> {
  try {
    return await copyTurnPhoto(from);
  } catch (e) {
    failed(e);
    return null;
  }
}

/** More photos for those that take turns, out of a gallery: their addresses, none when nothing was chosen. */
export const addPhotos = () => morePhotos((app) => soon('Adding your photos…', pickTurnPhotos(app, askCut)));
/** The same for a widget. */
export const addWidgetPhotos = (id: string) => morePhotos((app) => pickWidgetPhotos(id, app));
/** What the widget `id` does not show any more goes from the phone's memory (the gallery keeps its own). */
export const tidyWidgetPhotos = (id: string, inUse?: string[]) => void clearWidgetPhotos(id, inUse).catch(noted('widget photos'));

async function morePhotos(pick: (app: string) => Promise<string[]>): Promise<string[]> {
  try {
    const app = await askPhotoApp(true);
    return app == null ? [] : await pick(app);
  } catch (e) {
    failed(e);
    return [];
  } finally {
    // The lock screen's photo may have got another name meanwhile.
    rereadLock();
  }
}

/** Back from the gallery for this long (ms), with nothing to see yet. */
const SOON_MS = 350;

/**
 * Says that the photos are on their way: large ones take a moment, and the page stood there meanwhile as if nothing had been
 * chosen. Closed without a choice, `work` is done at once and nothing is said.
 */
function soon<T>(words: string, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const back = AppState.addEventListener('change', (now) => {
    clearTimeout(timer);
    if (now === 'active') timer = setTimeout(() => say(words), SOON_MS);
  });
  return work.finally(() => {
    clearTimeout(timer);
    back?.remove();
  });
}

const say = (words: string) => void (Platform.OS === 'android' && ToastAndroid.show(words, ToastAndroid.SHORT));
export const keepOne = () => say('Keep at least one');
function failed(e: unknown) {
  noted('photo wallpaper')(e);
  say('Could not use that photo');
}

function putUp(got: { home?: string; lock?: string } | null, update: Update) {
  if (got?.home) update({ wallpaper: 'photo', photo: got.home });
  if (got?.lock) {
    sharePhoto(got.lock);
    saveLock({ ...loadLock(), wallpaper: 'photo', photo: got.lock, cutout: '' });
    findDepth().catch(noted('photo wallpaper'));
  }
  // Closed without a choice too: the photo in use may have got another name meanwhile.
  rereadLock();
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
    const app = await askPhotoApp(false);
    if (app == null) return false;
    const blur = where === 'both' ? 'Blur on home screen' : where === 'home' ? 'Blur' : undefined;
    const got = await soon('Getting your photo ready…', pickPhoto(where, old, app, (photo) => askCut(photo, blur)));
    putUp(got, update);
    return !!got;
  } catch (e) {
    failed(e);
    return false;
  }
}
