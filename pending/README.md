# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime fingerprint). They are NOT applied until
the owner approves them for an APK build. Apply with `git apply pending/<name>.patch`, then delete the file.

## Parked now

- `qa-bank-mode.patch` (from the QA round of 27 Dec): a power bank app is no longer taken for a bank; the Bank mode
  setup leaves the service on and only stands the top swipe aside for ten minutes, so a setup left unfinished no longer
  keeps the lock screen off. Compiles; not tried on a phone.

Nothing. The on-phone setup for it (Settings, Phone check) went into the APK after. Automatic Bank mode went into the APK the owner asked for on 27 Dec (the second that day). Not tried on a phone
yet. It needs, once, from a computer with USB debugging on:
`adb shell pm grant com.phonethemes.launcher android.permission.WRITE_SECURE_SETTINGS`
(on ColorOS also turn on "Disable permission monitoring" in Developer options; turn both off again afterwards).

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
