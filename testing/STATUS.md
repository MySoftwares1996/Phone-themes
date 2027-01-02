# Tests: what is open, what has passed

**2 Jan, 11:32 AM** (India time). 404 of 457 tests have passed, 53 are open, and 6 of 6 points beside the list.

How each test is run: [PLAN.md](PLAN.md). The prompt for a new session: [CONTINUE.md](CONTINUE.md). Results are written down with `python3 testing/status.py set <number> pass "words"`, not by hand.

- Now: Nothing is running. On 2 January the owner had all open tests put here, to go on with them from another account
- Test version: the code of this branch as it stands; the test version of the session before is gone with it: build your own (PLAN.md, "Begin")
- APK and air update: newest APK: 1 January, 9:26 pm, https://github.com/MySoftwares1996/Phone-themes/actions/runs/53160908804/artifacts/18410821204 (not known whether the owner has installed it). Newest air update: 2 January, 8:37 am, for that APK only

## Next steps

1. Set up the virtual phone and build the test version: testing/PLAN.md, "Begin".
2. First what was mended on 1 January and no phone has seen yet: calls (`t_phone.py flight`, `t_phone.py overlist`), Split View (`t_rec.py setup split`), Control Center (`cc2.py mine`, `scan`, `record`, `volume`, with nothing running beside them), the clock’s editor (`t_new.py edit2`).
3. Then the other open tests, in the order of `pending/virtual-phone/queue-1.txt` and `queue-2.txt`.
4. Random use last (`stress.py`). Then tell the owner the result with the list, and ask before an air update or an APK if something was repaired.

## Open tests

🔁 tried, to be repeated · ⬜ never run · 🔵 running now · ❌ failed. All commands stand in `pending/virtual-phone/`.

### 1. Calls (1)

| | Test | Command | Last time |
|---|---|---|---|
| 🔁 A16 | Out of the pill again after the swipe | `t_phone.py flight` | Last time the call went into the pill, but after the swipe the second tap left the home screen in front. Mended since (the call page has a task of its own, in the APK of 1 Jan, 9:26 pm); not run with it yet. Also look: after "Close" there is what was there before the call |

### 2. Control Center (10)

| | Test | Command | Last time |
|---|---|---|---|
| 🔁 M4 | Button Dark mode | `cc2.py mine` | Pressed, but the phone did not change within 43 s. The test waits longer now. One phone alone |
| 🔁 M5 | Button Bluetooth | `cc2.py mine` | The virtual phone has no such switch: `tiles/` brings one. Not run with it yet. One phone alone |
| 🔁 M6 | Button Wi-Fi | `cc2.py mine` | On and off worked, but on the first way the page needed 64 s. Mended since (a question that a switch asks stays; a switch that never answers says so). One phone alone |
| 🔁 M7 | Button Mobile data | `cc2.py mine` | The virtual phone has no such switch: `tiles/` brings one. Not run with it yet. One phone alone |
| 🔁 M9 | Volume keys of the phone | `cc2.py volume` | The theme’s bar comes, but Android pressed the key again and again by itself and the sound ran down to nothing. Mended since (`VolumeKeys`, in the APK of 1 Jan, 9:26 pm); not run with it yet |
| 🔁 M15 | Button Scan QR | `cc2.py scan` | Google’s scanner does not answer on this phone. The camera opens then (mended 1 Jan); this phone needs an app that says it is a camera (the script sees to it) |
| 🔁 M17 | Screen record | `cc2.py record` | "Start recording?" was closed again by the theme. Mended since (`QuickTap`, in the APK of 1 Jan, 9:26 pm); not run with it yet |
| 🔁 M18 | Screen record is lit while it records | `cc2.py record` | As above |
| ⬜ M19 | A second tap ends the recording | `cc2.py record` | Never run |
| ⬜ M20 | Add a button and use it | `cc2.py edit` | Never run |

### 3. Recent apps and movements (5)

| | Test | Command | Last time |
|---|---|---|---|
| 🔁 Q13 | Two apps at once (Split View) | `t_rec.py setup split` | Android opened the second app as a whole. Mended since: the home screen asks for it now (`AppWindows.asked`, in the APK of 1 Jan, 9:26 pm); not run with it yet |
| ⬜ Q21 | An app opens out of its icon | `t_rec.py opening centres` | Never run on the newest version (passed on 30 Dec) |
| ⬜ Q22 | An app opens out of the App Library | `t_rec.py opening centres` | Never run on the newest version |
| ⬜ Q23 | Notification Center: comes in one piece | `t_rec.py opening centres` | Never run on the newest version (passed on 30 Dec) |
| ⬜ Q24 | Control Center: comes in one piece | `t_rec.py opening centres` | Never run on the newest version (passed on 30 Dec) |

### 4. Home screen and search (9)

| | Test | Command | Last time |
|---|---|---|---|
| 🔁 G1 | Bottom icon 1: Phone | `lib.py dock` | The slow phone took the tap for a touch and hold: the app’s menu came. Changed since |
| 🔁 G2 | Bottom icon 2: Messages | `lib.py dock` | As above |
| 🔁 G3 | Bottom icon 3: Browser | `lib.py dock` | As above |
| 🔁 G6 | The first result opens | `lib.py search` | Nothing had opened when the test looked |
| ⬜ G12 | Remove from home screen | `lib.py menu` | Never run |
| ⬜ G13 | Rest this app | `lib.py menu` | Never run |
| ⬜ G14 | Stop resting | `lib.py menu` | Never run |
| ⬜ G15 | A group of your own | `lib.py menu groups` | Never run |
| 🔁 G19 | Two taps lock the phone | `lib.py twice` | Did not lock, not known why: the two taps may have come too far apart on the slow phone. Needs Android’s own lock on: `locksettings set-disabled false` |

### 5. Widgets (4)

