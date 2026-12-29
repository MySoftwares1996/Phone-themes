# Handover (29 Dec)

For the next session. Read this, `AGENTS.md` and `pending/README.md` first. Delete this file and `pending/virtual-phone/`
when nothing here is open any more. Branch with all work: `claude/bold-mendel-844xd7` (no pull request; none was asked for).

## Where it stands

- **APK 1** (fingerprint `c5d05234…`, run 52471601103): light edge round the pill, whole bar 4 dp lower, timers of every
  clock app in the pill, a swipe to the right clears one notification, all packages and build tools upgraded. Given to
  the owner.
- **APK 2** (fingerprint `5a85ca68…`): the same, with choices for the status bar and the pill in Settings → iPhone status
  bar. The owner said "build it": run 52477108216 on `935a5f6`, started 07:57 UTC, about 12 minutes. Give the owner its link:
  `gh api repos/MySoftwares1996/Phone-themes/actions/runs/52477108216/artifacts`, then
  `https://github.com/MySoftwares1996/Phone-themes/actions/runs/52477108216/artifacts/<id>` (a zip; signed in to GitHub).
  That go-ahead is for this one APK. If the build failed for a fault in the code, fix it and tell the owner.

## Checked

- `scripts/check.sh` in parts: types, lint, all 509 tests; GitHub's "Quick check" (with the bundle) on `935a5f6`.
- On the virtual phone: the battery's number inside and outside, the icons, their number, none, the three sizes, the five
  heights, the speed off, both pages; the pill short, long, with a strong edge and with none, only when in use, music off. The swipe that clears one notification, with a real finger movement. The pill
  with every kind of running thing, its card and its buttons (on APK 1's code).

## Still to check, on the virtual phone

1. The pill's other choices: off; a tap opens the app and touch and hold the card; "Say what starts"; each kind of thing
   but music off; an app off under "Apps".
2. The last fix in `StatusStrip.kt` (`unlists`): a banner longer than ten seconds over a page of the launcher.
   For it: `kinds.sh`'s helper app with `--es do ring` (a banner that stays) and `ringoff`.
3. `pt.py` parts `apps`, `switch` (the switch now lies on its own page), `lock`, `alive`, `swipeclear` (its swipe to the left).
4. The number in the battery at 15 %, and while charging at 47 %. At 15 % the virtual phone puts its own screen to sleep
   (a system app of it asks for that, not the launcher): wake it with `input keyevent KEYCODE_WAKEUP` before the picture.
5. The rest of the paused full test (`.github/emulator/run.sh`), then improvements; the owner wants all testing done by the
   session itself, without being asked to test.

Cannot be tried here: the owner's own phone (ColorOS). If the timer of its Clock still does not show in the pill, the
problem report made while the timer runs has a line "Pill: <the clock's package> …" that tells why.

## Known, not changed

- README, lock screen: it says a right swipe opens a notification; the code clears on either side.
- Kept back: TypeScript 7 and ESLint 10 (their plugins do not take them yet), React Native 0.88 and React 19.3 (what Expo
  58 expects), Expo 59 (only on "next").

## The virtual phone

Set `S` to a folder outside the project, copy `pending/virtual-phone/` into it and `export S`. The network must allow
`dl.google.com` (Android SDK) and `docs.expo.dev`.

- SDK in `$S/sdk`: platform-tools, emulator, platforms;android-37.0, build-tools;36.0.0 and 37.0.0, ndk;27.1.12297006,
  cmake;3.22.1, system-images;android-35;google_apis;x86_64. AVD `t0`: 1080x2400, 420 dpi, 4 GB, 4 cores.
- Start: `ANDROID_AVD_HOME=$S/avd ANDROID_I_WANT_MY_TCG=yes $S/sdk/emulator/emulator -avd t0 -port 5554 -accel off
  -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -camera-back none -no-snapshot-load -no-metrics`, then
  `adb root`, `setprop ro.hw_timeout_multiplier 30`. `setup.sh` makes it like the owner's phone (360 dp wide, a hole in the
  middle); `calm.sh` stops what only costs time.
- Test APK: a copy of the project in `$S/build/app`, `npx expo prebuild -p android --no-install`, then `build.sh` (first
  time about 25 minutes, later 5). `again.sh` renews the copy; BlurView has to be built from its sources there, because
  jitpack.io is not reachable (`blurview/build.gradle`).
- `put.sh <apk>` installs it and gives it both accesses back. `snap.sh <name> tap <x> <y> <wait> …` taps (in dp) and takes a
  picture with a ruler. `batch.py <name> <steps>` goes through choices and makes one sheet of the bar. `pt.py <part>…` runs
  whole parts, `kinds.sh` everything that can run in the pill, with the helper app in `pillbox/` (`make.sh`).
- `input swipe` shorter than about a second sends no movement there at all, and counts as a tap: use 1200 ms.
  `uiautomator dump` ends the accessibility service for a moment. Keep the screen on: `settings put system
  screen_off_timeout 86400000`.
