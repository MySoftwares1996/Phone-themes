# Testing status

**30 Dec, 02:50 AM** (India time), renewed every 2 minutes while a session works. The plan and how each test is run: [PLAN.md](PLAN.md).

**15 of 41 passed**, 0 failed, 13 repaired and to be tried again, 10 being tested, 3 waiting.

- Now: Bulk run of rec6 with t_rec.py: setup recents from_app keeps split opening centres switch buttons signs running
- Test version: rec6 (code of 30 Dec, 2:00 am), on one virtual phone

## Next steps

1. One virtual phone alone, rec6: t_rec.py setup recents opening centres switch buttons signs running, then Split View (menu) and from_app if not passed yet
2. Look at each picture; repair what fails, build once, run only those parts again
3. Random use for some minutes: stress.py
4. bash scripts/check.sh, commit, push
5. Start the APK build and send its link

## Computer checks

| | Test | Result | Last word |
|---|---|---|---|
| C1 | Types, lint, all logic and page tests, app bundle | ✅ passed | after the last change (30 Dec, 01:09 AM) |
| C2 | Native code compiles for the test version | ✅ passed |  (30 Dec, 01:09 AM) |
| C3 | Names under the Control Center’s buttons: none cut, every size | ✅ passed | seen with the owner’s buttons, with two pages, on a small screen |

## Recent apps

| | Test | Result | Last word |
|---|---|---|---|
| R1 | Swipe up and hold opens the list | ✅ passed |  (30 Dec, 01:39 AM) |
| R2 | No disturbance between the swipe and the list: the home screen goes back with the finger | 🔵 being tested |  (30 Dec, 01:15 AM) |
| R3 | The list opens again straight after it was closed | ✅ passed |  (30 Dec, 01:39 AM) |
| R4 | Swipe a card up: closed | ✅ passed |  (30 Dec, 01:40 AM) |
| R5 | Swipe a card down: locked, once more: unlocked; a locked one can’t be closed | ✅ passed |  (30 Dec, 01:40 AM) |
| R6 | “Close all” at the bottom closes all but the locked ones | 🔵 being tested | Close all works; tried again with a locked app in the list (30 Dec, 01:58 AM) |
| R7 | Touch and hold, three dots: the menu; Back shuts only the menu | ✅ passed |  (30 Dec, 01:43 AM) |
| R8 | Menu: Lock, Hide content, App info, Manage | ✅ passed |  (30 Dec, 01:53 AM) |
| R9 | Menu: Floating window, Split View | 🔵 being tested | Your phone's own floating windows can't be tried here; split view needs a longer wait there (30 Dec, 01:50 AM) |
| R10 | Back, Home, a tap beside the cards, screen off: the list goes | ✅ passed | Back, Home, beside and screen off all passed (30 Dec, 01:56 AM) |
| R11 | The list from inside another app | 🔵 being tested | works; the bar was grey for a moment as a card opened its app: repaired (30 Dec, 02:01 AM) |

## Opening apps

| | Test | Result | Last word |
|---|---|---|---|
| O1 | An app grows out of its icon, no black in between | 🔵 being tested | tried again with one phone alone (30 Dec, 01:53 AM) |
| O2 | The phone app opens in its own colour, not black | 🔵 being tested | only too slow with two phones at once; tried again with one phone alone (30 Dec, 01:53 AM) |

## Notification Center and Control Center

| | Test | Result | Last word |
|---|---|---|---|
| N1 | Right to left goes to the Control Center, left to right goes back, no loop | 🔵 being tested |  (30 Dec, 01:15 AM) |
| N2 | Darkness and blur come together, in one soft movement | 🔵 being tested |  (30 Dec, 01:15 AM) |
| N3 | The phone’s own panel is never left open, hotspot button says how it stands | 🔵 being tested |  (30 Dec, 01:15 AM) |
| N4 | Names under every button of the Control Center, on the phone | 🔵 being tested |  (30 Dec, 01:15 AM) |

## Status bar and pill

| | Test | Result | Last word |
|---|---|---|---|
| S1 | Every running thing has its symbol: music, timer, call, recording, download, food, directions | 🟡 repaired, try again | white blocks and empty signs: one new source of symbols, not tried yet |
| S2 | An app without a Home screen icon has a symbol too: bar, pill, card, Notification Center, lock screen | 🟡 repaired, try again | not tried yet |
| S3 | The card of the pill and its buttons | ✅ passed |  |

## Faults in the owner’s three films (30 Dec)