| | Test | Command | Last time |
|---|---|---|---|
| 🔁 H16 | Menu of a widget | `w1.py edit` | The menu was not open yet when the test looked |
| ⬜ H21 | Home screens change places | `w1.py edit` | Never run |
| 🔁 H23 | Photos widget: three photos chosen | `w1.py photos unhost` | "Adding your photos…" was still there when the test looked. It waits 110 s now. Needs the two galleries of `pillbox/` |
| 🔁 H24 | Photos widget: swipe to the next photo | `w1.py photos unhost` | As above |

### 6. App drawer and groups (4)

| | Test | Command | Last time |
|---|---|---|---|
| ⬜ I1 | All apps in one list, A to Z | `start.py list` | Never run |
| ⬜ I2 | An app opens out of the list | `start.py list` | Never run |
| ⬜ I3 | A group opens | `lib.py groups` | Never run |
| ⬜ I4 | A group gets a new name | `lib.py groups` | Never run |

### 7. Settings (5)

| | Test | Command | Last time |
|---|---|---|---|
| 🔁 B3 | Slider from Clear to Tinted | `t_new.py edit2` | The knob did not move in the test. The test now pulls at the knob itself: a tap does nothing there, by intention. Also look: the words of the status bar stay white over the dark editor (mended in the APK of 1 Jan, 9:26 pm) |
| ⬜ F14 | Rows on one screen | `start.py list` | Never run |
| 🔁 F19 | Darkness | `every.py y` | Last time 46 % → 73 % → 66 %: on the slow phone the way back stopped short of 46 % |
| 🔁 F49 | Frosted glass | `every.py y` | The test found no number beside the slider. It looks for it in another way since |
| 🔁 F50 | See-through | `every.py y` | As above |

### 8. Wallpapers (1)

| | Test | Command | Last time |
|---|---|---|---|
| 🔁 J1 | Every wallpaper can be chosen | `wall.py pictures` | 20 of 20 could be chosen; the test counted a switch below them as a picture. Changed since |

### 9. First start and Bank mode (3)

| | Test | Command | Last time |
|---|---|---|---|
| ⬜ D8 | Lock screen switched on out of Phone check | `start.py lockcheck` | Never run |
| ⬜ D9 | Bank mode: switches the service off | `start.py bank` | Never run. Needs the phone for itself: it switches the service off and on |
| ⬜ D10 | Bank mode off again: everything comes back | `start.py bank` | Never run |

### 10. Recorder like OPPO’s (3)

| | Test | Command | Last time |
|---|---|---|---|
| ⬜ K20 | Recorder that hides in the side bar, like OPPO’s: found and stopped | `t_side.py setup start record centre_stop clean` | Never run as a whole. `sidebar/` stands in for the recorder of a phone with ColorOS |
| ⬜ K21 | The same: Pause and Resume | `t_side.py setup start record centre_stop clean` | As above |
| ⬜ K22 | The same: stopped by the button in the Control Center | `t_side.py setup start record centre_stop clean` | As above |

### 11. Films on their side (2)

| | Test | Command | Last time |
|---|---|---|---|
| ⬜ S7 | An app whose film shrinks all the same is remembered | `t_land.py hint pause forget` | Never run. `films/` is the app with the film |
| ⬜ S8 | A film that only stops | `t_land.py hint pause forget` | Never run |

### 12. From 31 December (3)

| | Test | Command | Last time |
|---|---|---|---|
| ⬜ V3 | Auto brightness: dark room, day, sun, night | `t_dec.py swipe light` | Never run. The script tells the virtual phone how light it is |
| ⬜ V4 | Swipe right clears one notification of the small list | `t_dec.py swipe light` | Never run |
| ⬜ V6 | Both copies of one app side by side | `t_copy.py lean copy both clean` | Never passed: the phone was too slow for two copies. Split View has to work first. `clean` takes the second account away again |

### 13. Random use (3)

| | Test | Command | Last time |
|---|---|---|---|
| ⬜ U1 | Random taps and swipes on phone 1 | `stress.py 11 15` | Never run on the newest version. 15 minutes |
| ⬜ U2 | Random taps and swipes on phone 2 | `stress.py 22 15` | Never run on the newest version. 15 minutes; on the same phone if there is only one |
| ⬜ U3 | No crash in all tests | `all of them` | Passed when every script above ended with "crashes 0". Last of all |

### 14. Beside the list (6)

| | Test | Command | Last time |
|---|---|---|---|
| 🔁 Z1 | The black pill answers over the recent apps | `t_phone.py overlist` | A tap on it closed the list. Mended since (`RecentApps.beside`, in the APK of 1 Jan, 9:26 pm) |
| 🔁 Z2 | Wallpaper page: the heading "Lock and home screen" and the blur | `wall.py mended` | The heading lay half under the switch, "Blur on home screen" showed a black page for a moment. Mended since |
| 🔁 Z3 | A long list of choices says that it goes on | `every.py r` | Mended since (`choice.tsx`): the list ends in the middle of an answer and the one in use is in view |
| 🔁 Z4 | Switch "Fill the empty space" | `every.py r` | The test had looked on the wrong page: it is on iPhone status bar > Empty space |
| 🔁 Z5 | Widgets on very full home screens: small world clock, Music | `small.py` | Cut names and a cut button, mended since |
| 🔁 Z6 | Largest letters | `dark.py large` | One more look at the newest version |

## Passed: not to be run again

<details>
<summary>✅ The new APK of 1 January: 24 of 25</summary>

