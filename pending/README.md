# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

- `home-press-event.patch` – tells the app when Home (button or gesture bar) is
  pressed, so it can close sheets and return to the first home page. The JS side
  is already in place and simply waits for this event.