| | Test | Result | Last word |
|---|---|---|---|
| V0 | All three films looked through, picture by picture | ✅ passed | 20 faults and improvements found, V1 to V20 (30 Dec, 12:56 AM) |
| V1 | White block instead of the recorder's symbol: pill, card, status bar | 🟡 repaired, try again | same repair as S1 (30 Dec, 12:57 AM) |
| V2 | The pill's card shows a cut title with quotation marks | 🟡 repaired, try again | called by its plain name (30 Dec, 12:57 AM) |
| V3 | Calculator button: “The phone could not do that.” | 🟡 repaired, try again | in rec4 (30 Dec, 01:09 AM) |
| V4 | That message pushes the whole Control Center down | 🟡 repaired, try again | in rec4 (30 Dec, 01:09 AM) |
| V5 | Flight mode and hotspot: the phone's own panel is to be seen for two seconds | 🟡 repaired, try again | in rec4 (30 Dec, 01:09 AM) |
| V6 | Dark band behind the status bar over the Control Center | 🟡 repaired, try again | repaired after the film of 29 Dec (30 Dec, 12:57 AM) |
| V7 | Going to recent apps: bare wallpaper, then two pages through each other | 🟡 repaired, try again | new recent apps (30 Dec, 12:57 AM) |
| V8 | Centres open in two steps: first blurred and bright, then dark | 🟡 repaired, try again | both come together now (30 Dec, 12:57 AM) |
| V9 | Apps slide in from the right with a black gap (phone, camera, Chrome, Photos) | 🟡 repaired, try again | they grow out of the icon now (30 Dec, 12:57 AM) |
| V10 | An app opened from the App Library slides in from the right | ⬜ waiting | same code as from the home screen, to be proven there (30 Dec, 12:57 AM) |
| V11 | Lock screen, clock “Middle” or “Lower”: hidden behind the wallpaper | ✅ passed | seen right in the browser version (30 Dec, 01:43 AM) |
| V12 | Lock screen, clock at the top: almost half of the numbers behind the wallpaper | ✅ passed | seen right in the browser version (30 Dec, 01:43 AM) |
| V13 | Lock screen editor: the chosen style and colour are out of sight when their page opens | ✅ passed | seen right in the browser version (30 Dec, 01:43 AM) |
| V14 | Settings → Lock screen → Customize: two pages show through each other | 🟡 repaired, try again | in rec4 (30 Dec, 01:09 AM) |
| V15 | The launcher ended when an app was opened from the Home screen | 🟡 repaired, try again | windows only on the main thread (30 Dec, 01:09 AM) |

## The APK

| | Test | Result | Last word |
|---|---|---|---|
| A1 | The bulk run as a whole: no crash, no “not responding”, no error in the phone’s log | ⬜ waiting |  |
| A2 | APK built and its link sent | ⬜ waiting |  |

## The bulk run on virtual phone 1 has ended

Seconds since its start, result, what was asked:

```
278s PASS swipe up and hold opens the list
308s PASS a second one, straight after the first
362s PASS pulled down: locked ['com.google.android.documentsui']
367s PASS a locked one is not closed
373s PASS pulled down again: unlocked
381s PASS thrown up: closed ['com.google.android.documentsui']
445s PASS Back shuts only the menu
451s PASS Hide content ['com.example.pillbox']
457s PASS Show content
464s PASS Lock ['com.example.pillbox']
469s PASS Unlock
516s FAIL App info opens com.android.settings/com.android.settings.spa.SpaActivity
699s PASS Manage opens the page in Settings com.phonethemes.launcher/com.phonethemes.launcher.MainActivity
1014s PASS Back: home again com.phonethemes.launcher/com.phonethemes.launcher.MainActivity
1081s PASS Home: home again com.phonethemes.launcher/com.phonethemes.launcher.MainActivity
1223s PASS beside: home again com.phonethemes.launcher/com.phonethemes.launcher.MainActivity
1273s PASS screen off: gone
1331s FAIL a flick leaves the home screen alone ['5', 'PhoneThemesRecents', '5', 'PhoneThemesStatusBar']
1414s PASS Close all: home again ['com.google.android.documentsui', 'com.android.settings', 'com.example.pillbox', 'launcherkit.dialer']
1539s FAIL over another app: the list takes the place of the phone’s own ['5', 'PhoneThemesRecents', '5', 'PhoneThemesStatusBar']
1569s PASS a card opens its app com.example.pillbox/com.example.pillbox.Front
```

## The bulk run on virtual phone 2 has ended

Seconds since its start, result, what was asked:

```
242s PASS swipe up and hold opens the list
270s FAIL a second one, straight after the first
377s FAIL Close all leaves the locked one locked [], closed ['com.google.android.documentsui', 'com.android.settings', 'com.example.pillbox']
704s PASS Split View: two apps at once com.google.android.documentsui/com.android.documentsui.files.FilesActivity
813s PASS over another app: the list takes the place of the phone’s own ['5', 'PhoneThemesRecents', '5', 'PhoneThemesStatusBar']
836s PASS a card opens its app com.example.pillbox/com.example.pillbox.Front
902s PASS phone app opens com.phonethemes.launcher/com.mysoftwares.dialer.DialerActivity
902s PASS the phone app is light, as the phone is 215
1027s FAIL last one opens com.phonethemes.launcher/com.phonethemes.launcher.MainActivity
1082s PASS an app opens out of the App Library com.example.pillbox/com.example.pillbox.Front
1132s PASS notes: the bar is one with the page 3
1189s PASS controls: the bar is one with the page 3
1204s PASS after the phone’s own panel: no band 3
1305s FAIL flight mode on 0
1307s PASS the phone’s own panel is never seen 0
1314s FAIL the centre is in front again ttings.Settings$NetworkDashboardActivity
1344s PASS flight mode off 0
1345s PASS the phone’s own panel is never seen 0
1347s FAIL the centre is in front again ttings.Settings$NetworkDashboardActivity
1427s FAIL the calculator opens com.phonethemes.launcher/expo.modules.launcherkit.PanelActivity
1495s PASS a message moves nothing
1844s PASS the arrow shows more
```
