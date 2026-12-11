# Native changes waiting for the next APK

Changes to native code alter the app's runtime fingerprint, so over-the-air
updates built with them would no longer reach the APK on the owner's phone.
They are kept here as patches until the owner approves the next APK build.
Then apply them (`git apply pending/<name>.patch`), delete the patch, and build.

- `clone-apps-native.patch`: lists cloned ("Dual apps") and work-profile apps
  with a "2" badge and opens them in their own profile (`launchProfileApp`).
  The JS side is already in place and does nothing until this is applied.
