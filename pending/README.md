# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime fingerprint). They are NOT applied until
the owner approves them for an APK build. Apply with `git apply pending/<name>.patch`, then delete the file.

## Parked now

Nothing. The Dialer crash fix (guard on both Dialer screens, `safePause`, cut-out change on the main thread) and the
Control Center's Android side went into the APK the owner asked for on 25 Dec ("Publish the update and start the APK
build"), without a private signing key. Neither has run on a phone yet: ask the owner to open and leave the Dialer, try
a call each way, and go through Settings → Control Center.

The owner's Dialer can send SMS ("Message", decline with a message) and record calls (microphone only). Code:
`modules/dialer/`, `src/dialer/`.

The uninstall box, the Clear style for other apps' widgets and the once-per-song music cover went into the APK the owner
asked for on 24 Dec, together with the calendar fix (a holiday no longer hides the next meeting).

## To do as part of the next APK build

- **Android's panel hidden during a quick switch** (`hide-android-panel.patch`, owner's recording of 25 Dec): a
  still picture of the Control Center lies over quick settings while the switch is pressed (accessibility overlay, no
  new permission). If the overlay hides the switches from the search, it is removed and the press goes on as before.
  Not tried on any device. Apply with `git apply pending/hide-android-panel.patch`.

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
