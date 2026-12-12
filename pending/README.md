# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Parked now:
- `cellular-signal.patch`: `getCellularStatus` (each SIM that is on: bars, 5G/4G tag) and `getPhoneCallStatus`
  (call in progress, any phone app) for the status row and its call pill. Needs the "Phone" permission (asked in Settings).

- `status-bar-everywhere.patch`: `StatusStrip.kt`, a solid strip over Android's status bar in every app (accessibility
  overlay, drawn natively: clock, SIM bars, Wi-Fi, Bluetooth, iOS 26 battery, call pill), plus `setStatusStrip`.
  Apply after `cellular-signal.patch`; both apply cleanly in that order (checked). Kotlin is only compiled in CI.

- `call-audio-routes.patch`: the call's sound can go to the earpiece, speaker, Bluetooth earbuds or a wired headset
  (`setCallAudioRoute`, and `route`/`routes` in the call audio state). All three patches apply in order (checked).

- `conference-and-hold.patch`: merge calls / conference people (`mergeCalls`, `splitCall`, `canMerge`, `conference`,
  `parentId`) and "they put you on hold" (`remoteHeld`). Apply last; all four call/status patches apply in order (checked).

The last APK build applied: app shortcuts, rich
notifications and snooze, Hotspot/NFC/Dark theme tiles, Usage-access Recents, and
the Glow icon colors.

Not written yet (native code needed): real widgets from other apps (AppWidgetHost).
