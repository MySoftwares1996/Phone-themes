import { Image } from 'react-native';

/**
 * The launcher's own 3D pictures for the everyday apps (renders, in assets/icons), each with its own tile and
 * shadow. An app is matched by its package, or, for the phone maker's and Google's own apps, by its name.
 * Every other app keeps its own picture, which IconImage puts on a glass tile.
 */
const PICTURES = {
  browser: require('../../assets/icons/browser.png'),
  calculator: require('../../assets/icons/calculator.png'),
  calendar: require('../../assets/icons/calendar.png'),
  camera: require('../../assets/icons/camera.png'),
  clock: require('../../assets/icons/clock.png'),
  contacts: require('../../assets/icons/contacts.png'),
  files: require('../../assets/icons/files.png'),
  mail: require('../../assets/icons/mail.png'),
  maps: require('../../assets/icons/maps.png'),
  messages: require('../../assets/icons/messages.png'),
  music: require('../../assets/icons/music.png'),
  notes: require('../../assets/icons/notes.png'),
  phone: require('../../assets/icons/phone.png'),
  photos: require('../../assets/icons/photos.png'),
  recorder: require('../../assets/icons/recorder.png'),
  settings: require('../../assets/icons/settings.png'),
  store: require('../../assets/icons/store.png'),
  video: require('../../assets/icons/video.png'),
  wallet: require('../../assets/icons/wallet.png'),
  weather: require('../../assets/icons/weather.png'),
};
export type GlassKind = keyof typeof PICTURES;

const PACKAGES: Record<GlassKind, string[]> = {
  browser: ['com.android.chrome', 'com.android.browser', 'com.heytap.browser', 'com.coloros.browser'],
  calculator: ['com.google.android.calculator', 'com.coloros.calculator', 'com.oneplus.calculator', 'com.android.calculator2'],
  calendar: ['com.google.android.calendar', 'com.coloros.calendar', 'com.android.calendar', 'com.oneplus.calendar'],
  camera: ['com.oplus.camera', 'com.oppo.camera', 'com.android.camera', 'com.android.camera2', 'com.google.android.GoogleCamera', 'com.oneplus.camera'],
  clock: ['com.google.android.deskclock', 'com.coloros.alarmclock', 'com.android.deskclock', 'com.oneplus.deskclock'],
  contacts: ['com.google.android.contacts', 'com.android.contacts'],
  files: ['com.google.android.apps.nbu.files', 'com.coloros.filemanager', 'com.google.android.documentsui', 'com.android.documentsui', 'com.oneplus.filemanager'],
  mail: ['com.google.android.gm', 'com.android.email'],
  maps: ['com.google.android.apps.maps'],
  messages: ['com.google.android.apps.messaging', 'com.android.mms', 'com.android.messaging', 'com.oneplus.mms'],
  music: ['com.heytap.music', 'com.oppo.music', 'com.oneplus.music', 'com.google.android.apps.youtube.music'],
  notes: ['com.google.android.keep', 'com.coloros.note', 'com.oneplus.note'],
  phone: ['com.google.android.dialer', 'com.android.dialer'],
  photos: ['com.google.android.apps.photos', 'com.coloros.gallery3d', 'com.oppo.gallery3d', 'com.oneplus.gallery', 'com.android.gallery3d'],
  recorder: ['com.coloros.soundrecorder', 'com.android.soundrecorder', 'com.oneplus.soundrecorder', 'com.google.android.apps.recorder'],
  settings: ['com.android.settings'],
  store: ['com.android.vending', 'com.heytap.market', 'com.oppo.market'],
  video: ['com.coloros.video'],
  wallet: ['com.google.android.apps.walletnfcrel', 'com.finshell.wallet', 'com.coloros.wallet'],
  weather: ['com.coloros.weather2', 'com.oneplus.weather'],
};

/** Names used by the maker's own apps, whatever their packages are called on this phone. */
const NAMES: Record<string, GlassKind> = {
  browser: 'browser', internet: 'browser', calculator: 'calculator', calendar: 'calendar', camera: 'camera', clock: 'clock',
  contacts: 'contacts', files: 'files', 'file manager': 'files', 'my files': 'files', email: 'mail', mail: 'mail', maps: 'maps',
  messages: 'messages', music: 'music', notes: 'notes', phone: 'phone', photos: 'photos', gallery: 'photos',
  recorder: 'recorder', 'voice recorder': 'recorder', settings: 'settings', videos: 'video', video: 'video', wallet: 'wallet', weather: 'weather',
};
const MAKERS = /^(com\.(android|google\.android|coloros|oplus|heytap|oppo|oneplus)|net\.oneplus)\./;

const byPackage = new Map(Object.entries(PACKAGES).flatMap(([kind, list]) => list.map((p) => [p, kind as GlassKind] as const)));
const labels = new Map<string, string>();

/** Called with each app list read from the phone, before it is shown. */
export function rememberLabels(apps: { packageName: string; label: string }[]) {
  for (const a of apps) labels.set(a.packageName, a.label);
}

export function glassKind(packageName: string): GlassKind | null {
  // A cloned or work app is "<package>@<profile>".
  const name = packageName.split('@')[0];
  const known = byPackage.get(name);
  if (known) return known;
  return MAKERS.test(name) ? (NAMES[labels.get(packageName)?.trim().toLowerCase() ?? ''] ?? null) : null;
}

export const glassPicture = (kind: GlassKind): string => Image.resolveAssetSource(PICTURES[kind])?.uri ?? '';

/** Whether this is one of the launcher's own pictures, which needs no tile under it. */
export const isOwnPicture = (uri: string) => (Object.keys(PICTURES) as GlassKind[]).some((k) => glassPicture(k) === uri);

/** The picture for an app that has one of the launcher's own, or ''. */
export function glassIconFor(packageName: string): string {
  const kind = glassKind(packageName);
  return kind ? glassPicture(kind) : '';
}
