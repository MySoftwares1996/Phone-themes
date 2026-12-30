# Phone Themes Launcher

An Android home-screen launcher built with Expo (React Native), with
over-the-air (OTA) updates through EAS Update.

## What's here

- **One look, nothing to set up**: widgets and a dock on a slate background (`src/theme/themes.ts`), Material You colours
  that follow the phone's light or dark theme (`src/pixel/md.ts`), five icons per row (`appGrid` in
  `src/design/tokens.ts`) and every app's own icon. The theme, wallpaper, layout, clock, badge, icon style, animation
  and widget look choices were removed. The home picture is the phone's own wallpaper too, set while the screen is off
  (`HomeWallpaper.kt`, a switch under Settings → Wallpaper). Several wallpapers can take turns on the home and lock screen
  (`src/wallpaper/turns.ts`); the phone's lock screen wallpaper is left to Android.
- **Launcher registration**: `app.json` adds a `MAIN` + `HOME` + `DEFAULT`
  intent filter, so Android offers the app as the home screen.
  On first launch a card asks to make it the default and opens Android's "Default home app" dialog (Settings on older
  phones).
- **App list**: **swipe up** on the home screen for every app, A to Z; it follows your finger. Swipe down (from the top
  of the list) or press Back to close it. The groups, search and touch-and-hold menu were removed.
- **Notifications, quick settings and status bar** are Android's own. Swiping down on the home screen pulls down
  Android's panel (left half: notifications, right half: quick settings).
- **Widgets** are the home screen. Weather (Open-Meteo, from your rough
  location; asks once), calendar with your next event (asks once), music
  now playing with controls, phone battery, suggested apps from what you
  open most recently, Notes (tap to write; saved on the phone) and a Weight
  tracker (tap to log today's weight; kg or lb by region; recent entries
  shown, delete any entry).
- **Edit widgets like iOS 26**: touch and hold a widget (or empty space on
  the widgets page). Widgets jiggle; drag a widget to move it, drag its
  ⌟ corner to resize it (an outline shows the size it will snap to); − removes
  one, tapping one opens its
  menu (Small / Medium / Large where the widget supports it, move earlier or
  later, remove), + opens the widget gallery with live previews (Clock,
  Weather, Calendar, Music, Battery, Suggested apps). Done or tapping empty
  space finishes. Widgets flow like iOS: small ones two to a row, medium and
  large take the full width, all sized to fit without scrolling.
- **Settings** (the gear button at the top of the home screen): the running version, updates and the problem report.
- **Dock**: the phone's own default phone, messages, browser and camera apps.
- **OTA updates**: `expo-updates` checks for a new bundle on launch and on
  resume and downloads it; a card on the home screen then offers **Restart**.

## Run it

```bash
npm install
npx expo run:android            # local dev build (needs Android SDK)
# or a cloud build:
npx eas-cli@latest build --profile development --platform android
```

On first launch, tap **Set as default** on the setup card and choose
"Phone Themes Launcher". The native module needs a development or release
build; it is not available in Expo Go.

## APK from GitHub Actions

`.github/workflows/android-apk.yml` builds a release APK when it is started by
hand from the Actions tab:

- Download it from the run's **Artifacts** section (`phone-themes-launcher-apk-<runtime>`).
- JavaScript changes need no APK: they reach phones as over-the-air updates.
- Push a tag such as `v1.0.0` to also attach the APK to a GitHub release.

The APK is signed with Expo's default debug keystore, which is fine for
installing on your own phones (enable "Install unknown apps"). For the Play
Store, sign with your own keystore, e.g. through `eas build`.

## Over-the-air updates

The app is wired to EAS Update (project `28ffa29a-114e-4d1e-9a2b-6a21c7314709`,
channel `production`):

- Every APK asks for updates on the `production` channel. It checks when the
  launcher starts and whenever it comes back to the front (at most every 30
  minutes) and downloads in the background. The launcher does not restart by
  itself: an "Update ready" card on the home screen has a **Restart** button
  (an update also starts the next time Android starts the app afresh).
  **Settings** (the gear button) shows the running
  version and has a **Check for updates** button.
- `runtimeVersion` uses the `fingerprint` policy: a phone only receives
  updates built for the same native code. JavaScript and theme changes go out
  over the air; changes to native code (`modules/`, native packages,
  `app.json` native settings) need a new APK.

### Publishing updates

`.github/workflows/ota-update.yml` publishes an update on every push to the
repository's default branch, or by hand from the Actions tab ("Publish
over-the-air update", where you can pick a channel and message). It needs a
repository secret:

1. On expo.dev, create an access token (Account settings → Access tokens).
2. In GitHub: Settings → Secrets and variables → Actions → New repository
   secret, name `EXPO_TOKEN`, value the token.

Without the secret the workflow skips publishing with a warning.

From a computer instead: `npx eas-cli@latest update --channel production --platform android --message "..."`.

## Native code

Everything native is one small Expo module, `modules/launcher-kit/android` (Kotlin). It lists and opens the apps and
their icons, hosts other apps' widgets, reads what the widgets show (battery, calendar, rough location, contacts, recent
calls, notifications and music) and pulls down Android's own panel. It draws nothing over other apps.

The lock screen (Settings → Lock screen: Glass Glance, Big clock, Stacked, Corner, Analog, each edited on its own on a full-size preview, with 12 clock styles in a Contrast or Texture finish) is shown over
Android's own lock as the screen goes off; the PIN or fingerprint stays Android's. It needs the accessibility service
"Phone Themes lock screen", which only notices the screen turning off and reads nothing on it. It lists every notification by app and sender; the message stays hidden. Swipe one to either side to clear it, or tap it to open it after unlocking. Notifications can be grouped by app, and the lock screen can show your own note, a "day ring" clock and a background that follows the time and weather. Settings has one-tap Themes and a Phone check. There is a Clear all button, a tap opens a notification, the screen dims from 10 pm to 6 am and fades in on waking. The same service shows the charging animation (a ring with liquid inside) on every screen when the charger goes in or out; Settings has its switch.

The buttons of the Control Center say what the phone is joined to (`Names.kt`, `src/controlcenter/names.ts`): the Wi-Fi
network, the Bluetooth device with its battery, the mobile operator. Android tells the network's name only to an app that
may know the exact location, with Location switched on; that is explained and asked for once, on a card in the Control
Center, and later under the held Wi-Fi button. The weather still gets a rough place only.

Permissions, each asked for only when its widget is tapped: calendar, rough location, contacts, call history, phone
(calling with one tap), physical activity (the Steps widget counts today's steps with the phone's step counter). Music and an app's latest notification need Android's "Notification access".
`tests/nativeModule.test.ts` compares the app's and the Android code's lists of functions and pins the permissions.

Settings → Control Center (`src/controlcenter/`, a second module class in the same library) switches the torch, sound,
Do not disturb, rotation, brightness, screen timeout and volumes; what Android keeps to itself (Wi-Fi, mobile data,
Bluetooth, Hotspot, Flight mode and the like) is pressed in the phone's own quick settings, unseen (`QuickTap.kt`), with Android's own pop-up behind it.
Screen record starts and stops the phone's own recorder (`PhoneRecorder.kt`). It can keep a notification history (off until turned on, codes and
passwords hidden, not backed up), apply rules to it and ring reminders. "Modify system settings" and "Do Not Disturb
access" are explained and asked for only when a switch needs them.
