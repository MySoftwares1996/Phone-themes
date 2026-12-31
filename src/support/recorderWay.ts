import { tune } from './tune';

/**
 * Screen record is switched like Wi-Fi, by the phone's own switch: never by pulling out ColorOS's side bar (the owner, 31 Dec:
 * "don't use the side bar option"). For the APKs that still know that way; `PhoneRecorder.kt` reads it from here.
 * The other two belong to an opening (`startApp`), and may have been left there as the app was closed in the middle of it.
 */
export const noSideBar = () => tune({ sideBar: false, stays: undefined, cover: undefined });