- ✅ A1 Phone app: Back leads home (1 Jan, 9:51 am)
- ✅ A2 Phone app: no black around it on the way (1 Jan, 9:51 am)
- ✅ A3 Messages: Back leads home (1 Jan, 9:52 am)
- ✅ A4 Messages: no black around it on the way (1 Jan, 9:52 am)
- ✅ A5 Back twice, quickly (1 Jan, 9:53 am)
- ✅ A6 Back and Home together (1 Jan, 9:54 am)
- ✅ A7 Back from the keypad stays in the Phone app (1 Jan, 12:49 pm)
- ✅ A8 Phone app with 1,500 calls and 500 people (1 Jan, 10:00 am)
- ✅ A9 A missed call stands there, though later calls of the same person came after it (1 Jan, 8:02 pm)
- ✅ A10 Scrolling far down the calls (1 Jan, 10:05 am)
- ✅ A11 Searching a person among 500 (1 Jan, 10:37 am)
- ✅ A12 A call missed just now is the first in Recents (1 Jan, 8:07 pm)
- ✅ A13 Call into the pill with Back (1 Jan, 8:53 pm)
- ✅ A14 Out of the pill again (1 Jan, 8:54 pm)
- ✅ A15 Call into the pill with a swipe (1 Jan, 8:55 pm)
- ✅ A17 Close after a call (1 Jan, 8:39 pm)
- ✅ A18 Hold A for @ (1 Jan, 10:47 am)
- ✅ A19 Hold N for ! (1 Jan, 10:47 am)
- ✅ A20 Hold M for ? (1 Jan, 10:47 am)
- ✅ A21 Hold D for ₹ (1 Jan, 10:47 am)
- ✅ A22 Hold Q for 1 (1 Jan, 10:48 am)
- ✅ A23 Hold D and slide for $, €, £ (1 Jan, 10:48 am)
- ✅ A24 Auto brightness in steady light (1 Jan, 5:11 am)
- ✅ A25 Screen record with OPPO’s recorder (1 Jan, 5:11 am)

</details>

<details>
<summary>✅ New in the app of 1 January: 29 of 30</summary>

- ✅ B1 Liquid Glass clock on the lock screen (1 Jan, 5:11 am)
- ✅ B2 Nothing says that the glass could not be drawn (1 Jan, 5:11 am)
- ✅ B4 Settings opened right after a start (1 Jan, 3:25 am)
- ✅ B5 Settings opened soon after a start (1 Jan, 3:27 am)
- ✅ B6 Settings opened a little later (1 Jan, 3:29 am)
- ✅ B7 An app with music goes home (1 Jan, 3:21 am)
- ✅ B8 A tap on its bar opens the app (1 Jan, 3:22 am)
- ✅ B9 Stopwatch of a clock app in the pill (1 Jan, 3:11 am)
- ✅ B10 Stopwatch stopped on its own page (1 Jan, 8:11 pm)
- ✅ B11 The same in the Notification Center (1 Jan, 3:13 am)
- ✅ B12 Focus button in the Control Center (1 Jan, 3:16 am)
- ✅ B13 Focus “Work” switches the silence on (1 Jan, 3:17 am)
- ✅ B14 Its page in Settings knows it (1 Jan, 3:18 am)
- ✅ B15 Focus off again (1 Jan, 3:18 am)
- ✅ B16 Page “About and updates” (1 Jan, 3:20 am)
- ✅ B17 Keyboard opens (1 Jan, 3:33 am)
- ✅ B18 Typing a word, letter by letter (1 Jan, 3:34 am)
- ✅ B19 Space (1 Jan, 3:34 am)
- ✅ B20 A typing mistake is mended (1 Jan, 8:17 pm)
- ✅ B21 Delete key (1 Jan, 3:35 am)
- ✅ B22 Numbers (1 Jan, 8:20 pm)
- ✅ B23 A message comes in (1 Jan, 3:57 am)
- ✅ B24 A tap opens the talk (1 Jan, 8:35 pm)
- ✅ B25 Answering it (1 Jan, 8:36 pm)
- ✅ B26 New pages: Focus (1 Jan, 7:54 am)
- ✅ B27 New pages: Screen time (1 Jan, 8:02 am)
- ✅ B28 New pages: Messages (1 Jan, 8:03 am)
- ✅ B29 New pages: Keyboard (1 Jan, 9:10 pm)
- ✅ B30 New pages: Charging (1 Jan, 8:13 am)

</details>

<details>
<summary>✅ Checks on the computer: 7 of 7</summary>

- ✅ C1 856 automatic tests of the app’s code (1 Jan, 4:35 am)
- ✅ C2 Type check of the whole code (1 Jan, 12:52 am)
- ✅ C3 Code rules (1 Jan, 12:52 am)
- ✅ C4 Every widget at every size (30 Dec, 9:20 pm)
- ✅ C5 The glass clock drawn with Android’s own graphics (1 Jan, 12:52 am)
- ✅ C6 The Android part can be built (1 Jan, 1:57 am)
- ✅ C7 An air update can be made out of it (1 Jan, 12:52 am)

</details>

<details>
<summary>✅ First start and permissions: 7 of 10</summary>

- ✅ D1 First start on a fresh phone (30 Dec, 6:35 pm)
- ✅ D2 Phone Themes becomes the home app (30 Dec, 6:36 pm)
- ✅ D3 Service for swipes and lock screen (30 Dec, 6:39 pm)
- ✅ D4 Permission for the location (30 Dec, 6:41 pm)
- ✅ D5 Permission for the calendar (30 Dec, 6:42 pm)
- ✅ D6 Permission for notifications and music (30 Dec, 6:43 pm)
- ✅ D7 Battery without limits (1 Jan, 7:56 pm)

</details>

<details>
<summary>✅ Every page of Settings opens, from top to foot: 30 of 30</summary>

