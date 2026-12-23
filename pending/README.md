# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime fingerprint). They are NOT applied until
the owner approves them for an APK build. Apply with `git apply pending/<name>.patch`, then delete the file.

## Parked now

- `android-17-target.patch` (owner asked for Android 17 targeting, 23 Dec): `plugins/with-target-sdk.js` sets
  `android.targetSdkVersion=37` (the property Expo's Gradle setup reads; compileSdk is already 37). The launcher no longer
  sends any notification's own intent, so the background-start part of the first version of this patch is gone. To check
  first on the phone: the swipe down on the home screen (it calls Android's `StatusBarManager` by reflection) and widgets
  from other apps. Not compiled, and the emulator runs Android 15, so it cannot show target-37 behaviour. Left out of the
  clean-up APK on purpose: one kind of change per APK, so a problem can be told apart.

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
