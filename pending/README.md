# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Parked now: `safe-pause.patch` (fingerprint after applying: 6ec0684a). Stops the crash "Pausing an activity
that is not the current activity" (16 Dec, 11:53 pm): Home, the Phone app and the control centre share one
React Native engine, and Android can show Home before the Phone app has finished pausing. All three screens
now skip React Native's strict order check instead of crashing (MainActivity through `plugins/with-safe-pause.js`).

In the APK 7526f490 (built 16 Dec): the status row over other apps reads the notifications again
only when one arrives or goes and the SIM bars at most every 5 s; badges and the row's app icons read
notifications without pictures (`getNotificationsLight`); the app's own Android log in the problem report
(`getRecentLogAsync`); why the launcher last closed in the report (`getExitReasons`); and over other apps no
Live Alert for a progress bar that is finished or stopped moving.

In the APK b61d0ccb (built 13 Dec): switches in the control centre flipped behind a cover so Android's
panel is not seen (ColorOS tile finding, second page of tiles), crash guards with a "Last crash" report in
Settings, the "Run without battery limits" switch, and Live Alerts fixes (a put-away capsule stays away until it
ends and in every place, Android 16 Live Updates recognised by their flag, group summaries no longer counted
twice, and a running clock shown as 4:07 ticking each second instead of "0 min"), and the redesigned Phone
app: favourites, suggested people, recents with SIM 1/SIM 2, contacts with My card, keypad contact matching and
a SIM choice, the call screen in the caller's colour, Remind me on incoming calls, and the contact card with
favourite (needs WRITE_CONTACTS and READ_PHONE_NUMBERS).

Not written (needs the owner first): call recording and decline-with-SMS (privacy, legal and cost questions).
