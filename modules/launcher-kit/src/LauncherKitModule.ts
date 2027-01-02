import { NativeModule, requireOptionalNativeModule } from 'expo';

import type {
  AppNotification,
  CalendarEvent,
  Contact,
  DefaultApps,
  InstalledApp,
  MediaAction,
  NowPlaying,
  PhoneStatus,
  RecentCall,
  RoughLocation,
  WidgetProvider,
} from './LauncherKit.types';

declare class LauncherKitModule extends NativeModule<{
  onHomePress(): void;
  /** The phone's recent apps screen was opened and replaced (not on APKs before this was added). */
  onShowRecents(): void;
  /** Asked for from outside the home screen: open this page of Settings (not on APKs before this was added). */
  onOpenSettings(event: { page: string }): void;
  onNotificationsChanged(): void;
  /** The battery level, charging or Battery saver changed. */
  onStatusChanged(): void;
  /** How far a swipe back over a centre has come, from 0 to 1; -1 when it was taken back. */
  onPanelBack(event: { part: number }): void;
}> {
  /** Whether this phone can draw real Liquid Glass (Android 13 on). Missing in older builds. */
  liquidGlass?(): boolean;

  // The home app
  isDefaultLauncher(): boolean;
  requestDefaultLauncherAsync(): Promise<boolean>;
  openHomeSettings(): void;

  // Apps
  getInstalledAppsAsync(): Promise<InstalledApp[]>;
  /** The app's own icon (data URI), '' when it can't be read. `cornerRatio` rounds old square icons. */
  getAppIconAsync(packageName: string, cornerRatio: number): Promise<string>;
  getDefaultAppsAsync(): Promise<DefaultApps>;
  /** Opens a cloned or work app. */
  launchProfileApp(id: string): boolean;
  /** Android's own page about a cloned or work app. Missing in older builds. */
  openAppDetails?(id: string): boolean;
  /**
   * Opens an app, a cloned or a work one too, out of the icon that was touched. `place`: its left, top, width and height
   * in dp; empty, where the finger came down. False when there is no such app. Missing in older builds.
   */
  openAppFrom?(id: string, place: readonly number[], way: string): boolean;
  /**
   * Opens the Android side's own list of recent apps, which lies over every app. False when it can't (its service is off):
   * the page drawn here opens then. Missing in older builds.
   */
  openRecents?(): boolean;
  /** Starts an app's own shortcut whose name has this word; false when it has none. */
  openShortcut?(packageName: string, word: string): boolean;

  // Saved on the phone
  getSetting(key: string): string | null;
  /** Whether the App Library or Search lies over the home screen. */
  setHomeCovered?(covered: boolean): void;
  /** Back on the call screen: it goes into the pill at the top. False: Android is to do it its own way. */
  callLeaves?(): boolean;
  /** Back on the first page of the phone app or Messages, opened from the home screen: it goes into its icon. False: Android is to do it. */
  backHome?(): boolean;
  /** A finger goes up on the call screen, and takes it along from now on. */
  callPulled?(): void;
  setSetting(key: string, value: string): void;

  // The phone
  getPhoneStatus(): PhoneStatus;
  /** The height of the launcher's own status bar in dp, 0 while it is off. Absent from older apps. */
  statusBarHeight?(): number;
  /** Pulls down Android's own panel: its notifications, or (quick) its quick settings. */
  expandSystemShade(quick: boolean): boolean;
  /** A short tap felt in the hand; follows the phone's own touch-feedback setting. */
  haptic(): boolean;
  /** What a touch feels like, one for each thing that happens. Missing in older builds. */
  feel?(kind: string, strong: boolean): boolean;
  /** The highest speed of this screen in pictures a second, 0 when it does not say. Missing in older builds. */
  screenSpeed?(): number;
  /** "fastScreen" was changed: takes it over at once. Missing in older builds. */
  applyScreenSpeed?(): void;
  /** The battery of connected Bluetooth earbuds or headphones (0..100), or -1 when none report it. */
  getBudsBattery(): number;
  /** Steps taken today from the phone's step counter; -1 when it has none or may not be read yet. */
  getStepsToday(): number;

  // Notifications and music (need Android's "Notification access")
  setRecentsOverride?(on: boolean): void;
  setRecentsColors?(colors: string[]): void;
  /**
   * What lies behind the home screen, for the moment before the recent apps are drawn: "address|left|top|width|height" in
   * dp for each picture, only the address for one that fills the screen; `dark`: how much black lies over them.
   */
  setRecentsPicture?(layers: string[], dark: number): void;
  /**
   * The picture behind the home screen, to be the phone's own wallpaper too: set the next time the screen goes off, once for
   * each `key`. An empty key leaves the phone's wallpaper alone. `layers` and `dark` as in setRecentsPicture.
   */
  setPhoneWallpaper?(key: string, layers: string[], dark: number): void;
  /** How the wallpaper hangs on the lock screen, `layers` and `dark` as in setRecentsPicture: it hides the phone's own lock screen until this one is there. */
  setLockPicture?(layers: string[], dark: number): void;
  /** The launcher's recent apps are drawn: lifts the cover that hid the change. */
  recentsShown?(): void;
  hasUsageAccess?(): boolean;
  requestUsageAccess?(): void;
  getUsedApps?(): { packageName: string; at: number }[];
  hasNotificationAccess(): boolean;
  requestNotificationAccess(): boolean;
  getNotificationsVersion(): number;
  getNotifications(): AppNotification[];
  // Missing in builds without them, so call supportsNotificationActions with `?.` first.
  supportsNotificationActions?(): boolean;
  dismissNotification?(key: string): boolean;
  openNotification?(key: string): boolean;
  getNowPlaying(): NowPlaying | null;
  mediaControl(action: MediaAction): boolean;

  // Calendar, weather, contacts and calls (each needs its own permission; empty or null without it)
  getNextEventAsync(): Promise<CalendarEvent | null>;
  getLocationAsync(): Promise<RoughLocation | null>;
  getContactsAsync(): Promise<Contact[]>;
  getRecentCallsAsync(limit: number): Promise<RecentCall[]>;
  /** Starts a call; without the permission it opens the phone's dial pad with the number and returns false. */
  placeCall(number: string): boolean;

  /** Opens another app's screen without waiting for it. Missing in older builds. */
  startScreen?(action: string, data: string | null, category: string | null, flags: number): void;
  // Lock screen. Missing in builds without it, so call supportsLockScreen with `?.` first.
  supportsLockScreen?(): boolean;
  /** Missing in builds without the charging animation. */
  supportsChargingAnimation?(): boolean;
  /** Missing in builds without the reminder at 80%. */
  supportsChargeReminder?(): boolean;
  /** Missing in builds whose status bar has the battery in one size only. */
  supportsBatterySize?(): boolean;
  /** The status bar can show the connected Bluetooth device and its battery. Missing in older builds. */
  supportsBluetoothBattery?(): boolean;
  /** Missing in builds whose status bar cannot be always black. */
  supportsBlackBar?(): boolean;
  /** Missing in builds where the volume keys bring Android's own bar. */
  supportsVolumeKeys?(): boolean;
  /** The Night routine was changed in Settings. Missing in older builds. */
  nightChanged?(): void;
  /** Another Focus is on, or what is chosen for one was changed. Missing in older builds. */
  focusChanged?(): void;
  /** The charging clock, the taps on the back or a limit was changed. Missing in builds without them. */
  extrasChanged?(): void;
  /** Each app's time on the last days, today last; none without "Usage access". Missing in older builds. */
  getScreenTimeAsync?(days: number): Promise<{ start: number; unlocks: number; apps: { packageName: string; ms: number }[] }[]>;
  /** Opens a page of this app's Settings from a centre. Missing in older builds. */
  openOwnPage?(page: string): boolean;
  /** "Extra dim" in the Control Center. */
  supportsExtraDim?(): boolean;
  /** "Low battery" in the pill. */
  supportsLowBattery?(): boolean;
  /** Something useful in the free room of the status bar, by itself. Missing in older builds. */
  supportsBarRoom?(): boolean;
  /** Makes a keyboard of this app the one of every app; false where Android wants the person to do it. Missing in older builds. */
  putKeyboard?(id: string): boolean;
  /** The keyboard in use, by its name for Android. */
  keyboardInUse?(): string;
  /** Whether the user turned on the lock screen's service under Accessibility. */
  isLockServiceOn(): boolean;
  /** Opens a centre in its own window; false where it can't be shown. */
  openPanelWindow(panel: 'notifications' | 'controls'): boolean;
  openLockServiceSettings(): void;
  /** Whether the native ongoing-call pill is over the screen. Absent from older apps. */
  callIslandShowing?(): boolean;
  /** Whether the launcher's calls stand in the black pill of its own status bar. */
  callInBar?(): boolean;
  /** Whether those pills also show a call that still rings. Absent from older apps, where only the home screen can. */
  ringsInPill?(): boolean;
  /** The dark tint of the centre in front goes to this strength (0 to 1) in this many milliseconds. */
  panelTint?(part: number, time: number): void;
  /** What lies behind a centre is blurred this much (0 to 1) in this many milliseconds. Absent from older apps. */
  panelBlur?(part: number, time: number): void;
  /** The centre with this number (PanelRoot's `page`) has gone: only that one is closed. Absent from older apps. */
  panelGone?(page: number): void;
  /** Switches the accessibility service off (only Android's Settings switches it on). Absent from older apps. */
  turnOffLockService?(): boolean;
  /** Android's own unlock (fingerprint, face or PIN), then the lock screen goes. */
  unlockLockScreen(): boolean;
  /** Returns whether the torch is now on. */
  toggleTorch(): boolean;
  openCamera(): boolean;
  /** Android's picture chooser; the address of the launcher's own copy, or null when none was chosen. */
  pickLockPhotoAsync(): Promise<string | null>;
  /** Backup and Restore: a key to the person's Google Drive (DriveAuth.kt). Missing before the APK after that of 1 January. */
  driveTokenAsync?(ask: boolean): Promise<string | null>;
  /** The gallery apps on the phone. Missing in builds that know Android's file page only. */
  getPhotoAppsAsync?(): Promise<{ packageName: string; label: string }[]>;
  /** Photos out of one of them, or of Android's file page (''): the addresses of copies that last until the next time, none when nothing was chosen. */
  pickPhotosAsync?(packageName: string, many: boolean): Promise<string[]>;
  /** The size of one of those copies, and the middle of the `faces` in it as shares of it (its own middle for none). Missing in older builds. */
  lookAtPhotoAsync?(from: string): Promise<{ width: number; height: number; x: number; y: number; faces: number } | null>;
  /** The part `box` (left, top, width, height as shares) as a file of its own, `most` pixels long at the most. */
  cutPhotoAsync?(from: string, box: readonly number[], blur: boolean, most: number): Promise<string | null>;
  /** The lock photo's subject as its own picture: its address, '' when nothing fits, null when it could not be done now. */
  cutOutLockPhotoAsync(): Promise<string | null>;

  // Widgets from other apps
  /** Every widget the installed apps offer. */
  getWidgetProviders(): WidgetProvider[];
  /** A widget's picture for the gallery (data URI), null when it has none. */
  getWidgetPreviewAsync(provider: string): Promise<string | null>;
  /** Asks Android to allow the widget (and opens its settings screen); the widget's id, or -1 when not added. */
  addHostedWidgetAsync(provider: string): Promise<number>;
  removeHostedWidget(id: number): boolean;

  // The problem report
  /** Why the launcher's process ended the last few times (Android 11+), newest first. */
  getExitReasons(count: number): string[];
  /** The app's own recent warnings and errors from Android's log (up to `lines`). */
  getRecentLogAsync(lines: number): Promise<string | null>;
  /** The launcher's last crash (time in ms, what failed), or null. */
  getLastProblem(): { time: number; text: string } | null;
  clearLastProblem(): boolean;
  /** Whether Android lets the launcher run without battery limits. */
  isIgnoringBatteryOptimizations(): boolean;
}

// Optional: the module only exists in Android builds (not in Expo Go, iOS or web).
export default requireOptionalNativeModule<LauncherKitModule>('LauncherKit');
