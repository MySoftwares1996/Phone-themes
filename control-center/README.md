# Control Center

A separate, native Android app (Kotlin, Jetpack Compose, Material 3). It is not part of Phone Themes and
does not affect its build or over-the-air updates. Android 10 or newer.

## Build and test

JDK 17 and the Android SDK (platform 37.1) are needed.

    ./gradlew :app:testDebugUnitTest     # tests; also draws the screens into app/build/screens
    ./gradlew :app:lintDebug
    ./gradlew :app:assembleDebug         # an installable APK for trying out

## Layout

- `core/`   device data and arithmetic, no Android
- `data/`   the database (Room), the user's choices (DataStore)
- `domain/` sorting, rules, filters and reminder times; plain Kotlin, unit tested
- `system/` reads and changes the phone, listens for notifications, sets alarms
- `ui/`     screens and view models (Hilt)

## Permissions

| Permission | Why | Who grants it |
| --- | --- | --- |
| Notification access | keep a searchable history | the user, in Settings |
| Modify system settings | brightness, auto-rotate, screen timeout | the user, in Settings |
| Do Not Disturb access | Do Not Disturb, silent mode | the user, in Settings |
| Post notifications | reminders and rule alerts | the user, when asked |
| Exact alarms, run at start-up | reminders on time, set again after a restart | at install |
| Network, Wi-Fi state | only to show what is on | at install |

There is no internet permission, and nothing is backed up.

## Database

`notifications`, `rules`, `reminders` (schema in `app/schemas`). One-time codes, passwords and long card or
account numbers are removed before a row is written. The file sits in the app's private storage and is not
separately encrypted.

## What Android allows

| Control | How |
| --- | --- |
| Torch, volume, vibrate | switched here |
| Brightness, auto-rotate, screen timeout | switched here, after "Modify system settings" is allowed |
| Silent, Do Not Disturb | switched here, after access is allowed; on Android 15+ only the app's own mode can be switched off |
| Wi-Fi, Bluetooth, mobile data, airplane, hotspot, NFC, location, battery saver, dark mode | only opens the Settings page |

Other limits: Android 15+ hides one-time codes from this app. History starts when access is turned on.
Sorting by word lists will sometimes be wrong. No reminder can be guaranteed; phone makers may stop apps.

## Not done

- Not yet run on a phone or emulator.
- Tile sizes are two only; the dashboard cannot be freely dragged.
- No release signing key yet, so no installable release APK.
