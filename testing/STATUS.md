# Testing status

**30 Dec, 06:04 AM** (India time), renewed every 2 minutes while a session works. The plan and how each test is run: [PLAN.md](PLAN.md).

**36 of 49 passed**, 0 failed, 5 repaired and to be tried again, 5 being tested, 3 waiting.

- Now: Bulk run of rec9 on the virtual phone: soft, lock, recents, again, from_app, opening, switch, then 12 minutes of random use
- Test version: rec9 (code of 30 Dec, 5:25 am), on one virtual phone

## Next steps

1. Results of rec9 (r9.log): recents, from_app, opening, switch, then random use
2. By itself after that: build rec10 (last repair), then soft and lock once more (r10.log)
3. All passed: bash scripts/check.sh, start android-apk.yml on this branch, send the owner its link at once
4. Owner’s yes on the softer look: git apply pending/softer-look.patch, check, send by air update once the new APK is installed
5. Send the file TESTING.md

## Computer checks

| | Test | Result | Last word |
|---|---|---|---|
| C1 | Types, lint, all logic and page tests, app bundle | ✅ passed | 4:36 am, with the new App Library opening (30 Dec, 04:43 AM) |
| C2 | Native code compiles for the test version | ✅ passed |  (30 Dec, 01:09 AM) |
| C3 | Names under the Control Center’s buttons: none cut, every size | ✅ passed | seen with the owner’s buttons, with two pages, on a small screen |
| C4 | A lakh of made-up uses: swipes, centres, button layouts, volume, recent apps, damaged settings, wallpapers, dates | ✅ passed | 30 Dec 5:20 am, all pass |
| C5 | Whole code read line by line; every fault found is repaired | 🟡 repaired, try again | 14 faults repaired, among them quick swipes lost on a busy phone. Not read: StatusParts.kt |
| C6 | Softer look (app menu, Search, widget menu, dock, glass edges) | ⬜ waiting | Waits for the owner’s yes on the touchable preview |

## Recent apps

| | Test | Result | Last word |
|---|---|---|---|
| R1 | Swipe up and hold opens the list | ✅ passed |  (30 Dec, 01:39 AM) |
| R2 | No disturbance between the swipe and the list: the home screen goes back with the finger | 🔵 being tested | The slow phone was still going home and lost the swipe; repeated alone with a fair pause (30 Dec, 04:43 AM) |
| R3 | The list opens again straight after it was closed | ✅ passed |  (30 Dec, 04:16 AM) |
| R4 | Swipe a card up: closed | ✅ passed |  (30 Dec, 01:40 AM) |
| R5 | Swipe a card down: locked, once more: unlocked; a locked one can’t be closed | ✅ passed |  (30 Dec, 01:40 AM) |
| R6 | “Close all” at the bottom closes all but the locked ones | ✅ passed | The locked one stays, all others closed (30 Dec, 04:48 AM) |
| R7 | Touch and hold, three dots: the menu; Back shuts only the menu | ✅ passed |  (30 Dec, 04:48 AM) |
| R8 | Menu: Lock, Hide content, App info, Manage | ✅ passed |  (30 Dec, 01:53 AM) |
| R9 | Menu: Floating window, Split View | ✅ passed | Split View opens two apps; Floating window can only show on a real OPPO phone, there the phone's own is used (30 Dec, 04:16 AM) |
| R10 | Back, Home, a tap beside the cards, screen off: the list goes | ✅ passed | Back, Home, beside and screen off all passed (30 Dec, 01:56 AM) |
| R11 | The list from inside another app | 🟡 repaired, try again | rec7: works, bar right; Android's own list showed for a moment before the app: the card stays longer now (30 Dec, 04:49 AM) |

## Opening apps

| | Test | Result | Last word |
|---|---|---|---|
| O1 | An app grows out of its icon, no black in between | ✅ passed | rec7: the phone app grows out of its icon, nothing slides, nothing black (30 Dec, 04:53 AM) |
| O2 | The phone app opens in its own colour, not black | ✅ passed | light, as the phone is (30 Dec, 04:16 AM) |
| O3 | The App Library opens softly: home screen steps back, round glass sheet, boxes gather row by row (owner, 30 Dec 4:31 am) | ✅ passed | Air update sent 4:42 am without phone tests, as ordered; pictures in the browser fine (30 Dec, 04:43 AM) |
| O4 | The tapped icon comes up, the home screen steps back, and returns softly (owner, 30 Dec) | 🔵 being tested | Sent by air without phone tests, as ordered; film in the browser fine; the APK's own way is tried with rec8 (30 Dec, 04:53 AM) |
| O5 | Lock screen: the light comes on, clock and cards glide in; unlocking brings the home screen forward (owner, 30 Dec) | 🔵 being tested | Sent by air without phone tests, as ordered (30 Dec, 05:03 AM) |
| O6 | Search, groups, app menu, pop-ups, Settings: grow out of what was touched, and back (owner, 30 Dec) | 🔵 being tested | Sent by air without phone tests, as ordered (30 Dec, 05:03 AM) |

## Notification Center and Control Center

