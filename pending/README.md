# Parked native changes

Applied on 18 Dec (owner: emulator test and APK without further approval for that loop): `audit-native`, `battery-over-apps`,
`notification-banner` and `wallpaper-brightness` are now in the tree (their notes below still describe them); the runtime
fingerprint changed to de73ad52 with them. `cutout-band.patch` was applied on 18 Dec for the APK the owner approved that day. Nothing is parked right now.

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Applied for the APK built after 5b1fa10 (owner's go-ahead 18 Dec; runtime changes with it). The five patches below
(panel-bar, edge-colour, capsule-size, double-tap-lock, panel-open-flash) were applied on top and their files deleted;
none was compiled before this build, so the build is their first compile:
- Black flash fix (11:38 recording): the cover over an app is the panel's own surface colour, not dark navy; the Phone
  app's start-up window too (`launcherkit_colors.xml`).
- 11:42 recording: a red recording dot after the clock (the recorder's ongoing notification), an amber battery while
  Battery Saver is on, the bar over apps ignores small floating windows (the recorder's chip) and never sits over the
  launcher's own panel screen. Not compiled before the APK build or the emulator run.

Applied 23 Dec for the APK the owner approved: `edge-service-foreground-race` (EdgeTriggerService start/stop crash found by the
emulator lock test); its file is deleted. Not compiled before the APK build.

Applied 23 Dec for the APK the owner approved: `shade-detection-language` (the panel titles Android announces are read in the
phone's language; English kept as the fallback) and a `ShadeEvent:` log line for the right-pull problem. Not compiled before
the APK build.

Applied 23 Dec for the APK the owner approved: `back-fallback-stale-window` (second Back for Android's panel comes later and never
within 500 ms of the last one). Not compiled before the APK build.

Parked now:
- `android-17-target.patch` (owner asked for Android 17 targeting, 23 Dec): `plugins/with-target-sdk.js` sets
  `android.targetSdkVersion=37` (the property Expo's Gradle setup reads; compileSdk is already 37), and the three
  notification-intent sends (lock screen, notification centre) use `backgroundStartMode()` (ALLOW_IF_VISIBLE on
  Android 16+, as target 37 requires) instead of the blanket ALLOWED mode. From Google's list of target-37 changes
  nothing else touches this app (the list says nothing about accessibility overlays, specialUse services, notification
  listeners, launchers, device owner or takeScreenshot, so those are unchecked). Not compiled; the emulator runs
  Android 15, so target-37 behaviour is NOT testable there: first real test is the owner's phone.
- `battery-over-apps.patch` (owner chose the iPhone battery, 18 Dec): the bar over other apps draws the iOS 27 style
  battery (solid body, fill to the level, number or bolt cut out; 32 x 17 dp) and follows Settings > Status bar >
  Battery percentage (in the battery / next to it / hidden), read from the app's saved settings JSON. Not compiled.
  The home screen, panels and lock screen already have this in JavaScript (OTA).
- `wallpaper-brightness.patch` (owner, 18 Dec: text should turn dark on a light wallpaper and white on a dark one):
  `getImageBrightnessAsync(uri)` reads how bright the top strip of a photo wallpaper is (as shown full screen). The
  JavaScript (`src/theme/wallpaperTone.ts`, in the tree) uses it for the home status row; without it a photo follows
  the phone's light or dark theme (a guess), and Settings > Status bar > "Text colour on the home screen" can force
  White or Dark. Gradient wallpapers are measured in JavaScript already. Not compiled.
- `notification-banner.patch` (owner chose A, the frosted card, 18 Dec): `NotificationBanner.kt`, a card under the
  status row (app icon, name, "now", bold title, two lines, grab bar; drag up to put away, tap to open, gone after
  6 s) drawn as an accessibility overlay, fed by `NotificationCenterService` for notifications Android would show as a
  banner (not calls or full-screen alerts, not while locked). Only when Settings > Notifications > "Frosted
  notification banner" is on (default off; the row shows only in builds with `supportsCustomBanner`). Android's own
  banner still shows until "Floating notifications" is turned off. The glass is a flat translucent fill, not a true
  blur. Not compiled. Apply both new patches with `git apply`; they touch different lines (checked).

(The launcher's own status row is back on by default, so both bar patches below apply again: they need the next APK.)
- `panel-bar.patch` (12:44 screenshot, Quick Settings over the launcher): Android's own status bar (with its clock,
  chips and Live Alert capsule) showed over the panel's own row, so two bars and two batteries were on top of each
  other. The bar over apps now stays on top of the panel, in the panel's own colour (light or dark), so there is
  exactly one bar. Not compiled yet. Applies on top of `edge-colour.patch` (different lines).
- `edge-colour.patch` (12:31 screenshot, Settings > Software update): over an app whose top corner has a round Back
  button, the bar showed a grey patch behind the clock (one or two of the 24 sampled colours caught the button).
  Each colour is now the middle of the five around it. Not compiled yet.

- `capsule-size.patch` (2:28 screenshot, "A for both"): over apps the Live Alert capsule was about 210 x 40 dp and
  covered signal and Wi-Fi. It is now the slim one (26 dp tall, 12.5 sp text, 16 dp icon, 24 dp progress line, wraps
  around the camera) so it matches home and the panels. Not compiled yet. Independent of the two patches above.

- `double-tap-lock.patch` (owner approved "build it as shown" and "include this in the next APK build"): double-tap
  to lock. `lockScreen()` (accessibility `GLOBAL_ACTION_LOCK_SCREEN`, not while a call rings) and
  `setDoubleTapStatus()` in the module, plus the double-tap detector on the status-bar zones (two short taps within
  0.3 s and 48 dp). Not compiled yet. The JavaScript side is already in the tree: the Gestures section in Settings
  only shows once `LauncherKit.lockScreen` exists, and the home-screen double tap does nothing without it, so the
  old APK shows no dead switch. Applies on top of the other three patches (checked).
- `panel-open-flash.patch` (owner's screen recording, 18 Dec: a white, then dark screen while the notification or
  control centre opens over the home screen): turns off the system "starting window" for the panel screen
  (`windowDisablePreview`, in both `LauncherKit.ControlCenter` themes). A guess at the cause, not confirmed on the
  phone, and not compiled. Applies on top of the other four (it touches only the two style files).

- `audit-native.patch` (18 Dec audit, owner: "fix all"): the app list carries Android's own category per app (the
  JavaScript side already uses it for apps whose name says nothing, and ignores it while missing), the status
  receiver is registered not-exported (only system broadcasts are wanted), and a failed registration is logged
  instead of swallowed. Not compiled. Applies on the tree as of the APK built on 3bb7809.

Live Alerts: the launcher's capsule is back (home and panels in JavaScript, over apps in the native bar), so the old
capsule code in `StatusStrip.kt` must stay. Music is not shown in it (Android's media controls have their own place).

(Everything else parked was applied on 18 Dec for the APK below.)

In the APK built 18 Dec after dff9c24 (owner's go-ahead 18 Dec): the status row over apps is Pixel (clock, signal and
Wi-Fi, battery percentage with a % sign, upright battery) instead of the iOS 26 battery.
In the APK built 18 Dec after that (owner's go-ahead 18 Dec): the bar over apps remembers each app's colour (never starts
black), reads it at 150 and 450 ms, leaves the home screen at once, and stays 0.4 s over the Phone app and the panels.

In the APK built 18 Dec (owner's go-ahead 18 Dec; runtime 1f8461bd). Install it on the phone before publishing any
over-the-air update: updates now go to runtime 1f8461bd, which the older APK (2de0e258) does not receive.
- The panel screen over apps closes when Home or another app comes to the front, as Android's shade does (it stayed
  behind, still open, and the next pull showed the wrong panel or old state).
- The Shizuku helper is out of the app (owner's wish: no other apps to install). Switches flip through the phone's
  own quick-settings tile, tapped by the app's accessibility service, else Android's own panel opens.
- The switches' tile finder also reads each tile's name from Android's system UI strings, so it works in any phone
  language (the English names still apply). The status-bar icon cache is capped at the 40 most recent apps.

In the APK built 17 Dec after the "faster emulator test" commit (owner's go-ahead 17 Dec; runtime 2de0e258):
- Full-screen alerts (alarms, timers, reminders, calls from other apps) open over the theme's lock screen. Android
  only shows them as a banner while that screen is in front; when one arrives (high importance, not silenced, not
  an update, phone locked) and the lock screen is still in front 1.2 s later, it sends the alert's own
  full-screen intent. The lock screen stays underneath. Emulator: the Clock's "Time's up" came to the front.
- One pull over an app opens the panel once: the top edge and Android's shade it set off both asked for a panel,
  and the panel screen rebuilt itself for the other one (flicker, late, swapped). A second open within 1.5 s is
  ignored and Android's shade over the theme's panel is only closed. Emulator: one open per pull.

In the APK built 17 Dec after caeddfa (owner's go-ahead 17 Dec; runtime 5e66cf43; emulator test 47/47 passed):
- No centre after unlocking (the service notices the unlock itself; the shade counts as gone only once it settled),
  and unlocking from the theme's lock screen lands on the home screen (Settings: "After unlocking, go to").
- Crash fix: the still picture over Android's quick settings is no longer freed while it can still be drawn.
- Instant control-centre switches through Shizuku (`ShizukuSwitch`, `getInstantSwitches`,
  `requestInstantSwitchesAsync`, `openShizuku`, `setSwitchAsync`): Wi-Fi, Bluetooth, mobile data, airplane mode,
  location, NFC, Battery saver and Dark theme flip in place. Without Shizuku the quick-settings tile tap and then
  Android's panel remain. Libraries `dev.rikka.shizuku:api` and `provider` 13.1.5, provider in the manifest.
- Live Alerts over other apps: a progress bar parked at 0% (an idle VPN or security "scan") no longer shows a
  "0%" capsule, the percentage and line appear only once a bar has started, and another phone app's call shows
  as on home. The home capsule already has this (JS).
- Notifications not seen while the theme is on: the status row over other apps and the top-edge swipe zones are
  accessibility overlays, above every window, Android's notification banners included, so they covered the
  banner's top and took taps on it. They now step aside while a banner is up (high-importance post, not silenced
  by Do Not Disturb, not an alert-once update: 7 s, a call 30 s, back early when it goes). The notification reader
  is asked to rebind whenever the screen comes on, as some phones unbind it in the background.
- The notification centre no longer opens by itself after unlocking: Android's lock screen lives in the same
  SystemUI window as the shade, and as it slid away it looked like a pulled-down shade, which the top-edge service
  replaced with the glass centre. Nothing is taken over while locked or for 2.5 s after waking or unlocking.

In the APK built 17 Dec after 17aebaa (owner's go-ahead 17 Dec):
- Incoming calls always show: on a ringing call the call screen opens straight away (Telecom binds the call
  service, so Android allows the start), not only through the full-screen notification, which Android shows as a
  mere banner while the theme's lock screen fills the screen and drops silently when notifications are off.
- The theme's lock screen steps aside the moment a call rings or starts (AudioManager mode listener, and a check
  on resume), so any phone app's call screen is on top. The JS card on the lock screen covers the installed APKs.

In the APK built 17 Dec after 5a9b6fe (owner's go-ahead 17 Dec):
- The top-edge zones step aside while the phone is locked (they took the swipe from Android's own lock-screen
  pull-down, and the glass centres can't open before unlock), back once it is unlocked.
- Change events: the app is told the moment a notification arrives or goes, or a switch changes (Wi-Fi,
  Bluetooth, airplane, battery percentage, charging, ringer, volume, Battery saver, Do Not Disturb, location),
  so its screens read then instead of every 1 to 5 seconds (`supportsChangeEvents`, events
  `onNotificationsChanged` and `onStatusChanged`). The app's side is already out.
- Less heat: the status row over other apps no longer reads the app's colour on a timer. It reads it when the
  app in front changes or a page stops scrolling (`typeViewScrolled`, 0.6 s after the last scroll, at most every
  2.5 s), with a check once a minute, once on the lock screen and never while the screen is off. The graphics
  chip shrinks the line under the bar to 48 x 1 pixels and only those are copied (was the whole screen, about
  10 MB, every 4 s); the old full copy stays as a fallback. Its Live Alerts settings are parsed only when they
  change; the phone's heat level (`thermal` in the control status) lets the app ease off when the phone runs hot.
- The theme's lock screen (`LockScreenActivity`, JS component "lockscreen"): put up behind the dark screen when it
  goes off (or on waking if Android locked a moment later), never during a call, only while Settings > Lock
  screen is on (`setting:lockScreen`) and the top-swipe service runs. Shows over Android's lock
  (`showWhenLocked`); swipe up calls `unlockLockScreen` = `requestDismissKeyguard` (fingerprint, face or PIN);
  it closes on unlock however that happens. Notifications show app name and count only.
- Haptic taps (`haptic(kind)` = Android's own touch feedback) on switches, slider steps and long-presses.
- The status row over other apps redraws only when something it shows changed (was every 1 to 2 s) and works out
  its notification icons only when a notification came or went.
- Lock screen 2.0 helpers: `getNextAlarm` (AlarmManager's next alarm clock) and `getBudsBattery` (connected
  Bluetooth headset battery, needs BLUETOOTH_CONNECT, asked when the Earbuds widget is added).
- Timer presets: `SET_ALARM` permission so the Clock app's timer can be started directly.
- Glass icons: apps without a monochrome symbol show their own colour icon inside the glass (were grey boxes).
- Nothing opens the control or notification centre behind the lock (a pull-down on Android's lock screen also
  crossed the theme's top edge, and the centre then appeared on unlock): `openPanel` and `ControlCenterActivity`
  check the lock first.
- Lock screen padlock: `getLockState` (Android's own "still locked?" and "any secure lock?"), so the padlock
  springs open when a face or fingerprint is recognised; the face button calls the same unlock as the swipe.
- The charging animation over other apps (`ChargeOverlay`): a glass orb filling to the battery level for about two
  seconds when the charger goes in, screen on only, never on the launcher's own screens (they draw their own), off
  with Settings > Lock screen > Charging animation (`setting:chargeAnimation`).

In the APK b86707d5 (built 17 Dec): the app's own icon (Glass phone); the status row over other apps built around the
front camera (capsule and call pill), shown on the lock screen too, and without the Live Alert of the app in front; the
launcher's own notes always in the problem report and a longer wait for Wi-Fi and Bluetooth to switch; a contact's card
reading only that person's calls.

In the APK e437a598 (built 17 Dec): switches in the control centre that tap Android's own
quick-settings tile (Wi-Fi, Bluetooth, Aeroplane mode, Location, Hotspot, Mobile data, Screen recording...) tap the
part of a split tile that flips the switch (ColorOS: the round icon, not the name with "›" that opens a pop-up),
keep Android's panel open as briefly as possible and close it surely (Back while a system window has the focus),
don't take the panel over while a tile is flipped, can flip Mobile data and the phone's own Screen recording, and
log one line per flip for the problem report.

In the APK 6ec0684a (built 16 Dec): Home, the Phone app and the control centre skip React Native's
strict "pausing an activity that is not the current activity" check instead of crashing (the crash of 16 Dec,
11:53 pm; MainActivity through `plugins/with-safe-pause.js`).

In the APK 7526f490 (built 16 Dec): the status row over other apps reads the notifications again
only when one arrives or goes and the SIM bars at most every 5 s; badges and the row's app icons read
notifications without pictures (`getNotificationsLight`); the app's own Android log in the problem report
(`getRecentLogAsync`); why the launcher last closed in the report (`getExitReasons`); and over other apps no
Live Alert for a progress bar that is finished or stopped moving.

In the APK b61d0ccb (built 13 Dec): switches in the control centre flipped behind a cover so Android's
panel is not seen (ColorOS tile finding, second page of tiles), crash guards with a "Last crash" report in
Settings, the "Run without battery limits" switch, and Live Alerts fixes (a put-away capsule stays away until it
ends and in every place, Android 16 Live Updates recognised by their flag, group summaries no longer counted
twice, and a running clock shown as 4:07 ticking each second instead of "0 min"), and the redesigned Phone
app: favourites, suggested people, recents with SIM 1/SIM 2, contacts with My card, keypad contact matching and
a SIM choice, the call screen in the caller's colour, Remind me on incoming calls, and the contact card with
favourite (needs WRITE_CONTACTS and READ_PHONE_NUMBERS).

Not written (needs the owner first): call recording and decline-with-SMS (privacy, legal and cost questions).

## Rolling back a bad over-the-air update
GitHub → Actions → "Roll back the last over-the-air update" → Run workflow. Blank group = the latest update on the
channel; phones then get the update before it (or the version inside the APK). Not exercised yet: the first real use
will show whether finding the latest group needs a tweak (the publish run's log prints its "Update group ID").

- `cutout-band.patch` (owner, 18 Dec, flat pale band above the home status row): the app window gets `windowLayoutInDisplayCutoutMode=shortEdges`
  (config plugin `with-launcher-window`), so it reaches under the camera cut-out while the home hides Android's bar. My reading (a guess, not seen
  on the phone): ColorOS letterboxes a window that does not declare this and shows wallpaper colour in the gap. The emulator (Android 35)
  does not show the band, so it cannot prove the fix. Changes the runtime fingerprint (needs an APK). Not built.

## Lock screen "Depth" look (not built, needs an APK)

The Depth look (clock drawn behind the subject of the wallpaper photo) needs the subject cut out of the photo on the
phone. That is a native image model, so it cannot arrive over the air and has no patch yet. The other eight looks of the
new lock-screen editor are in JavaScript and ship as an OTA. Rounded tint and Editorial use Android's built-in fonts
(heavy sans and serif); bundled typefaces are a separate step and were not added (a font file in the app could change
the native fingerprint, which has not been checked).

## Remove the old Phone app and lock screen from the native side (not done, needs an APK)

The theme's lock screen and the Phone app (dialer) were removed from the JavaScript in the app (Settings rows, editor,
screens). The installed APK still contains their native screens, switched off: the lock screen's switch is forced off
at start-up, and the two React names (`lockscreen`, `dialer`) stay registered: `lockscreen` closes at once, and `dialer` closes at once unless
this app is still Android's default phone app. Then `src/calls/FallbackCallScreen.tsx` answers and ends calls, and a home
card asks for another Phone app. Delete that screen, the card and the setup check together with the native code.

To delete them for good, an APK build would remove: `LockScreenActivity`, `DialerActivity`, `DialerCallService`,
`DialerExtras`, `CallManager` (and their manifest entries, styles and the `phone_app_*` icons), plus the matching
functions in `LauncherKitModule.kt` and `LauncherKitModule.ts` (`openDialer`, `finishDialer`, `requestDefaultDialer`,
`isDefaultDialer`, `unlockLockScreen`, `supportsLockScreen` and the call functions). That also changes the native
fingerprint, so it must wait for the owner's go-ahead for an APK. Not written yet, not compiled.

## Remove the old panels and status row from the native side (not done, needs an APK)

The theme's notification centre, control centre, status row, Live Alerts, frosted banner and Recent apps screen were
removed from the JavaScript. The installed APK still contains their native parts; `src/systemPanels.ts` switches each one
off at every start, and `src/PanelHandover.tsx` passes a caught top swipe on to Android's own panel.

An APK build would remove: `ControlCenterActivity`, `EdgeTriggerService`, `StatusStrip`, `NotificationBanner`, the top-edge
zones, the shade takeover and the veil in `TopEdgeAccessibilityService`, their manifest entries, and the permissions only
they used (`SYSTEM_ALERT_WINDOW`, `PACKAGE_USAGE_STATS`, `WRITE_SETTINGS`, `ACCESS_NOTIFICATION_POLICY`, `ACCESS_FINE_LOCATION`,
the foreground service). The charging animation over other apps (`ChargeOverlay`) was removed
from the choices too and is switched off, so the whole `TopEdgeAccessibilityService` can go (with `lockScreen` and
`setDoubleTapStatus`), and so can `setWallpaperAsync`, `applySystemThemeAsync`, `pickWallpaperPhotoAsync`,
`getImageBrightnessAsync`, `getAppColorAsync`, `getAppShortcutsAsync` and `startAppShortcut`, which the JavaScript no longer calls. Then
`PanelHandover`, `systemPanels` (all but `openAndroidPanel`), can go too.
Changes the native fingerprint. Not written yet, not compiled.
