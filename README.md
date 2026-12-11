# Phone Themes Launcher

An Android home-screen launcher built with Expo (React Native), with
over-the-air (OTA) updates through EAS Update.

## What's here

- **Simple theme** (`src/theme/themes.ts`): gradient wallpaper, clock and date,
  an app shortcut grid, a search bar and a dock.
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
- **Search**: the home search bar opens All apps with the keyboard up. It
  filters as you type, Enter opens the top match, and a "Search the web"
  row covers everything else.
- **Two home layouts** (tap ⋮ at the top right, or long-press the wallpaper):
  - **Standard**: all apps arranged on swipeable home pages.
  - **Drawer**: a clean home screen; all apps open from the ⋯ dock button.
  - **Icons per row** (3–6) and **rows per screen** (4–7) are adjustable.
- **Dock**: the phone's own default phone, messages, browser and camera apps.
  - Android does not let a normal app restyle other apps or the Settings
    screens directly; the wallpaper-driven colors are as far as it goes.
- **OTA updates**: `expo-updates` checks for a new bundle on launch, and a
  banner offers to restart into it once it has downloaded.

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

- Download it from the run's **Artifacts** section (`phone-themes-launcher-apk`).
- Push a tag such as `v1.0.0` to also attach the APK to a GitHub release.

The APK is signed with Expo's default debug keystore, which is fine for
installing on your own phones (enable "Install unknown apps"). For the Play
Store, sign with your own keystore, e.g. through `eas build`.

## Over-the-air updates

`app.json` is linked to EAS project `28ffa29a-114e-4d1e-9a2b-6a21c7314709`
(`extra.eas.projectId`, `updates.url`). If EAS reports a slug or owner
mismatch, set `slug` (and `owner`) in `app.json` to match the project on
expo.dev.

Build once per channel (`preview` or `production`, see `eas.json`) and
ship JS/theme changes without a new store release:

```bash
npx eas-cli@latest update --channel production --message "New theme"
```

OTA updates only change JavaScript and assets. Changes to native code or
`app.json` native settings need a new build (bump `version`, which is the
runtime version).

## Adding a theme

Add a `LauncherTheme` object to `src/theme/themes.ts`, register it in
`themes`, and pass it to `ThemeProvider` in `App.tsx`.