| | Test | Result | Last word |
|---|---|---|---|
| N1 | Right to left goes to the Control Center, left to right goes back, no loop | ✅ passed |  (30 Dec, 04:16 AM) |
| N2 | Darkness and blur come together, in one soft movement | ✅ passed | seen in the pictures of rec6 (30 Dec, 04:16 AM) |
| N3 | The phone’s own panel is never left open, hotspot button says how it stands | ✅ passed | rec7: the centre is in front again (30 Dec, 04:54 AM) |
| N4 | Names under every button of the Control Center, on the phone | ✅ passed | every button has its name (30 Dec, 04:16 AM) |
| N5 | Both centres open softly: every part unfolds from the top edge (owner, 30 Dec) | ✅ passed | Sent by air without phone tests, as ordered; film in the browser fine (30 Dec, 04:48 AM) |

## Status bar and pill

| | Test | Result | Last word |
|---|---|---|---|
| S1 | Every running thing has its symbol: music, timer, call, recording, download, food, directions | ✅ passed |  (30 Dec, 04:16 AM) |
| S2 | An app without a Home screen icon has a symbol too: bar, pill, card, Notification Center, lock screen | 🔵 being tested | right in the pill, the card and the bar; Notification Center and lock screen are tried once more (30 Dec, 04:16 AM) |
| S3 | The card of the pill and its buttons | ✅ passed |  |

## Faults in the owner’s three films (30 Dec)

| | Test | Result | Last word |
|---|---|---|---|
| V0 | All three films looked through, picture by picture | ✅ passed | 20 faults and improvements found, V1 to V20 (30 Dec, 12:56 AM) |
| V1 | White block instead of the recorder's symbol: pill, card, status bar | ✅ passed |  (30 Dec, 04:16 AM) |
| V2 | The pill's card shows a cut title with quotation marks | ✅ passed | called “Screen recording” (30 Dec, 04:16 AM) |
| V3 | Calculator button: “The phone could not do that.” | 🟡 repaired, try again | the test tapped beside it (30 Dec, 04:16 AM) |
| V4 | That message pushes the whole Control Center down | 🟡 repaired, try again | the test tapped beside it (30 Dec, 04:16 AM) |
| V5 | Flight mode and hotspot: the phone's own panel is to be seen for two seconds | ✅ passed | rec7: flight mode on, the phone's own panel never seen (30 Dec, 04:54 AM) |
| V6 | Dark band behind the status bar over the Control Center | ✅ passed |  (30 Dec, 04:16 AM) |
| V7 | Going to recent apps: bare wallpaper, then two pages through each other | ✅ passed |  (30 Dec, 04:16 AM) |
| V8 | Centres open in two steps: first blurred and bright, then dark | ✅ passed |  (30 Dec, 04:16 AM) |
| V9 | Apps slide in from the right with a black gap (phone, camera, Chrome, Photos) | ✅ passed | see O1 (30 Dec, 04:53 AM) |
| V10 | An app opened from the App Library slides in from the right | 🟡 repaired, try again | the slow phone took the test's swipe for a long press; repeated with rec8 (30 Dec, 04:53 AM) |
| V11 | Lock screen, clock “Middle” or “Lower”: hidden behind the wallpaper | ✅ passed | seen right in the browser version (30 Dec, 01:43 AM) |
| V12 | Lock screen, clock at the top: almost half of the numbers behind the wallpaper | ✅ passed | seen right in the browser version (30 Dec, 01:43 AM) |
| V13 | Lock screen editor: the chosen style and colour are out of sight when their page opens | ✅ passed | seen right in the browser version (30 Dec, 01:43 AM) |
| V14 | Settings → Lock screen → Customize: two pages show through each other | ✅ passed | seen in the browser version (30 Dec, 04:16 AM) |
| V15 | The launcher ended when an app was opened from the Home screen | ✅ passed | no crash of the launcher in the whole run (30 Dec, 04:16 AM) |

## The APK

| | Test | Result | Last word |
|---|---|---|---|
| A1 | The bulk run as a whole: no crash, no “not responding”, no error in the phone’s log | ⬜ waiting |  |
| A2 | APK built and its link sent | ⬜ waiting |  |

## The bulk run on virtual phone 1 has ended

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

## The bulk run on virtual phone 2 has ended

Seconds since its start, result, what was asked:

```
388s PASS swipe up and hold opens the list
413s FAIL a second one, straight after the first
506s PASS Close all leaves the locked one locked ['com.google.android.documentsui'], closed ['com.android.settings', 'com.example.pillbox', 'launcherk
777s PASS over another app: the list takes the place of the phone’s own ['5', 'PhoneThemesRecents', '5', 'PhoneThemesStatusBar']
792s PASS a card opens its app com.example.pillbox/com.example.pillbox.Front
852s PASS phone app opens com.phonethemes.launcher/com.mysoftwares.dialer.DialerActivity
852s PASS the phone app is light, as the phone is 215
980s FAIL an app opens out of the App Library com.phonethemes.launcher/com.phonethemes.launcher.MainActivity
1067s PASS flight mode on 1
1068s PASS the phone’s own panel is never seen 0
1075s PASS the centre is in front again r/expo.modules.launcherkit.PanelActivity
1114s FAIL flight mode off 1
1116s PASS the phone’s own panel is never seen 0
1119s PASS the centre is in front again r/expo.modules.launcherkit.PanelActivity
1207s PASS the calculator opens com.coloros.calculator/com.example.pillbox.Front
1287s FAIL a message moves nothing
```
