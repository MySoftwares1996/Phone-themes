# Phone Themes Launcher

An Android home-screen launcher built with Expo (React Native), with
over-the-air (OTA) updates through EAS Update.

## What's here

- **Themes** (`src/theme/themes.ts`): eight themes (Simple, Midnight, Ocean,
  Aurora, Sunset, Rose, Forest, Mono) picked in Settings → Theme. Each sets the
  gradient wallpaper, accent, icon shape and type; the home screen has a clock
  and date, app pages, a search bar and a dock. iOS-style motion (springy taps,
  app open zoom, page parallax) is on by default; the moving wallpaper light is
  optional.
- **Launcher registration**: `app.json` adds a `MAIN` + `HOME` + `DEFAULT`
  intent filter, so Android offers the app as the home screen.
- **Whole-phone theming** (`modules/launcher-kit`, a local Android module):
  - On first launch a card asks to make the app the default home screen and
    opens Android's "Default home app" dialog (Settings on older phones).
  - As soon as the app is the default, it applies the theme to the phone: it
    sets the home and lock screen wallpaper from the theme's colors. On
    Android 12+, the system takes its Material You colors (quick settings,
    notification shade, keyboard, apps with dynamic color) from the
    wallpaper, so they follow the theme too. This runs once per theme.
- **App icons** in three styles (home screen settings):
  - **Colorful** (default): each app's own colors, cut to the theme's rounded
    shape so all icons match. Old square icons sit on a white tile.
  - **Tinted**: every icon in the theme's color (the app's Android 13
    monochrome icon when it has one).
  - **Original**: icons exactly as each app ships them.
- **Search**: swipe up, or tap the home search bar, to open All apps with the keyboard up. It
  filters as you type, Enter opens the top match, and a "Search the web"
  row covers everything else.
- **Two home layouts** (tap ⋮ at the top right, or long-press the wallpaper):
  - **Standard**: all apps arranged on swipeable home pages.
  - **Drawer**: a clean home screen with just the clock, search and dock.
  - In both layouts, **swipe up** on the home screen to pull up All apps; it
    follows your finger. Swipe down (from the top of the list) or press Back to
    close it.
  - **Icons per row** (3–6) and **rows per screen** (4–7) are adjustable.
  - **Icon size** (Small, Medium, Large) and **icon spacing** (Compact,
    Normal, Wide) apply to the home pages, the drawer and the dock.
- **Notifications, quick settings and status bar** are Android's own. Swiping down on the home screen pulls down
  Android's panel (left half: notifications, right half: quick settings).
- **Widgets page**: swipe right from the first home page (in the Drawer
  layout it is the home screen). Weather (Open-Meteo, from your rough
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
- **Settings** (touch and hold the wallpaper): one short list of four groups, with a search that jumps to the right place.
- **Glass clock card** at the top of the home screen.
- **Glass icons** (default): every app's icon redrawn as clear iOS 26 style
  glass — the app's symbol in white on a glass tile. Colorful, Tinted and
  Original are still in Settings → Icon style.
- **Glass finish**: the dock, search bar and All apps (which blurs the home
  screen behind it) use the same glass panes.
- **Dock**: the phone's own default phone, messages, browser and camera apps.
  - Android does not let a normal app restyle other apps or the Settings
    screens directly; the wallpaper-driven colors are as far as it goes.
- **OTA updates**: `expo-updates` checks for a new bundle on launch and on
  resume, downloads it, and switches to it on its own the next time you leave
  or return to the home screen.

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

`.github/workflows/android-apk.yml` builds a release APK on every push and
pull request (also runnable by hand from the Actions tab):

- Download it from the run's **Artifacts** section (`phone-themes-launcher-apk-<runtime>`).
- Pushes that only change JavaScript skip the build (their runtime already
  has an APK) and reach phones as over-the-air updates instead.
- Push a tag such as `v1.0.0` to also attach the APK to a GitHub release.

The APK is signed with Expo's default debug keystore, which is fine for
installing on your own phones (enable "Install unknown apps"). For the Play
Store, sign with your own keystore, e.g. through `eas build`.

## Over-the-air updates

The app is wired to EAS Update (project `28ffa29a-114e-4d1e-9a2b-6a21c7314709`,
channel `production`):

- Every APK asks for updates on the `production` channel. It checks when the
  launcher starts and whenever it comes back to the front (at most every 30
  minutes) and downloads in the background. Updates install automatically,
  without asking: the launcher restarts into the new version when it goes to
  the background (you opened an app), or else when you return to the home
  screen. Home screen settings (⋮) → **Updates & help** shows the running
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

## Adding a theme

Add a spec to the `LIST` in `src/theme/themes.ts` (it goes through `make()`),
with a `wallpaperId` that exists in the wallpaper list. It then shows up in
Settings → Theme; nothing else needs registering.

### "Phone Themes top swipe" in Android's accessibility settings

Earlier versions had their own panels and used this service to open them. The panels are gone, so it can be switched off.
While it is on, the installed app still catches the swipe from the top and passes it on to Android's panel, which then
opens a moment late. Locking the phone with a double tap on the home screen still needs it.
