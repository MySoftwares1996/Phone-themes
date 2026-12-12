# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Nothing is parked right now. The separate lock-screen wallpaper
(`setWallpaperAsync`) and the photo picker (`pickWallpaperPhotoAsync`) were
applied for the APK built on the owner's go-ahead.
