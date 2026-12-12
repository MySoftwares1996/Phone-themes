# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Only the item below is parked. The separate lock-screen wallpaper
(`setWallpaperAsync`) and the photo picker (`pickWallpaperPhotoAsync`) were
applied for the APK built on the owner's go-ahead.

- `hide-edge-handles.patch` – the small handle bars under the status bar are
  hidden by default (the swipe zones keep working). Adds a "Show handles"
  switch in Settings > Control & Notification Centre. Native + JS together, so
  it waits for an APK build; do not apply it to JS-only (over-the-air) work.
