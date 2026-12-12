# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

- `separate-lock-wallpaper.patch` – adds `setWallpaperAsync(key, colors, target)`
  so the home screen and the lock screen can have different wallpapers. The
  Wallpaper section in Settings already uses it when present and falls back to
  one wallpaper for both screens on older builds.
- `photo-wallpaper.patch` – apply AFTER `separate-lock-wallpaper.patch`. Adds
  `pickWallpaperPhotoAsync(target)`: opens the photo picker, crops the photo to
  the screen, sets it as the home and/or lock wallpaper and returns a file://
  copy that the launcher uses as its own background. The "My photos" tile in
  Settings > Wallpaper already calls it when present.
