# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

- `home-press-event.patch` – tells the app when Home (button or gesture bar) is
  pressed, so it can close sheets and return to the first home page. The JS side
  is already in place and simply waits for this event.
- `transparent-launcher-window.patch` – the home window opened on a white
  splash screen (every cold start or restart), which looks like "another
  launcher". The window becomes transparent and shows the phone wallpaper, which
  the launcher sets to its theme, so the home screen is right from the first
  frame. Adds `plugins/with-launcher-window.js` and lists it in `app.json`.
