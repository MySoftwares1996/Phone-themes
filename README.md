# Phone Themes Launcher

An Android home-screen launcher built with Expo (React Native), with
over-the-air (OTA) updates through EAS Update.

## What's here

- **Simple theme** (`src/theme/themes.ts`): gradient wallpaper, clock and date,
  an app shortcut grid, a search bar and a dock.
- **Launcher registration**: `app.json` adds a `MAIN` + `HOME` + `DEFAULT`
  intent filter, so Android offers the app as the home screen.
- **OTA updates**: `expo-updates` checks for a new bundle on launch, and a
  banner offers to restart into it once it has downloaded.

## Run it

```bash
npm install
npx expo run:android            # local dev build (needs Android SDK)
# or a cloud build:
npx eas-cli@latest build --profile development --platform android
```

To make it the home screen: press Home on the device and pick
"Phone Themes Launcher", or go to Settings → Apps → Default apps → Home app.

## Over-the-air updates

One-time setup (links the app to your Expo account and adds the update URL):

```bash
npx eas-cli@latest init
npx eas-cli@latest update:configure
```

Then build once per channel (`preview` or `production`, see `eas.json`) and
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
