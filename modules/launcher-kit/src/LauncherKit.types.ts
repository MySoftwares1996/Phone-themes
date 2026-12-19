export type InstalledApp = {
  /** The package, or "<package>@<profile serial>" for a cloned or work app. */
  packageName: string;
  label: string;
  /** A cloned ("Dual apps") or work-profile copy of an app. */
  clone?: boolean;
  /** Android's own category for the app (ApplicationInfo.category), -1 or missing when unknown. Newer builds only. */
  category?: number;
};

export type DefaultApps = {
  phone: string | null;
  messages: string | null;
  browser: string | null;
  camera: string | null;
};

export type IconStyle = 'glass' | 'glow' | 'colorful' | 'tinted' | 'original';

export type RingerMode = 'normal' | 'vibrate' | 'silent';

/** Switches Android only lets the user flip: the launcher taps the real quick-settings tile. */
export type TileKind =
  | 'wifi'
  | 'bluetooth'
  | 'airplane'
  | 'location'
  | 'powersave'
  | 'hotspot'
  | 'nfc'
  | 'darktheme'
  /** The phone's own screen recorder tile (newer builds; older ones report false). */
  | 'screenrecord'
  /** Mobile data (newer builds; older ones report false and the Internet panel opens instead). */
  | 'mobiledata';


export type SystemPanel =
  | 'wifi'
  | 'internet'
  | 'bluetooth'
  | 'location'
  | 'airplane'
  | 'display'
  | 'sound'
  | 'battery'
  | 'alarms'
  | 'settings';

/** Everything the control centre shows; values are read from the system. */
export type ControlStatus = {
  wifi: boolean;
  /** The connected Wi-Fi network's name; "" or missing when it can't be told (no location permission, not connected). */
  wifiName?: string;
  /** null when it can't be read. */
  bluetooth: boolean | null;
  torch: boolean;
  hasTorch: boolean;
  ringerMode: RingerMode;
  doNotDisturb: boolean;
  autoRotate: boolean;
  location: boolean;
  airplane: boolean;
  /** 0..1 */
  brightness: number;
  autoBrightness: boolean;
  /** 0..1 */
  mediaVolume: number;
  batteryLevel: number | null;
  charging: boolean;
  /** Battery saver is on. Only reported by newer builds of the app. */
  powerSave?: boolean;
  /** How hot the phone runs: 0 none, 1 light, 2 moderate, 3 severe and up. Only in newer builds. */
  thermal?: number;
  /** Mobile data switch is on. Only reported by newer builds of the app. */
  mobileData?: boolean;
  /** NFC is on. Only reported by newer builds of the app. */
  nfc?: boolean;
  /** Dark theme is on. Only reported by newer builds of the app. */
  darkTheme?: boolean;
  canWriteSettings: boolean;
  hasDndAccess: boolean;
};

/** A notification shown in the launcher's notification centre. */
export type AppNotification = {
  key: string;
  packageName: string;
  appLabel: string;
  title: string;
  text: string;
  /** ms since epoch */
  postTime: number;
  clearable: boolean;
  /** Low-importance or ongoing ("Silent" in Android's panel). Only reported by newer builds of the app. */
  silent?: boolean;
  /** Ongoing or a foreground service. Only reported by newer builds of the app. */
  ongoing?: boolean;
  /** The notification's category ("progress", "transport", "call", ...). */
  category?: string | null;
  /** The app asked to show it as a live update (Android 16). */
  promoted?: boolean;
  /** ms since epoch the notification is about (when it started, or when a countdown ends). */
  when?: number;
  /** The notification shows a running clock; `countDown` says it counts down to `when`. */
  chrono?: boolean;
  countDown?: boolean;
  /** The short text the app wants in a live capsule ("4 min"). */
  shortText?: string | null;
  /** The app's own buttons on the notification (Reply, Mark as read, ...). Only reported by newer builds of the app. */
  actions?: NotificationAction[];
  /** The notification's picture (a photo, a screenshot), as a data URI. Only reported by newer builds of the app. */
  picture?: string | null;
  /** The sender's photo, as a data URI. */
  avatar?: string | null;
  /** A download or sync bar. */
  progress?: { max: number; value: number; indeterminate: boolean } | null;
};

