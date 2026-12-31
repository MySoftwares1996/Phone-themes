This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done. `bash scripts/check.sh` does both, plus the Jest tests and a production bundle build, in about 30 seconds (also runs on every push to a work branch as "Quick check"). It cannot test native behaviour: tile flips, edge swipes and the lock screen need an emulator or the phone.

Never add or change `scripts` in `package.json`: they are part of the native fingerprint, and a change would cut the installed APK off from OTA updates. Run tools directly (`npx jest`, `bash scripts/check.sh`).

Preview first, no emulator (owner's rule, 30 Dec, goes before the older ones below): "For the all future changes don't start emulator testing. Just give preview and I will confirm them implement." So: a preview, the owner's yes, then the code with the computer checks (`bash scripts/check.sh`). Never start an emulator unless the owner asks for it, and say plainly what was not tried on a phone.

Code first, then one test (owner's rule, 29 Dec): every repeated test costs the owner. Write all the code of a job first, with a second way ready where the first may fail (behind a constant or a setting), build once, and try everything in one bulk run. Keep the way that works and delete the others. Do not repeat a test that passed.

New wishes while a test runs (owner's rule, 30 Dec): never stop a running test for them. Go on with the flow; only the newly wished feature goes in without a test on the virtual phone (the computer checks still run).

Emulator tests (owner's rule, 29 Dec): run them on the session's own machine, never with GitHub's `emulator-test.yml` unless the owner asks for that. Without `/dev/kvm` the emulator starts with `-accel off` and `ANDROID_I_WANT_MY_TCG=yes`; set `ro.hw_timeout_multiplier` to 30 (`adb root`), and build with `assembleRelease -PreactNativeArchitectures=x86_64`. It is slow: check behaviour there, not smoothness.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Releases (owner's rules)

- Air update first (owner's rule, 31 Dec): "Mostly of all features should go out over the Air update only. If air update not then ask me for apk build I will then only you should start apk." So write a feature in JavaScript wherever that can do it; ask for an APK only for what cannot.
- Prefer over-the-air updates. A push to the development branch does not publish: `ota-update.yml` is started by hand (it publishes by itself only on the default branch). Publish only when the owner asks.
- Keep the runtime fingerprint equal to the APK the owner has installed (`npx expo-updates fingerprint:generate --platform android`), or OTA updates stop reaching the phone. Park native changes as patches in `pending/` until the owner approves an APK build.
- Never start an APK build (`android-apk.yml`, manual only) without the owner's explicit permission. When a change needs native code, say so, explain why, and ask before building.
