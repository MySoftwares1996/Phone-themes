# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime fingerprint). They are NOT applied until
the owner approves them for an APK build. Apply with `git apply pending/<name>.patch`, then delete the file.

## Parked now

- **`dialer-crash.patch`** (fixes a crash seen on the phone, 25 Dec). The APK with the Dialer closed the whole launcher
  ("Pausing an activity that is not the current activity", from `DialerActivity.onPause`): the guard `MainActivity`
  has was missing from the Dialer's two screens. Also marks the build with `safePause`, without which JavaScript opens
  the phone's own Phone app instead, and moves the cut-out window change to Android's main thread.
- **`control-center.patch`** (owner, 25 Dec: "implement this control center into this themes app only, not the
  seperate app now"). The Android side of Settings → Control Center: switches and phone state, notification history
  (off until turned on, kept in `noBackupFilesDir`), rules and reminders. The screens are already in `src/controlcenter/`
  and stay hidden until the app has this module. Adds permissions to modify system settings, Do Not Disturb access,
  post notifications, exact alarms and start at boot. Compiled; not run on a phone or emulator.

The owner's Dialer went into the APK started on 24 Dec ("Start APK build"), without a private signing key. It can send
SMS ("Message", decline with a message) and record calls (microphone only). Code: `modules/dialer/`, `src/dialer/`.

The uninstall box, the Clear style for other apps' widgets and the once-per-song music cover went into the APK the owner
asked for on 24 Dec, together with the calendar fix (a holiday no longer hides the next meeting).

## To do as part of the next APK build

- **Private signing key (audit PT-02).** Release APKs are signed with the public React Native debug key, so anyone can
  sign an APK that installs over this one. Owner asked for it to be part of the next build (24 Dec). The signing step
  is written (`.github/scripts/sign-release.sh`, run by `android-apk.yml`) and does nothing until the repository has
  the secrets `SIGNING_KEYSTORE_B64`, `SIGNING_STORE_PASSWORD` and `SIGNING_KEY_ALIAS`. Still needed: the owner makes
  and keeps the key (never committed; lose it and the app can only be uninstalled and reinstalled); then try
  installing the re-signed APK over a debug-signed one on an emulator BEFORE the owner installs it. Tried so far only
  on a tiny test APK with Ubuntu's older `apksigner`. If rotation does not work, the only way is uninstall and
  reinstall, which erases notes and settings: ask the owner twice before that.
- **Notification tap on Android 17.** `LockScreenActivity` and `NotificationCenterService` use
  `MODE_BACKGROUND_ACTIVITY_START_ALLOWED`, which Android 17's notes ask apps to move off (they speak of
  `IntentSender`, so the effect here is unconfirmed).

## Already built

The lock screen and Android 17 targeting went into the APK the owner asked for with "all pending items" (24 Dec).
Not verified on a phone: the lock screen on ColorOS, and target 37 (check the swipe down on the home
screen and widgets from other apps).

## Done: the native clean-up (owner: "Write the clean-up and start the APK build", 23 Dec)

Deleted for good: the lock screen, the Phone app with its call service, the notification and control centre screen, the
status row over other apps with Live Alerts and the frosted banner, the charging animation, the edge handles, the
accessibility service "Phone Themes top swipe", the device-owner receiver, wallpaper setting, the icon styles and the
app shortcuts, with their manifest entries, styles and icons. What is left is in README.md, "Native code".

`NotificationCenterService` keeps its name: Android remembers "Notification access" by it.

If this app was ever made the phone's device owner (one adb command; the owner never reported doing it), that must be
given back BEFORE installing this APK, with an APK that still has `releaseDeviceOwner`.

What earlier APKs contained is in this file's git history (last long version: 2475ab7).

## Rolling back a bad over-the-air update
GitHub → Actions → "Roll back the last over-the-air update" → Run workflow. Blank group = the latest update on the
channel; phones then get the update before it (or the version inside the APK). Not exercised yet: the first real use
will show whether finding the latest group needs a tweak (the publish run's log prints its "Update group ID").
