# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime fingerprint). They are NOT applied until
the owner approves them for an APK build. Apply with `git apply pending/<name>.patch`, then delete the file.

## Parked now

**`steps-counter.patch`: the phone's step counter for the Steps widget** (home screen and lock screen). Needs a new APK
because it adds a native function (`getStepsToday`, reads the step counter sensor) and the Android permission
`ACTIVITY_RECOGNITION` ("Physical activity") in `app.json`, which change the runtime fingerprint. The widget itself is
already in the app: until the APK, it says "Needs the next app update". Apply with
`git apply pending/steps-counter.patch`, then delete the file. After the APK: tap the widget once to allow "Physical
activity". The count is today's steps since the launcher first read the counter that day, so steps before that are
missing (a day's first reading is its start). Not tried on a phone.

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
