# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime fingerprint). They are NOT applied until
the owner approves them for an APK build. Apply with `git apply pending/<name>.patch`, then delete the file.

## Parked now

- `uninstall-box.patch`: holding an app and tapping Uninstall shows Android's own uninstall box (adds the permission
  REQUEST_DELETE_PACKAGES). The owner asked for it to go into the next APK (24 Dec); building it still needs their
  go-ahead.

- `clear-widgets.patch`: with widget style "Clear", widgets from other apps lose their own card (the background that
  covers the whole widget). The owner picked this from the drawing (24 Dec); building it needs their go-ahead. The new
  Kotlin file compiles against Android 23; it has not run on any phone or emulator.

- `music-cover.patch` (audit PT-12, 24 Dec): the music cover is encoded once per song, not every two seconds. Not
  compiled by a Gradle build and not run on a phone. Owner: "If any apk build required you should include next build."

## To do as part of the next APK build

- **Private signing key (audit PT-02).** Release APKs are signed with the public React Native debug key, so anyone can
  sign an APK that installs over this one. Owner asked for it to be part of the next build (24 Dec). Needs, at that
  time: a new key kept by the owner (stored as a GitHub Actions secret, never committed), and signing with
  `apksigner` key rotation from the debug key so it installs over the current app. Try that on an emulator first. If
  rotation does not work, the only way is uninstall and reinstall, which erases notes and settings: ask the owner
  twice before that.
- **Calendar: the meeting behind a holiday.** `HomeData.nextEvent` returns only the earliest-starting event that has
  not ended, so an all-day holiday or birthday takes the place of a timed meeting on the home and lock screens. Prefer
  the next timed event (or return both), and leave out events the owner declined. From code reading; not seen on a phone.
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

## Ideas that need an APK (nothing written)

- Call recording and decline-with-SMS were never built (privacy, legal and cost questions).

## Rolling back a bad over-the-air update
GitHub → Actions → "Roll back the last over-the-air update" → Run workflow. Blank group = the latest update on the
channel; phones then get the update before it (or the version inside the APK). Not exercised yet: the first real use
will show whether finding the latest group needs a tweak (the publish run's log prints its "Update group ID").
