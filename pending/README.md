# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

- `notification-listener-reliability.patch` – notification centre misses
  notifications: the listener silently unbinds on some phones (now re-bound),
  a lone "group summary" was hidden, and notifications that only carry
  inbox/messaging lines or a sub text were dropped.
