# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime fingerprint). They are NOT applied until
the owner approves them for an APK build. Apply with `git apply pending/<name>.patch`, then delete the file.

## Parked now

`status-bar-pill.patch` (the owner approved the look on 29 Dec; an air update cannot carry it, so it waits for the OK
for an APK):
- The black pill round the camera was 38 dp tall on the owner's phone, not 29 dp as in the preview: it was made taller
  for the camera, but the hole a phone reports has a wide margin of its own (32 dp there). The whole status bar now has
  the preview's sizes.

To try the parked patches on the emulator without an APK for the phone: run "Emulator test" with `pending` = true.

## Before that

The status bar on every screen, the picture of the whole screen while a switch is pressed and the longer list of recent
apps went into the APK the owner asked for on 29 Dec (fingerprint `c9d9c737`): OTA updates from this code reach only that
APK. On the owner's phone since the same day.

Three native fixes from the full audit went into the APK the owner asked for on 28 Dec
(fingerprint `45117d5d`; OTA updates from this code reach only that APK; not tried on a phone yet):
a phone already lying face down rings instead of being silenced at once by "turn over to silence", the lock screen comes
back when pushed aside after the PIN pad was closed, and wide music covers are cut to a square instead of squashed.

Before that: the cover that hides the flash before the launcher's recent apps went into the APK the owner asked for on 28 Dec
(fingerprint `dfade9b8`): OTA updates from this code reach only that APK. Not tried on a phone yet.

Before that: replacing the phone's recent apps screen, no logo while starting and the launcher's own notifications in its
Notification Centre went into the APK the owner asked for on 28 Dec (fingerprint `7b371753`, rebuilt the same day with the Dialer listed and a shorter flash): OTA updates from this code
reach only that APK. Not tried on a phone yet; whether ColorOS's recents window is caught is unknown (the problem report
lists the windows seen, under `LauncherRecents`).

The step counter, lock screen return fix and plain dark window went into the APK built on 28 Dec (`bb4f0af2`).

Before that: the removal of automatic Bank mode's Android side and the sharper app icons went into the APK the owner asked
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
