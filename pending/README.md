# Native changes waiting for the next APK

Changes to native code alter the app's runtime fingerprint, so over-the-air
updates built with them would no longer reach the APK on the owner's phone.
They are kept here as patches until the owner approves the next APK build.
Then apply them (`git apply pending/<name>.patch`), delete the patch, and build.

- `hide-system-shade.patch`: while "Phone Themes top swipe" (the accessibility
  service) is on, Android's own notification shade / quick settings is closed
  the moment it opens anyway (a swipe the top strip missed, or a phone that
  handles the status bar itself) and the glass notification or control centre
  opens instead. The links at the bottom of each centre still open Android's
  panel on purpose. Not compiled yet (no Android SDK in the cloud session): the
  APK build is the first compile.
