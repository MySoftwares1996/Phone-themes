export type InstalledApp = {
  /** The package, or "<package>@<profile serial>" for a cloned or work app. */
  packageName: string;
  label: string;
};

export type DefaultApps = {
  phone: string | null;
  messages: string | null;
  browser: string | null;
  camera: string | null;
};

/** What the launcher reads from the phone itself. */
export type PhoneStatus = {
  batteryLevel: number | null;
  charging: boolean;
  /** Battery saver is on. */
  powerSave: boolean;
  /** How hot the phone runs: 0 none, 1 light, 2 moderate, 3 severe and up. */
  thermal: number;
  darkTheme: boolean;
};

/** A notification of any app, for the App widget. */
export type AppNotification = {
  key: string;
  packageName: string;
  title: string;
  text: string;
  /** ms since epoch */
  postTime: number;
  /** The app asked for it never to show on a lock screen. Older APKs do not send it. */
  secret?: boolean;
  /** False for one Android will not let be swiped away, such as a music player's. Older APKs do not send it. */
  clearable?: boolean;
  /** The sending app's own buttons; missing in an older installed app. */
  actions?: { index: number; title: string; reply: boolean }[];
  /** The app's name as Android has it, for apps with no home screen icon. Older APKs do not send it. */
  appName?: string | null;
  /** data: URI of its symbol, for apps with no home screen icon. Older APKs do not send it. */
  icon?: string | null;
  /** An alarm that rings at this moment. Older APKs do not send it. */
  rings?: boolean;
};

export type NowPlaying = {
  packageName: string;
  title: string;
  artist: string;
  playing: boolean;
  /** data: URI of the cover art, if any */
  art: string | null;
};

export type MediaAction = 'play' | 'pause' | 'next' | 'previous';

export type CalendarEvent = {
  title: string;
  /** ms since epoch */
  begin: number;
  end: number;
  allDay: boolean;
};

export type RoughLocation = {
  latitude: number;
  longitude: number;
  /** Town name, when the phone can look it up. */
  place: string | null;
};

/** A widget an installed app offers (Android home screen widgets). Sizes in dp. */
export type WidgetProvider = {
  /** Identifies the widget ("package/class"). */
  provider: string;
  packageName: string;
  appLabel: string;
  label: string;
  minWidth: number;
  minHeight: number;
  /** The app shows its own settings screen for the widget when it is added. */
  configurable: boolean;
};

export type RecentCall = {
  id: string;
  number: string;
  name: string | null;
  type: 'incoming' | 'outgoing' | 'missed' | 'declined';
  /** ms since epoch */
  date: number;
};

export type Contact = {
  id: string;
  name: string;
  starred: boolean;
  /** The contact's first number. */
  number: string;
};