- ✅ E1 Settings, first page (30 Dec, 7:17 pm)
- ✅ E2 Wallpaper (30 Dec, 6:46 pm)
- ✅ E3 Themes (30 Dec, 6:47 pm)
- ✅ E4 Movement and touch (1 Jan, 9:04 pm)
- ✅ E5 Home screen (1 Jan, 9:05 pm)
- ✅ E6 Bottom icons
- ✅ E7 First icon: choosing the app (30 Dec, 6:51 pm)
- ✅ E8 App drawer (30 Dec, 7:27 pm)
- ✅ E9 Hidden apps (30 Dec, 6:54 pm)
- ✅ E10 Recent apps (30 Dec, 6:55 pm)
- ✅ E11 Work screen (30 Dec, 7:28 pm)
- ✅ E12 Widgets (30 Dec, 11:48 pm)
- ✅ E13 iPhone status bar (1 Jan, 9:06 pm)
- ✅ E14 Black pill (30 Dec, 7:14 pm)
- ✅ E15 Apps in the pill (30 Dec, 8:37 pm)
- ✅ E16 Lock screen (30 Dec, 7:06 pm)
- ✅ E17 Lock screen: Notifications (30 Dec, 8:38 pm)
- ✅ E18 Emergency card (30 Dec, 7:11 pm)
- ✅ E19 Notification Center (1 Jan, 7:53 am)
- ✅ E20 Hide message words (30 Dec, 7:13 pm)
- ✅ E21 Blocked apps (30 Dec, 7:14 pm)
- ✅ E22 Notification history (30 Dec, 7:15 pm)
- ✅ E23 Reminders (30 Dec, 7:17 pm)
- ✅ E24 Control Center (30 Dec, 8:40 pm)
- ✅ E25 Control Center: Buttons (30 Dec, 7:20 pm)
- ✅ E26 Phone calls (30 Dec, 7:21 pm)
- ✅ E27 Charging (1 Jan, 8:13 am)
- ✅ E28 Phone check (30 Dec, 7:24 pm)
- ✅ E29 Save and restore (30 Dec, 7:24 pm)
- ✅ E30 About and updates (30 Dec, 7:25 pm)

</details>

<details>
<summary>✅ Every choice and switch in Settings: 52 of 56</summary>

- ✅ F1 Light or dark (1 Jan, 8:05 am)
- ✅ F2 Movement (30 Dec, 7:18 pm)
- ✅ F3 Apps open (30 Dec, 7:19 pm)
- ✅ F4 Vibration (1 Jan, 8:07 am)
- ✅ F5 Highest screen speed (30 Dec, 7:20 pm)
- ✅ F6 Icon shape (30 Dec, 7:21 pm)
- ✅ F7 Icon size (30 Dec, 7:22 pm)
- ✅ F8 Icon colour (30 Dec, 7:23 pm)
- ✅ F9 Font (30 Dec, 7:24 pm)
- ✅ F10 Search bar (30 Dec, 7:25 pm)
- ✅ F11 Double tap to lock (30 Dec, 7:25 pm)
- ✅ F12 Layout (30 Dec, 7:26 pm)
- ✅ F13 Apps in a row (30 Dec, 7:26 pm)
- ✅ F15 Suggested apps (30 Dec, 7:27 pm)
- ✅ F16 App drawer (30 Dec, 7:27 pm)
- ✅ F17 Work screen (30 Dec, 7:28 pm)
- ✅ F18 Widget style (30 Dec, 7:29 pm)
- ✅ F20 Background (30 Dec, 7:04 pm)
- ✅ F21 Battery percentage (30 Dec, 7:05 pm)
- ✅ F22 Battery size (30 Dec, 7:06 pm)
- ✅ F23 Notification icons (30 Dec, 7:08 pm)
- ✅ F24 Size (1 Jan, 8:06 am)
- ✅ F25 Height (30 Dec, 7:09 pm)
- ✅ F26 Internet speed (30 Dec, 7:09 pm)
- ✅ F27 Second SIM (30 Dec, 7:10 pm)
- ✅ F28 Show the pill (30 Dec, 7:10 pm)
- ✅ F29 Length (30 Dec, 7:11 pm)
- ✅ F30 Light edge (30 Dec, 7:12 pm)
- ✅ F31 A tap opens (30 Dec, 7:12 pm)
- ✅ F32 Music (30 Dec, 7:13 pm)
- ✅ F33 Phone calls (30 Dec, 7:13 pm)
- ✅ F34 Timers and recordings (30 Dec, 7:13 pm)
- ✅ F35 Downloads (30 Dec, 7:14 pm)
- ✅ F36 Directions (30 Dec, 7:14 pm)
- ✅ F37 Food, cabs and scores (30 Dec, 7:14 pm)
- ✅ F38 Darker at night (30 Dec, 7:05 pm)
- ✅ F39 Night clock (30 Dec, 7:06 pm)
- ✅ F40 Before unlocking (30 Dec, 7:08 pm)
- ✅ F41 Show them (30 Dec, 7:09 pm)
- ✅ F42 Darker cards (30 Dec, 8:38 pm)
- ✅ F43 Large album cover (30 Dec, 7:09 pm)
- ✅ F44 Music player (30 Dec, 7:10 pm)
- ✅ F45 Notification Center (30 Dec, 7:12 pm)
- ✅ F46 In every app (30 Dec, 7:12 pm)
- ✅ F47 Group by app (30 Dec, 7:12 pm)
- ✅ F48 Blur behind it (30 Dec, 7:18 pm)
- ✅ F51 Volume keys (30 Dec, 8:39 pm)
- ✅ F52 Control Center (30 Dec, 7:19 pm)
- ✅ F53 Built-in phone app (30 Dec, 7:21 pm)
- ✅ F54 Ask before calling (30 Dec, 7:21 pm)
- ✅ F55 Charging animation (30 Dec, 7:22 pm)
- ✅ F56 Remind me at 80% (30 Dec, 7:23 pm)

</details>

<details>
<summary>✅ Home screen, dock and search: 11 of 20</summary>

