# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Parked now: nothing.

Applied for the next APK build (after 6c4d5776): the steadier status-bar colour reading (was
`sampler-guard.patch`), app icons of new notifications on the status bar, Live Alerts gestures over other apps
(swipe left: next, swipe right: hide, hold: notification centre), a lighter Live Alerts read without pictures,
the list of connected sound outputs with Android's output switcher, and real widgets from other apps
(AppWidgetHost).

Not written (needs the owner first): call recording and decline-with-SMS (privacy, legal and cost questions), and
the iOS-style dialer redesign (needs a reference screenshot).