/** A shortcut an app publishes for its icon's menu ("New message", "Take a selfie"). */
export type AppShortcut = { id: string; label: string };

export type NotificationAction = {
  /** Position in the notification's button list. */
  index: number;
  title: string;
  /** The button takes typed text (an inline reply). */
  reply: boolean;
  /** The reply box's hint, e.g. "Reply to Anna". */
  hint?: string | null;
};

export type NowPlaying = {
  packageName: string;
  title: string;
  artist: string;
  playing: boolean;
  /** ms */
  position: number;
  /** ms, 0 when unknown */
  duration: number;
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
  location: string;
};

export type RoughLocation = {
  latitude: number;
  longitude: number;
  /** Town name, when the phone can look it up. */
  place: string | null;
};

/** A call this app is handling as the default phone app. */
export type CallInfo = {
  id: string;
  number: string;
  name: string | null;
  state: 'dialing' | 'ringing' | 'active' | 'holding' | 'ended' | 'selectSim';
  /** When the call connected (ms since epoch), null before. */
  connectedAt: number | null;
  canHold: boolean;
  outgoing: boolean;
  /** Two calls can be joined into one conference. Only reported by newer builds of the app. */
  canMerge?: boolean;
  /** This call is a conference (its people are the calls whose parentId is this call's id). */
  conference?: boolean;
  /** Set on a person inside a conference: the conference call's id. */
  parentId?: string | null;
  /** The other person put this call on hold (only when the carrier reports it). */
  remoteHeld?: boolean;
  /** The SIM the call is on (1 or 2). Only in newer builds. */
  sim?: number | null;
};

export type CallAudio = {
  muted: boolean;
  speaker: boolean;
  bluetooth: boolean;
  /** Where the sound goes now. Only reported by newer builds of the app. */
  route?: AudioRoute;
  /** Where it can go right now (earpiece, speaker, plus Bluetooth earbuds / a wired headset when connected). */
  routes?: AudioRoute[];
  /** The Bluetooth device's name, when the phone lets the app read it. */
  bluetoothName?: string | null;
};

export type AudioRoute = 'earpiece' | 'speaker' | 'bluetooth' | 'wired';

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

/** A place sound can play: this phone or a connected device. */
export type AudioOutput = {
  name: string;
  kind: 'phone' | 'bluetooth' | 'wired' | 'speaker';
  /** Media plays here now. */
  active: boolean;
};

export type RecentCall = {
  id: string;
  number: string;
  name: string | null;
  type: 'incoming' | 'outgoing' | 'missed' | 'declined';
  date: number;
  /** Seconds. */
  duration: number;
  /** The SIM used (1 or 2). Only in newer builds. */
  sim?: number | null;
  /** "mobile", "work"… for a saved number. Only in newer builds. */
  label?: string | null;
  /** Where an unknown number is from ("India"). Only in newer builds. */
  geo?: string | null;
};

/** A SIM that can make calls. */
export type SimCard = {
  /** 1 or 2. */
  slot: number;
  /** The carrier's name ("Jio"), or "SIM 1". */
  name: string;
};

/** The phone owner's own card. */
export type MyCard = { name: string | null; numbers: { number: string; label: string }[] };

export type Contact = {
  id: string;
  name: string;
  starred: boolean;
  numbers: { number: string; label: string }[];
};

/** One SIM that is on and has service. Only reported by newer builds of the app, and only once "Phone" access is allowed. */
export type CellularSim = {
  /** 1 or 2. */
  slot: number;
  /** 0..4 bars. */
  level: number;
  /** "5G", "4G", "3G", "2G", or "" when unknown. */
  type: string;
};

/** A phone call in progress, seen through the phone's own call state (any phone app). Only reported by newer builds of the app, and only once "Phone" access is allowed. */
export type PhoneCallStatus = {
  /** "idle", "ringing" (incoming) or "offhook" (dialling or talking). */
  state: 'idle' | 'ringing' | 'offhook';
  /** When this app first saw the call connected (ms since epoch), null when idle. */
  since: number | null;
};
