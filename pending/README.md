# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime fingerprint). They are NOT applied until
the owner approves them for an APK build. Apply with `git apply pending/<name>.patch`, then delete the file.

## Parked now

**`launcher-window-background.patch`: the wallpaper showing before the theme's home screen.** Changes the launcher window
in `plugins/with-launcher-window.js`. The window is transparent and shows the phone's wallpaper, so when the launcher
comes back to the front (after an app is closed with Home) the system wallpaper shows first, and the theme's home screen
appears after. The patch gives the window the theme's dark colour (`#1E2A3A`) and turns off the wallpaper, so the theme
shows from the first frame. Needs a new APK (a config plugin change to native window settings). Apply with
`git apply pending/launcher-window-background.patch`, then delete the file. Not tried on a phone yet.

Nothing. The lock screen return fix (`LockScreenActivity.kt`: clears the give-up count when the screen shows, a second look at 1.8 s, and ColorOS/OnePlus lock screens covered) was applied for the APK built on the owner's request to include all pending items. Its fingerprint differs from the earlier APK, so the new APK must be installed before OTA updates reach the phone again. Not tried on a phone yet.

Nothing. The step counter for the Steps widget (native `getStepsToday` and the "Physical activity" permission) went into
the APK built on 28 Dec. After installing it, tap the Steps widget once to allow "Physical activity". The
count is today's steps since the launcher first read the counter that day. Not tried on a phone yet.

Before that: nothing else parked. The removal of automatic Bank mode's Android side and the sharper app icons went into the APK the owner asked
for on 27 Dec (the fourth that day). Not tried on a phone yet.

The last APK the owner asked for (27 Dec, the third that day) has the Bank mode button and the code audit fixes. Not
tried on a phone yet.

The fix that stops the call pill coming back over the call screen went into the APK the owner asked for on
27 Dec. Not tried on a phone yet.

The call pill stepping aside for banners and the native "Text colour: Auto" went into the APK the owner asked for on
26 Dec (the third that day). Not tried on a phone yet.

Before that: Clear taking another app's widget card away altogether went into the APK the owner asked for on 26 Dec
(the second that day).

Direct Cast and VPN buttons and the Quick tap fix for ColorOS's panel went into the APK the owner asked for on
26 Dec.

The owner's Dialer can send SMS ("Message", decline with a message) and record calls (microphone only). Code:
`modules/dialer/`, `src/dialer/`.

The uninstall box, the Clear style for other apps' widgets and the once-per-song music cover went into the APK the owner
asked for on 24 Dec, together with the calendar fix (a holiday no longer hides the next meeting).

## To do as part of the next APK build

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