- ✅ G4 Bottom icon 4: Camera (31 Dec, 6:39 am)
- ✅ G5 Search finds an app (31 Dec, 5:37 am)
- ✅ G7 Search works out a sum (31 Dec, 5:39 am)
- ✅ G8 Back leaves the search (31 Dec, 5:41 am)
- ✅ G9 Search lies on frosted glass (31 Dec, 6:47 am)
- ✅ G10 Menu of an app has every row (31 Dec, 5:43 am)
- ✅ G11 Add to home screen (31 Dec, 5:44 am)
- ✅ G16 App info (1 Jan, 6:16 pm)
- ✅ G17 Double tap to lock: switched on (31 Dec, 6:05 am)
- ✅ G18 One tap alone does nothing (31 Dec, 1:59 am)
- ✅ G20 Switched off, two taps do nothing (31 Dec, 2:00 am)

</details>

<details>
<summary>✅ Widgets: 30 of 34</summary>

- ✅ H1 Clock (30 Dec, 7:33 pm)
- ✅ H2 Photos (30 Dec, 7:58 pm)
- ✅ H3 Notes (30 Dec, 8:01 pm)
- ✅ H4 Weight tracker (30 Dec, 8:03 pm)
- ✅ H5 App (30 Dec, 8:06 pm)
- ✅ H6 World clock (30 Dec, 8:07 pm)
- ✅ H7 Favourites (30 Dec, 8:08 pm)
- ✅ H8 Recent calls (30 Dec, 8:10 pm)
- ✅ H9 Countdown (30 Dec, 8:11 pm)
- ✅ H10 Steps (30 Dec, 8:12 pm)
- ✅ H11 Weather (30 Dec, 8:13 pm)
- ✅ H12 Calendar (30 Dec, 8:14 pm)
- ✅ H13 Music (30 Dec, 8:16 pm)
- ✅ H14 Battery (30 Dec, 8:17 pm)
- ✅ H15 Suggested apps (30 Dec, 8:18 pm)
- ✅ H17 Made larger and smaller (30 Dec, 8:36 pm)
- ✅ H18 Moved to another place (30 Dec, 7:37 pm)
- ✅ H19 Taken away (30 Dec, 7:37 pm)
- ✅ H20 Undo brings it back (30 Dec, 7:37 pm)
- ✅ H22 Cancel puts everything back (1 Jan, 3:26 pm)
- ✅ H25 Photos widget: take one photo out (30 Dec, 9:02 pm)
- ✅ H26 Photos widget: the photo is on the home screen (30 Dec, 9:02 pm)
- ✅ H27 Apps with their own widgets are listed (30 Dec, 8:39 pm)
- ✅ H28 Their widgets are shown with pictures (30 Dec, 8:40 pm)
- ✅ H29 A widget of another app on the home screen (30 Dec, 8:40 pm)
- ✅ H30 Home button: back to the first home screen (30 Dec, 8:27 pm)
- ✅ H31 Home button while widgets are moved (30 Dec, 8:28 pm)
- ✅ H32 Home button right after Done (30 Dec, 8:30 pm)
- ✅ H33 Small weather widget: “Try again” is whole (30 Dec, 8:34 pm)
- ✅ H34 Home button closes the open card of a widget (31 Dec, 6:50 am)

</details>

<details>
<summary>✅ App drawer, groups and hidden apps: 10 of 14</summary>

- ✅ I5 An app is hidden (31 Dec, 5:50 am)
- ✅ I6 Hidden folder is locked (31 Dec, 5:52 am)
- ✅ I7 It asks for the phone’s lock (31 Dec, 5:52 am)
- ✅ I8 It stays shut without the PIN (31 Dec, 5:53 am)
- ✅ I9 It opens with the PIN (31 Dec, 5:53 am)
- ✅ I10 A hidden app opens out of it (31 Dec, 5:54 am)
- ✅ I11 Search does not find a hidden app (31 Dec, 5:55 am)
- ✅ I12 Hidden folder can be switched off (31 Dec, 5:57 am)
- ✅ I13 Off: no folder in the drawer (31 Dec, 5:59 am)
- ✅ I14 App shown again (31 Dec, 6:04 am)

</details>

<details>
<summary>✅ Wallpapers and your own photos: 21 of 22</summary>

- ✅ J2 Home and lock screen each their own (30 Dec, 9:11 pm)
- ✅ J3 Own photo: asks which gallery (1 Jan, 8:38 pm)
- ✅ J4 Move and zoom fills the whole screen (1 Jan, 8:39 pm)
- ✅ J5 The finger moves the photo (1 Jan, 8:39 pm)
- ✅ J6 The button makes it larger (1 Jan, 8:40 pm)
- ✅ J7 Blur (1 Jan, 8:40 pm)
- ✅ J8 The photo is on the home screen (1 Jan, 8:40 pm)
- ✅ J9 Gallery closed without a choice (30 Dec, 9:18 pm)
- ✅ J10 A broken photo (30 Dec, 9:20 pm)
- ✅ J11 Back out of move and zoom (30 Dec, 9:23 pm)
- ✅ J12 A photo for the home screen only (30 Dec, 9:26 pm)
- ✅ J13 Several wallpapers: three photos at once (1 Jan, 8:44 pm)
- ✅ J14 Several: add a wallpaper to them (1 Jan, 8:45 pm)
- ✅ J15 Several: take it out again (1 Jan, 8:45 pm)
- ✅ J16 Several: how often they change (30 Dec, 9:29 pm)
- ✅ J17 Back to one wallpaper (30 Dec, 9:30 pm)
- ✅ J18 Festival looks (30 Dec, 9:32 pm)
- ✅ J19 Also the phone’s wallpaper (30 Dec, 9:32 pm)
- ✅ J20 All five themes (30 Dec, 9:33 pm)
- ✅ J21 Save my things into a file (1 Jan, 8:48 pm)
- ✅ J22 Restore from the file (1 Jan, 9:00 pm)

