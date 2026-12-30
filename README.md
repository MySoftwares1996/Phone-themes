# Phone Themes Launcher

An Android home-screen launcher built with Expo (React Native), with
over-the-air (OTA) updates through EAS Update.

## What's here

Everything looks like one theme and works without setting anything up; each part can be switched off or changed in **Settings**
(touch and hold an empty place on the home screen).

- **Home screen**: widgets on as many home screens as wanted, the Search button and four bottom icons. Touch and hold a widget
  to change its size or place, take it away or add more (`src/widgets/`: clock, weather, calendar, music, photos, battery,
  suggested apps, notes, weight, world clock, favourites, recent calls, countdown, steps, app icons and the widgets of other
  apps). Two taps on an empty place can lock the phone (`src/doubleTap.ts`, off at first).
- **Wallpaper and themes**: the launcher's own pictures, one's own photos out of the phone's gallery apps (moved and zoomed under the
  finger, faces kept in view, blurred if wanted: `src/wallpaper/`, `PhotoApps.kt`, `PhotoFrame.kt`), or several that take turns
  (`turns.ts`). Home and lock screen the same or each its own. The home picture is the phone's own wallpaper too
  (`HomeWallpaper.kt`, a switch); the phone's lock screen wallpaper is left to Android.
- **App drawer**: swipe up. Groups like the App Library or a plain list, suggestions, search, groups of one's own, and a menu
  on touch and hold. Hidden apps can stand in a folder that opens with the phone's own lock (`src/hiddenApps.ts`).
- **Status bar**: the launcher's own over every app (`StatusStrip.kt`): time, signal, battery, internet speed, notification icons,
  with a ground like the screen's or always black. In the black pill round the camera stands what runs now: calls, music, timers,
  recordings, downloads, directions, orders (`Island.kt`, `Running.kt`). It stays small; a tap opens the card with the
  app's own buttons. Only a ringing alarm or timer opens its card by itself.
- **Notification Center and Control Center**: swipe down on the left or the right, over any app (`src/controlcenter/`,
  `PanelActivity.kt`, `TopSwipe.kt`). With history, rules and reminders.
- **Lock screen**: see below. **Recent apps**: swipe up and hold (`RecentsView.kt`), in the place of the phone's own if wanted.
- **Phone app** with call screen, contacts, recents and spam check (`src/dialer/`, `modules/dialer`), if it is made the phone app.
- **OTA updates**: `expo-updates` checks for a new bundle on launch and on resume and downloads it; a card on the home screen
  then offers **Restart**.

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
  **Settings → About and updates** shows the running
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

Everything native is in two Expo modules (Kotlin): `modules/launcher-kit` for the launcher and `modules/dialer` for the phone
app. The first lists and opens the apps and their icons, hosts other apps' widgets, reads what the widgets show (battery,
calendar, rough location, contacts, recent calls, notifications and music) and draws what lies over other apps: the status bar
with the pill, the two centres, the recent apps, the lock screen and the charging picture. That needs the accessibility service
"Phone Themes lock screen" (`LockScreenService.kt`), which is explained and asked for once.

The lock screen (Settings → Lock screen: Glass Glance, Big clock, Stacked, Corner, Analog, each edited on its own on a full-size preview, with 12 clock styles in a Contrast or Texture finish) is shown over
Android's own lock as the screen goes off; the PIN or fingerprint stays Android's. It is started by the same
accessibility service. It lists every notification by app and sender; the message stays hidden. Swipe one to either side to clear it, or tap it to open it after unlocking. Notifications can be grouped by app, and the lock screen can show your own note, a "day ring" clock and a background that follows the time and weather. Settings has one-tap Themes and a Phone check. There is a Clear all button, a tap opens a notification, the screen dims from 10 pm to 6 am and fades in on waking. The same service shows the charging animation (a ring with liquid inside) on every screen when the charger goes in or out; Settings has its switch.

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
