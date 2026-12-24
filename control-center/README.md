# Control Center

A separate, native Android app (Kotlin, Jetpack Compose, Material 3). It is not part of Phone Themes and
does not affect its build or over-the-air updates. Android 10 or newer.

## Build and test

JDK 17 and the Android SDK (platform 37.1) are needed.

    ./gradlew :app:testDebugUnitTest     # tests; also draws the screens into app/build/screens
    ./gradlew :app:lintDebug
    ./gradlew :app:assembleDebug         # an installable APK for trying out

## Layout

- `core/`   plain data and arithmetic, no Android
- `system/` reads the phone (`DeviceMonitor`), changes what an app may change (`Controls`), opens Settings pages
- `ui/`     screens and the view model

## What Android allows

| Control | How |
| --- | --- |
| Torch, volume, vibrate | switched here |
| Brightness, auto-rotate, screen timeout | switched here, after "Modify system settings" is allowed |
| Silent, Do Not Disturb | switched here, after Do Not Disturb access is allowed; on Android 15+ only the app's own mode can be switched off |
| Wi-Fi, Bluetooth, mobile data, airplane, hotspot, NFC, location, battery saver, dark mode | only opens the Settings page |

The app asks for no internet permission.

## Status

Done: controls, dashboard, appearance choice. Tested on a computer only, not yet on a phone.

Next: notification center and rules (with Room and Hilt), then reminders, then customising and a release APK.