</details>

<details>
<summary>✅ Black pill: 21 of 24</summary>

- ✅ K1 Timer: pill stays small by itself (30 Dec, 7:30 pm)
- ✅ K2 Timer: a tap opens the large one (30 Dec, 7:30 pm)
- ✅ K3 Music: pill stays small by itself (30 Dec, 7:31 pm)
- ✅ K4 Music: a tap opens the large one (30 Dec, 7:31 pm)
- ✅ K5 Phone call: pill stays small by itself (30 Dec, 7:31 pm)
- ✅ K6 Phone call: a tap opens the large one (30 Dec, 7:31 pm)
- ✅ K7 Download: pill stays small by itself (30 Dec, 7:31 pm)
- ✅ K8 Download: a tap opens the large one (30 Dec, 7:31 pm)
- ✅ K9 Recording: pill stays small by itself (30 Dec, 7:32 pm)
- ✅ K10 Recording: a tap opens the large one (30 Dec, 7:32 pm)
- ✅ K11 Directions: pill stays small by itself (30 Dec, 7:32 pm)
- ✅ K12 Directions: a tap opens the large one (30 Dec, 7:32 pm)
- ✅ K13 Food order: pill stays small by itself (30 Dec, 7:32 pm)
- ✅ K14 Food order: a tap opens the large one (30 Dec, 7:32 pm)
- ✅ K15 Screen recorder: pill stays small (30 Dec, 11:56 pm)
- ✅ K16 Screen recorder: Pause (30 Dec, 11:57 pm)
- ✅ K17 Screen recorder: Resume (30 Dec, 11:57 pm)
- ✅ K18 Screen recorder: Stop (30 Dec, 11:57 pm)
- ✅ K19 Screen recorder: pill is empty after it (30 Dec, 11:58 pm)
- ✅ K23 Large one in a call: the phone’s own bar stays away (30 Dec, 8:27 pm)
- ✅ K24 Large one under a banner: the phone’s own bar stays away (30 Dec, 8:28 pm)

</details>

<details>
<summary>✅ Words of the status bar: 3 of 3</summary>

- ✅ L1 On the home screen (30 Dec, 8:54 pm)
- ✅ L2 On the light page “Widgets” (30 Dec, 8:57 pm)
- ✅ L3 In Settings (30 Dec, 8:58 pm)

</details>

<details>
<summary>✅ Control Center: 13 of 23</summary>

- ✅ M1 Swipe down on the right opens it (30 Dec, 7:33 pm)
- ✅ M2 Button Do not disturb (30 Dec, 7:34 pm)
- ✅ M3 Button Auto rotate (30 Dec, 8:07 pm)
- ✅ M8 Button Flight mode (1 Jan, 7:18 pm)
- ✅ M10 Brightness (30 Dec, 8:11 pm)
- ✅ M11 Volume (30 Dec, 8:11 pm)
- ✅ M12 Button Calculator (1 Jan, 7:00 pm)
- ✅ M13 Button Camera (1 Jan, 7:09 pm)
- ✅ M14 Button Torch (1 Jan, 7:04 pm)
- ✅ M16 Button Cast (1 Jan, 7:05 pm)
- ✅ M21 Editor: “−” takes out the right button (30 Dec, 8:23 pm)
- ✅ M22 Editor: “+” puts a button on (30 Dec, 8:25 pm)
- ✅ M23 A missing app: the app says which one (30 Dec, 8:34 pm)

</details>

<details>
<summary>✅ Notification Center: 16 of 16</summary>

- ✅ N1 Swipe down on the left opens it (30 Dec, 8:12 pm)
- ✅ N2 A group shows all of them (30 Dec, 8:13 pm)
- ✅ N3 Swipe to the right clears one (30 Dec, 8:13 pm)
- ✅ N4 Clear all (30 Dec, 8:14 pm)
- ✅ N5 Hide message words (30 Dec, 9:11 pm)
- ✅ N6 Block an app (30 Dec, 9:12 pm)
- ✅ N7 Let it in again (1 Jan, 7:57 pm)
- ✅ N8 Notification history keeps what came (30 Dec, 8:43 pm)
- ✅ N9 Codes are hidden in the history (30 Dec, 8:43 pm)
- ✅ N10 Search in the history (30 Dec, 8:45 pm)
- ✅ N11 History: keep for (30 Dec, 8:49 pm)
- ✅ N12 Rule: saved (30 Dec, 9:07 pm)
- ✅ N13 Rule: deleted (30 Dec, 9:18 pm)
- ✅ N14 Reminder: saved (30 Dec, 9:21 pm)
- ✅ N15 Reminder: ticked as done (30 Dec, 9:21 pm)
- ✅ N16 Reminder: deleted (30 Dec, 9:21 pm)

</details>

<details>
<summary>✅ Lock screen: 24 of 24</summary>

- ✅ O1 Lock screen switched on (1 Jan, 2:49 pm)
- ✅ O2 Waking the phone shows it (1 Jan, 2:51 pm)
- ✅ O3 Notifications stand on it (1 Jan, 2:51 pm)
- ✅ O4 Swipe up opens the phone (1 Jan, 2:29 pm)
- ✅ O5 Over an open app, with a PIN (1 Jan, 3:20 pm)
- ✅ O6 A wrong PIN does not open (1 Jan, 3:21 pm)
- ✅ O7 The right PIN goes back to the app (1 Jan, 3:21 pm)
- ✅ O8 Off for 0.2 seconds, then on (31 Dec, 12:20 am)
- ✅ O9 Off for 0.9 seconds, then on (31 Dec, 12:22 am)
- ✅ O10 Off for 2.5 seconds, then on (31 Dec, 12:23 am)
- ✅ O11 Off for 7 seconds, then on (31 Dec, 12:24 am)
- ✅ O12 Music on the lock screen (1 Jan, 3:05 pm)
- ✅ O13 Music: Pause (1 Jan, 3:05 pm)
- ✅ O14 Music: Next (1 Jan, 3:05 pm)
- ✅ O15 Emergency card (1 Jan, 3:03 pm)
- ✅ O16 Editor: clock (1 Jan, 3:06 pm)
- ✅ O17 Editor: wallpaper (1 Jan, 3:10 pm)
- ✅ O18 Editor: widgets (1 Jan, 3:14 pm)
- ✅ O19 Editor: the two buttons (1 Jan, 3:15 pm)
- ✅ O20 Editor: Cancel puts everything back (1 Jan, 3:26 pm)
- ✅ O21 A second lock screen (1 Jan, 3:18 pm)
- ✅ O22 Own photo on the lock screen (1 Jan, 3:19 pm)
- ✅ O23 Move and zoom there too (1 Jan, 3:20 pm)
- ✅ O24 The photo is behind the clock (1 Jan, 3:22 pm)

