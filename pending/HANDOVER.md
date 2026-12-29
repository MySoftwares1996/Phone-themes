# Handover (29 Dec)

For the next session. Read this, `AGENTS.md` and `pending/README.md` first. Delete this file and `pending/virtual-phone/`
when nothing here is open any more. Branch with all work: `claude/bold-mendel-844xd7` (no pull request; none was asked for).

## Where it stands

- **On the owner's phone: APK 2** (fingerprint `5a85ca68…`, run 52477108216 on `935a5f6`; link:
  `https://github.com/MySoftwares1996/Phone-themes/actions/runs/52477108216/artifacts/18126349336`).
- **Ready for an air update to it** (JavaScript only; send it only when the owner says so): the letters of the status bar
  are always those of the screen that is on show (`BarWords`); clearing notifications and the swipes of both centres go
  softly, driven by springs (`src/design/soft.ts`, `SoftList.tsx`); the Control Center closes the gaps by itself when
  shortcuts are put on or taken off (`arrange.ts`), and touch and hold moves one; full battery is called full; the
  battery widget keeps step with the bar; the apps' icons are there at once.
- **Waits for the next APK** (`pending/status-bar.patch`, see `pending/README.md`): the bar takes the wallpaper's colour at
  once, no grey band over an app, no charging sign in the bar at 100 %. Ask the owner before building.
- **Asked for, not written yet:** "Use all advance android features to complete this app smoother and softer with
  including of all customization thinks" (owner, 29 Dec 2:32 pm). Mostly native, so for the same APK: blur that comes and
  goes with the tint, light vibrations with a choice, the highest screen speed, the back gesture followed by the centres,
  a baseline profile, a settings page "Movement and touch".
- **On hold until the above is done:** one preview of all screens, three times softer; nothing of it ships before the
  owner's yes.

## Checked

- `scripts/check.sh`: types, lint, all tests, bundle.
- On the virtual phone, with the installed APK's native code and the new JavaScript, and once more with the patch: eleven
  steps through home screen, a light app, the phone app, Settings and both centres (`way.py`); clearing one
  message and all of them, over to the Control Center and back (`nc.py`); the editor: put on, take off, Done, Cancel (`cc.py`); the battery
  sign in eight states.
- Earlier the same day: the battery's number inside and outside, the icons, their number, none, the three sizes, the five
  heights, the speed off, both pages; the pill short, long, with a strong edge and with none, only when in use, music off;
  the pill with every kind of running thing, its card and its buttons.

## Still to check, on the virtual phone

1. The pill's other choices: off; a tap opens the app and touch and hold the card; "Say what starts"; each kind of thing
   but music off; an app off under "Apps".
2. The last fix in `StatusStrip.kt` (`unlists`): a banner longer than ten seconds over a page of the launcher.
   For it: `kinds.sh`'s helper app with `--es do ring` (a banner that stays) and `ringoff`.
3. `pt.py` parts `apps`, `switch` (the switch now lies on its own page), `lock`, `alive`, `swipeclear` (its swipe to the left).
4. The number inside the battery at 15 %: the virtual phone puts its own screen to sleep there (a system app of it asks for
   that, not the launcher): wake it with `input keyevent KEYCODE_WAKEUP` before the picture.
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
- `make.sh` (with `P` = the project) copies the project as it stands and builds it, 1 to 3 minutes; apply the patch first to
  try the native part. **After every install or force-stop run `on.sh`:** both switch the app's Accessibility access off.
- `way.py <name>` walks eleven steps and prints the bar's letters, its colour and the page's; `top.py gesture|key` watches the
  top of the screen while it goes home; `nc.py`, `cc.py` go through the centres' movements; `notes.sh <n>` posts messages;
  `finger.py` moves a finger at any speed.
- `input swipe` shorter than about a second sends no movement there at all, and counts as a tap: use 1200 ms.
  `uiautomator dump` ends the accessibility service for a moment. Keep the screen on: `settings put system
  screen_off_timeout 86400000`.
