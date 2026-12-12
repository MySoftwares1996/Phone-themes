# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

- `more-tiles-and-usage-recents.patch` – instant Hotspot / NFC / Dark theme tiles
  (read state for NFC and dark theme), and the "Usage access" list that lets Recent
  apps include apps opened outside the launcher (adds the PACKAGE_USAGE_STATS
  permission, which the user grants once in Android settings). The screens for both
  are already in the app and fall back to opening the phone's own settings pages.
  Kotlin not compiled locally.

The last APK build applied: app shortcuts in the icon menu, notification
pictures, sender photos, progress bars and snooze.

Ideas that need native code and are not written yet: a Recent apps list that
includes apps opened outside this launcher (needs the "Usage access" special
permission), real widgets from other apps (AppWidgetHost), more control tiles.
