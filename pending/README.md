# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Parked now:
- `light-notifications-and-strip-cache.patch`: the status row over other apps reads the notifications again only
  when one arrives or goes (not every 1-2 s), and the SIM bars at most every 5 s; badges and the status row's app
  icons read the notifications without pictures, avatars or buttons (`getNotificationsLight`). Less battery and
  smoother scrolling; nothing looks different.
- `report-android-log.patch`: `getRecentLogAsync`, the app's own recent warnings and errors from Android's log for
  Settings > Send report to Claude (the report works without it, minus that part).

In the installed APK (runtime 0a7c3df6): the steadier status-bar colour reading, app icons of new notifications on
the status bar, Live Alerts gestures over other apps, the list of sound outputs, and widgets from other apps.

In the APK b61d0ccb (built 13 Dec): switches in the control centre flipped behind a cover so Android's
panel is not seen (ColorOS tile finding, second page of tiles), crash guards with a "Last crash" report in
Settings, the "Run without battery limits" switch, and Live Alerts fixes (a put-away capsule stays away until it
ends and in every place, Android 16 Live Updates recognised by their flag, group summaries no longer counted
twice, and a running clock shown as 4:07 ticking each second instead of "0 min"), and the redesigned Phone
app: favourites, suggested people, recents with SIM 1/SIM 2, contacts with My card, keypad contact matching and
a SIM choice, the call screen in the caller's colour, Remind me on incoming calls, and the contact card with
favourite (needs WRITE_CONTACTS and READ_PHONE_NUMBERS).

Not written (needs the owner first): call recording and decline-with-SMS (privacy, legal and cost questions).
