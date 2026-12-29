# Testing status

**30 Dec, 01:39 AM** (India time), renewed every 5 minutes while a session works. The plan and how each test is run: [PLAN.md](PLAN.md).

**8 of 41 passed**, 0 failed, 16 repaired and to be tried again, 14 being tested, 3 waiting.

- Now: rec5 is built and tested on two virtual phones, half of the tests each; the app is compiled fully there first, as the phone stood still for ten seconds at a time
- Test version: rec5 (code of 30 Dec, 1:25 am)

## Next steps

1. One bulk run of rec4: t_rec.py, all parts
2. Repair what fails, run only those parts again, until all pass
3. Random use for some minutes: stress.py
4. Build the APK (android-apk.yml) and send its link to the owner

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
| R4 | Swipe a card up: closed | 🔵 being tested |  (30 Dec, 01:15 AM) |
| R5 | Swipe a card down: locked, once more: unlocked; a locked one can’t be closed | 🔵 being tested |  (30 Dec, 01:15 AM) |
| R6 | “Close all” at the bottom closes all but the locked ones | 🔵 being tested |  (30 Dec, 01:15 AM) |
| R7 | Touch and hold, three dots: the menu; Back shuts only the menu | ✅ passed |  |
| R8 | Menu: Lock, Hide content, App info, Manage | 🔵 being tested |  (30 Dec, 01:15 AM) |
| R9 | Menu: Floating window, Split View | 🔵 being tested |  (30 Dec, 01:15 AM) |
| R10 | Back, Home, a tap beside the cards, screen off: the list goes | 🔵 being tested |  (30 Dec, 01:15 AM) |
| R11 | The list from inside another app | 🔵 being tested |  (30 Dec, 01:15 AM) |

## Opening apps

| | Test | Result | Last word |
|---|---|---|---|
| O1 | An app grows out of its icon, no black in between | 🔵 being tested |  (30 Dec, 01:15 AM) |
| O2 | The phone app opens in its own colour, not black | 🔵 being tested |  (30 Dec, 01:15 AM) |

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
| V11 | Lock screen, clock “Middle” or “Lower”: hidden behind the wallpaper | 🟡 repaired, try again | in rec4 (30 Dec, 01:09 AM) |
| V12 | Lock screen, clock at the top: almost half of the numbers behind the wallpaper | 🟡 repaired, try again | in rec4 (30 Dec, 01:09 AM) |
| V13 | Lock screen editor: the chosen style and colour are out of sight when their page opens | 🟡 repaired, try again | in rec4 (30 Dec, 01:09 AM) |
| V14 | Settings → Lock screen → Customize: two pages show through each other | 🟡 repaired, try again | in rec4 (30 Dec, 01:09 AM) |
| V15 | The launcher ended when an app was opened from the Home screen | 🟡 repaired, try again | windows only on the main thread (30 Dec, 01:09 AM) |

## The APK

| | Test | Result | Last word |
|---|---|---|---|
| A1 | The bulk run as a whole: no crash, no “not responding”, no error in the phone’s log | ⬜ waiting |  |
| A2 | APK built and its link sent | ⬜ waiting |  |

## The bulk run on the virtual phone has ended

Seconds since its start, result, what was asked:

```
379s PASS swipe up and hold opens the list
429s FAIL pulled down: locked []
435s PASS a locked one is not closed
441s PASS pulled down again: unlocked
448s FAIL thrown up: closed []
504s PASS Back shuts only the menu
512s FAIL Hide content []
519s PASS Show content
561s FAIL App info opens com.phonethemes.launcher/com.phonethemes.launcher.MainActivity
605s PASS Manage opens the page in Settings com.phonethemes.launcher/com.phonethemes.launcher.MainActivity
788s PASS Back: home again com.phonethemes.launcher/com.phonethemes.launcher.MainActivity
839s FAIL Home: home again com.phonethemes.launcher/com.phonethemes.launcher.MainActivity
898s FAIL beside: home again com.phonethemes.launcher/com.phonethemes.launcher.MainActivity
948s PASS screen off: gone
981s FAIL a flick leaves the home screen alone ['2', 'PhoneThemesRecents', '5', 'PhoneThemesStatusBar']
1031s PASS Close all: home again ['com.google.android.documentsui', 'com.android.settings', 'com.example.pillbox', 'launcherkit.dialer']
1548s FAIL over another app: the list takes the place of the phone’s own ['5', 'PhoneThemesStatusBar']
1570s PASS a card opens its app com.example.pillbox/com.example.pillbox.Front
1613s FAIL phone app opens com.example.pillbox/com.example.pillbox.Front
1613s PASS the phone app is light, as the phone is 201
1656s PASS camera or last one opens android/com.android.internal.app.ResolverActivity
1717s FAIL notes: the bar is one with the page 61
1776s FAIL controls: the bar is one with the page 61
1792s FAIL after the phone’s own panel: no band 36
1894s PASS the centre is in front again phonethemes.launcher/expo.modules.launcherkit.PanelActivity}
1982s PASS the arrow shows more
```