</details>

<details>
<summary>✅ Phone and calls: 18 of 18</summary>

- ✅ P1 Phone app: Favourites (1 Jan, 4:50 pm)
- ✅ P2 Phone app: Recents (1 Jan, 4:51 pm)
- ✅ P3 Phone app: Contacts (1 Jan, 4:52 pm)
- ✅ P4 Phone app: Keypad (1 Jan, 4:52 pm)
- ✅ P5 A new contact (31 Dec, 12:50 am)
- ✅ P6 A call comes in and is answered (1 Jan, 4:50 pm)
- ✅ P7 Keypad during a call (1 Jan, 7:59 pm)
- ✅ P8 Back to the call out of the pill (1 Jan, 8:02 pm)
- ✅ P9 End (1 Jan, 8:06 pm)
- ✅ P10 Decline (1 Jan, 4:13 pm)
- ✅ P11 A call over the lock screen (1 Jan, 6:03 pm)
- ✅ P12 Answered while locked (1 Jan, 6:07 pm)
- ✅ P13 After it the lock screen is there again (1 Jan, 6:09 pm)
- ✅ P14 Missed call (1 Jan, 2:05 pm)
- ✅ P15 Calling a number (1 Jan, 2:07 pm)
- ✅ P16 The calls stand in Recents (1 Jan, 2:10 pm)
- ✅ P17 Alarm rings: its card opens by itself (1 Jan, 4:55 pm)
- ✅ P18 Alarm in the Notification Center (1 Jan, 4:56 pm)

</details>

<details>
<summary>✅ Recent apps and movements: 19 of 24</summary>

- ✅ Q1 Recent apps from the home screen (1 Jan, 5:57 pm)
- ✅ Q2 A second time, at once (1 Jan, 5:19 pm)
- ✅ Q3 Recent apps out of an app (1 Jan, 6:28 pm)
- ✅ Q4 A card opens its app (1 Jan, 6:28 pm)
- ✅ Q5 Card swiped up: the app is closed (1 Jan, 6:13 pm)
- ✅ Q6 Card pulled down: the app is locked (1 Jan, 6:13 pm)
- ✅ Q7 A locked app is not closed by mistake (1 Jan, 6:13 pm)
- ✅ Q8 Close all (1 Jan, 5:36 pm)
- ✅ Q9 Close all leaves the locked apps (1 Jan, 6:04 pm)
- ✅ Q10 Menu of a card: hide its content (1 Jan, 6:15 pm)
- ✅ Q11 Menu of a card: App info (1 Jan, 6:16 pm)
- ✅ Q12 Menu of a card: Manage (1 Jan, 6:17 pm)
- ✅ Q14 Back leaves the list (1 Jan, 5:32 pm)
- ✅ Q15 Home leaves the list (1 Jan, 5:33 pm)
- ✅ Q16 A tap beside the cards leaves it (1 Jan, 5:34 pm)
- ✅ Q17 Search opens and closes (1 Jan, 6:43 pm)
- ✅ Q18 Menu of an app opens and closes (1 Jan, 6:44 pm)
- ✅ Q19 Settings opens and closes (1 Jan, 6:44 pm)
- ✅ Q20 A group opens and closes (1 Jan, 7:14 pm)

</details>

<details>
<summary>✅ Recent apps: never the phone’s own list: 53 of 53</summary>

