# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

The last APK build applied: instant quick-setting
toggles, the Auto brightness switch, notification buttons and inline replies,
and the tighter takeover of Android's own panel.

- `app-shortcuts.patch` – the long-press menu on app icons lists the shortcuts an
  app publishes ("New message", "Take a selfie") and starts them. Needs this app
  to be the default home app. The menu itself (Open, App info) and the unread
  badges already work in JavaScript.
