import { NativeModule, requireOptionalNativeModule } from 'expo';

import type {
  AppNotification,
  AppShortcut,
  AudioOutput,
  AudioRoute,
  CallAudio,
  CallInfo,
  CellularSim,
  Contact,
  MyCard,
  SimCard,
  RecentCall,
  CalendarEvent,
  ControlStatus,
  DefaultApps,
  IconStyle,
  InstalledApp,
  MediaAction,
  NowPlaying,
  PhoneCallStatus,
  RingerMode,
  RoughLocation,
  SystemPanel,
  TileKind,
  WidgetProvider,
} from './LauncherKit.types';

declare class LauncherKitModule extends NativeModule<{
  onHomePress(): void;
  onNotificationsChanged(): void;
  onStatusChanged(): void;
}> {
  /** Builds that send onNotificationsChanged and onStatusChanged as things change. Older builds don't have this. */
  supportsChangeEvents?(): boolean;
  /** The launcher's own frosted notification banner exists in this build (Settings > Notifications). */
  supportsCustomBanner?(): boolean;
  /** Android's own status bar is on screen over this app (newer builds). */
  isSystemStatusBarShown?(): boolean;
  /** This build can be made the phone's device owner (switches off the phone's own bar and panels). Newer builds. */
  supportsDeviceOwner?(): boolean;
  isDeviceOwner?(): boolean;
  /** The phone's own status bar and pull-down panels are switched off (device owner only). */
  isPhoneBarOff?(): boolean;
  setPhoneBarOff?(off: boolean): boolean;
  /** Gives the device-owner role back (the phone's own bar is switched on again first). */
  releaseDeviceOwner?(): boolean;
  supportsStatusBarProbe?(): boolean;
  /** How bright the top strip of a photo is, 0 (black) to 1 (white), or -1 when it cannot be read. Newer builds. */
  getImageBrightnessAsync?(uri: string): Promise<number>;
  /** Builds with the theme's own lock screen. Older builds don't have this. */
  supportsLockScreen?(): boolean;
  /** Swipe up on the theme's lock screen: Android's own unlock (fingerprint, face or PIN). Only in newer builds. */
  unlockLockScreen?(): boolean;
  /** A short tap felt in the hand; follows the phone's own touch-feedback setting. Only in newer builds. */
  haptic?(kind: 'light' | 'medium' | 'heavy' | 'select' | 'long'): boolean;
  /** Locks the phone like the power button (accessibility service). False when it can't. Only in newer builds. */
  lockScreen?(): boolean;
  /** Whether a double tap on the status bar locks the phone (read by the native top-edge service). Only in newer builds. */
  setDoubleTapStatus?(on: boolean): void;
  /** When the next alarm rings (ms since epoch), or null. Only in newer builds. */
  getNextAlarm?(): number | null;
  /** The battery of connected Bluetooth earbuds or headphones (0..100), or -1 when none report it. Only in newer builds. */
  getBudsBattery?(): number;
  /** Whether Android still wants the PIN, face or fingerprint (`locked`) and whether any secure lock is set. */
  getLockState?(): { locked: boolean; secure: boolean } | null;
  isDefaultLauncher(): boolean;
  requestDefaultLauncherAsync(): Promise<boolean>;
  openHomeSettings(): void;
  applySystemThemeAsync(themeId: string, colors: string[]): Promise<boolean>;
  /** Builds that can set the home and lock screens apart; older builds don't have this. */
  /** Opens the photo picker and sets the chosen photo as the wallpaper; resolves with a file:// URI, or null if cancelled. */
  pickWallpaperPhotoAsync?(target: 'home' | 'lock' | 'both'): Promise<string | null>;
  setWallpaperAsync?(key: string, colors: string[], target: 'home' | 'lock' | 'both'): Promise<boolean>;
  getAppliedThemeId(): string | null;
  getInstalledAppsAsync(): Promise<InstalledApp[]>;
  getAppIconAsync(packageName: string, style: IconStyle, tintColor: string, cornerRatio: number): Promise<string>;
  /** The app's main color as "#RRGGBB" (the Glow icon style). Only in newer builds of the app. */
  getAppColorAsync?(packageName: string): Promise<string>;
  /** The SIMs that are on and have service, with their bars and 5G/4G tag. Only in newer builds, and only once "Phone" access is allowed. */
  getCellularStatus?(): CellularSim[];
  /** Shows or hides the iOS-style status row over other apps (needs the top-edge accessibility service). Only in newer builds. */
  setStatusStrip?(on: boolean): void;
  /** Whether a call is in progress, whatever phone app handles it. Only in newer builds, and only once "Phone" access is allowed. */
  getPhoneCallStatus?(): PhoneCallStatus;
  getDefaultAppsAsync(): Promise<DefaultApps>;
  getSetting(key: string): string | null;
  setSetting(key: string, value: string): void;

  // Control centre in every app (edge swipe zone)
  canDrawOverlays(): boolean;
  requestOverlayPermission(): boolean;
  isEdgeTriggerEnabled(): boolean;
  setEdgeTriggerEnabled(enabled: boolean): boolean;
  syncEdgeTrigger(): boolean;
  getEdgeTriggerStatus(): {
    showing: boolean;
    error: string | null;
    /** The swipe from the very top edge is taken over (accessibility service running). */
    topEdge: boolean;
    /** The user switched that service on in accessibility settings. */
    topEdgeEnabled: boolean;
  };
  openAccessibilitySettings(): boolean;
  launchProfileApp(id: string): boolean;

  // Phone app
  isDefaultDialer(): boolean;
  requestDefaultDialer(): boolean;
  placeCall(number: string): boolean;
  /** Calls on SIM 1 or 2 (null: Android's choice). Only in newer builds. */
  placeCallOnSim?(number: string, slot: number | null): boolean;
  /** The SIMs that can call. Only in newer builds. */
  getSimCards?(): SimCard[];
  /** Stars a contact (favourites). Needs contacts write access. Only in newer builds. */
  setContactStarred?(id: string, starred: boolean): boolean;
  /** The owner's own card. Only in newer builds. */
  getMyCardAsync?(): Promise<MyCard>;
  /** A call-back reminder notification after some minutes. Only in newer builds. */
  remindCallBack?(name: string | null, number: string, minutes: number): boolean;
  getCallsVersion(): number;
  getCalls(): CallInfo[];
  getCallAudio(): CallAudio;
  answerCall(id: string): void;
  endCall(id: string): void;
  holdCall(id: string, on: boolean): void;
  sendDtmf(id: string, digit: string): void;
  setCallMuted(on: boolean): void;
  setCallSpeaker(on: boolean): void;
  /** Sends the call's sound to the phone's earpiece, the speaker, Bluetooth earbuds or a wired headset. Only in newer builds. */
  setCallAudioRoute?(route: AudioRoute): void;
  /** Joins the calls into one conference (merge). Only in newer builds. */
  mergeCalls?(id: string): void;
  /** Takes one person out of a conference to talk privately. Only in newer builds. */
  splitCall?(id: string): void;
  finishDialer(): void;
  openDialer(): void;
  getRecentCallsAsync(limit: number): Promise<RecentCall[]>;
  /** One person's recent calls, by number key (last 10 digits). Newer builds only. */
  getRecentCallsForAsync?(numbers: string[], limit: number): Promise<RecentCall[]>;
  getContactsAsync(): Promise<Contact[]>;
  openAppSettings(): boolean;
  finishControlCenter(): void;

  // Notification centre
  hasNotificationAccess(): boolean;
  requestNotificationAccess(): boolean;
  getNotificationsVersion(): number;
  getNotifications(): AppNotification[];
  /** Every notification without pictures, avatars or buttons (for badges and icons). Only in newer builds. */
  getNotificationsLight?(): AppNotification[];
  /** Only ongoing notifications, without pictures or buttons (for Live Alerts). Only in newer builds of the app. */
  getLiveAlerts?(): AppNotification[];
  /** The shortcuts an app publishes for its icon menu. Only in newer builds of the app. */
  getAppShortcutsAsync?(packageName: string): Promise<AppShortcut[]>;
  startAppShortcut?(packageName: string, id: string): boolean;
  /** Hides a notification for a number of minutes. Only in newer builds of the app. */
  snoozeNotification?(key: string, minutes: number): boolean;
  /** Usage access (apps opened outside this launcher, for Recent apps). Only in newer builds of the app. */
  hasUsageAccess?(): boolean;
  requestUsageAccess?(): boolean;
  getRecentPackages?(limit: number): string[];
  openNotification(key: string): boolean;
  /** Runs one of the notification's buttons; with text it is an inline reply. Only in newer builds of the app. */
  performNotificationAction?(key: string, index: number, reply?: string | null): boolean;
  dismissNotification(key: string): boolean;
  dismissAllNotifications(): boolean;

  // Widgets
  getNowPlaying(): NowPlaying | null;
  mediaControl(action: MediaAction): boolean;
  getNextEventAsync(): Promise<CalendarEvent | null>;
  getLocationAsync(): Promise<RoughLocation | null>;

  // Control centre
  getControlStatus(): ControlStatus;
  setTorch(on: boolean): boolean;
  setRingerMode(mode: RingerMode): boolean;
  setDoNotDisturb(on: boolean): boolean;
  setBrightness(value: number): boolean;
  /** Turns auto-brightness on or off. Only in newer builds of the app. */
  setAutoBrightness?(on: boolean): boolean;
  setAutoRotate(on: boolean): boolean;
  setMediaVolume(value: number): boolean;
  openSystemPanel(kind: SystemPanel): boolean;
  /** The launcher's last crash (time in ms, what failed), or null. Only in newer builds of the app. */
  /** Why the launcher's process ended the last few times (Android 11+), newest first. Only in newer builds. */
  getExitReasons?(count: number): string[];
  /** The app's own recent warnings and errors from Android's log (up to [lines]). Only in newer builds. */
  getRecentLogAsync?(lines: number): Promise<string | null>;
  getLastProblem?(): { time: number; text: string } | null;
  clearLastProblem?(): boolean;
  /** Whether Android lets the launcher run without battery limits. Only in newer builds of the app. */
  isIgnoringBatteryOptimizations?(): boolean;
  /** Asks Android (one dialog) to stop limiting the launcher in the background. */
  requestIgnoreBatteryOptimizations?(): boolean;

  // Widgets from other apps (only in newer builds of the app)
  /** Every widget the installed apps offer. */
  getWidgetProviders?(): WidgetProvider[];
  /** A widget's picture for the gallery (data URI), null when it has none. */
  getWidgetPreviewAsync?(provider: string): Promise<string | null>;
  /** Asks Android to allow the widget (and opens its settings screen); the widget's id, or -1 when not added. */
  addHostedWidgetAsync?(provider: string): Promise<number>;
  removeHostedWidget?(id: number): boolean;

  /** This phone and the connected sound outputs, the one media plays on marked. Only in newer builds of the app. */
  getAudioOutputs?(): AudioOutput[];
  /** Android's own "play sound on" switcher (volume panel where missing). Only in newer builds of the app. */
  showOutputSwitcher?(): boolean;
  expandSystemShade(quick: boolean): boolean;
  /** Flips the switch by tapping its quick-settings tile (needs the top-swipe service). Only in newer builds of the app. */
  toggleSystemTileAsync?(kind: TileKind): Promise<boolean>;

}

// Optional: the module only exists in Android builds (not in Expo Go, iOS or web).
export default requireOptionalNativeModule<LauncherKitModule>('LauncherKit');