- ✅ R1 A phone that takes the swipe for itself, like OPPO: from the home screen (1 Jan, 8:48 am)
- ✅ R2 A phone that takes the swipe for itself, like OPPO: a second time, at once (1 Jan, 8:49 am)
- ✅ R3 A phone that takes the swipe for itself, like OPPO: a quick flick only goes home (1 Jan, 8:50 am)
- ✅ R4 A phone that takes the swipe for itself, like OPPO: out of an app (1 Jan, 8:35 am)
- ✅ R5 A phone that takes the swipe for itself, like OPPO: a card opens its app (1 Jan, 8:36 am)
- ✅ R6 A phone that takes the swipe for itself, like OPPO: out of that app again, at once (1 Jan, 8:39 am)
- ✅ R7 A phone that takes the swipe for itself, like OPPO: a quick flick out of an app goes home (1 Jan, 8:42 am)
- ✅ R8 A phone that takes the swipe for itself, like OPPO: out of another app (1 Jan, 8:46 am)
- ✅ R9 A phone that takes the swipe for itself, like OPPO: by the key, home screen (1 Jan, 8:59 am)
- ✅ R10 A phone that takes the swipe for itself, like OPPO: by the key, in an app (1 Jan, 9:00 am)
- ✅ R11 The same, and the theme can’t feel the finger at all: from the home screen (1 Jan, 8:29 am)
- ✅ R12 The same, and the theme can’t feel the finger at all: a second time, at once (1 Jan, 8:31 am)
- ✅ R13 The same, and the theme can’t feel the finger at all: a quick flick only goes home (1 Jan, 8:32 am)
- ✅ R14 The same, and the theme can’t feel the finger at all: out of an app (1 Jan, 7:39 pm)
- ✅ R15 The same, and the theme can’t feel the finger at all: a card opens its app (1 Jan, 7:40 pm)
- ✅ R16 The same, and the theme can’t feel the finger at all: out of that app again, at once (1 Jan, 7:40 pm)
- ✅ R17 The same, and the theme can’t feel the finger at all: a quick flick out of an app goes home (1 Jan, 7:41 pm)
- ✅ R18 The same, and the theme can’t feel the finger at all: out of another app (1 Jan, 7:43 pm)
- ✅ R19 The same, and the theme can’t feel the finger at all: by the key, home screen (1 Jan, 8:33 am)
- ✅ R20 The same, and the theme can’t feel the finger at all: by the key, in an app (1 Jan, 8:34 am)
- ✅ R21 The same, and the phone doesn’t even say so: from the home screen (1 Jan, 7:17 pm)
- ✅ R22 The same, and the phone doesn’t even say so: a second time, at once (1 Jan, 7:18 pm)
- ✅ R23 The same, and the phone doesn’t even say so: a quick flick only goes home (1 Jan, 7:19 pm)
- ✅ R24 The same, and the phone doesn’t even say so: out of an app (1 Jan, 10:52 am)
- ✅ R25 The same, and the phone doesn’t even say so: a card opens its app (1 Jan, 10:52 am)
- ✅ R26 The same, and the phone doesn’t even say so: out of that app again, at once (1 Jan, 10:53 am)
- ✅ R27 The same, and the phone doesn’t even say so: a quick flick out of an app goes home (1 Jan, 10:54 am)
- ✅ R28 The same, and the phone doesn’t even say so: out of another app (1 Jan, 10:56 am)
- ✅ R29 The same, and the phone doesn’t even say so: by the key, home screen (1 Jan, 7:27 pm)
- ✅ R30 The same, and the phone doesn’t even say so: by the key, in an app (1 Jan, 7:28 pm)
- ✅ R31 The same on Android 11 to 13: from the home screen (1 Jan, 8:43 am)
- ✅ R32 The same on Android 11 to 13: a second time, at once (1 Jan, 8:45 am)
- ✅ R33 The same on Android 11 to 13: a quick flick only goes home (1 Jan, 8:46 am)
- ✅ R34 The same on Android 11 to 13: out of an app (1 Jan, 7:47 pm)
- ✅ R35 The same on Android 11 to 13: a card opens its app (1 Jan, 7:47 pm)
- ✅ R36 The same on Android 11 to 13: out of that app again, at once (1 Jan, 7:48 pm)
- ✅ R37 The same on Android 11 to 13: a quick flick out of an app goes home (1 Jan, 7:50 pm)
- ✅ R38 The same on Android 11 to 13: out of another app (1 Jan, 7:51 pm)
- ✅ R39 The same on Android 11 to 13: by the key, home screen (1 Jan, 8:47 am)
- ✅ R40 The same on Android 11 to 13: by the key, in an app (1 Jan, 8:48 am)
- ✅ R41 A card tapped as soon as it shows (1 Jan, 1:32 pm)
- ✅ R42 Close all just after opening (1 Jan, 1:38 pm)
- ✅ R43 Out of the Notification Center (1 Jan, 9:50 am)
- ✅ R44 Out of the Control Center (1 Jan, 9:51 am)
- ✅ R45 With the phone on its side (1 Jan, 9:23 am)
- ✅ R46 With a small film on the home screen (1 Jan, 9:26 am)
- ✅ R47 Out of a film on its side (1 Jan, 9:33 am)
- ✅ R48 With three buttons: the square one, home screen (1 Jan, 7:33 pm)
- ✅ R49 With three buttons: the square one, in an app (1 Jan, 7:34 pm)
- ✅ R50 With three buttons: once more shuts it (1 Jan, 7:35 pm)
- ✅ R51 The app you just left is the first card (1 Jan, 1:15 pm)
- ✅ R52 The same, a moment after that app opened (1 Jan, 1:19 pm)
- ✅ R53 An app you closed does not come back as the first card (1 Jan, 9:04 am)

</details>

<details>
<summary>✅ Films on their side: 6 of 8</summary>

- ✅ S1 Swipe down on the left (31 Dec, 1:31 am)
- ✅ S2 Swipe down in the middle (31 Dec, 1:33 am)
- ✅ S3 Swipe down right of the middle (31 Dec, 1:35 am)
- ✅ S4 Swipe down on the right (31 Dec, 1:36 am)
- ✅ S5 Once more on the left (31 Dec, 1:38 am)
- ✅ S6 Closed again: the film is there as before (31 Dec, 1:39 am)

</details>

<details>
<summary>✅ Dark look, large letters, restart: 7 of 7</summary>

- ✅ T1 Every page of Settings in dark (31 Dec, 2:06 am)
- ✅ T2 Home, drawer and centres in dark (31 Dec, 2:13 am)
- ✅ T3 Android’s largest letters (31 Dec, 2:16 am)
- ✅ T4 Restart: the service is still on (1 Jan, 6:19 pm)
- ✅ T5 Restart: status bar comes by itself (1 Jan, 6:19 pm)
- ✅ T6 Restart: settings and widgets as before (31 Dec, 1:00 am)
- ✅ T7 Restart: lock screen works (1 Jan, 6:25 pm)

</details>

<details>
<summary>✅ From 31 December: 3 of 6</summary>

- ✅ V1 DND, Clear and Camera in one row (1 Jan, 8:12 pm)
- ✅ V2 New clocks and dates (1 Jan, 3:06 pm)
- ✅ V5 Internet speed on the battery side (1 Jan, 5:12 am)

</details>
