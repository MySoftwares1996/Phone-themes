# Parked native changes

Patches here change native code, so they need a new APK (and change the runtime
fingerprint). They are NOT applied until the owner approves an APK build.
Apply with `git apply pending/<name>.patch`, then delete the file.

Parked now:
- `contact-calls.patch`: a contact's card reads only that person's calls (`getRecentCallsForAsync`), instead of
  the app reading up to 3000 calls and picking theirs out. Until it is in an APK, the card works as before.
- `app-icon.patch`: the app's own icon (option A, "Glass phone": a glass phone with four coloured tiles and a
  dock on a blue-to-purple gradient) in place of Expo's template icon, with Android's adaptive and themed
  (monochrome) layers.
- `status-row.patch`: the app's own status row over other apps:
  - built around the front camera's hole, as an iPhone's island is: the Live Alert capsule and the call pill are
    centred on the camera and tall enough to surround it, with their content on both sides of it, so the camera
    never cuts through the text (Android tells apps where the hole is);
  - also shown on the lock screen (network name in the time's place, no notification icons, the capsule shown but
    not tappable there);
  - an app's own Live Alert isn't repeated in the capsule while that app is open (a download while in Chrome).
- `tile-notes.patch`: the problem report always shows the launcher's own notes (each switch tap: found or not,
  what was tapped, what Android showed) ahead of the phone's log noise, which pushed them out before; and a
  switch tap waits up to 2.6 s (was 1.2 s) for Wi-Fi or Bluetooth to finish switching before calling it failed.

Applied for the next APK build (after 6ec0684a): switches in the control centre that tap Android's own
quick-settings tile (Wi-Fi, Bluetooth, Aeroplane mode, Location, Hotspot, Mobile data, Screen recording...) tap the
part of a split tile that flips the switch (ColorOS: the round icon, not the name with "›" that opens a pop-up),
keep Android's panel open as briefly as possible and close it surely (Back while a system window has the focus),
don't take the panel over while a tile is flipped, can flip Mobile data and the phone's own Screen recording, and
log one line per flip for the problem report.

In the APK 6ec0684a (built 16 Dec): Home, the Phone app and the control centre skip React Native's
strict "pausing an activity that is not the current activity" check instead of crashing (the crash of 16 Dec,
11:53 pm; MainActivity through `plugins/with-safe-pause.js`).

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
