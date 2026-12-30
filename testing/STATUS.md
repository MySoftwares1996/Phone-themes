# Testing status

**30 Dec, 11:12 AM** (India time), renewed every 2 minutes while a session works. The plan and how each test is run: [PLAN.md](PLAN.md).

**45 of 51 passed**, 0 failed, 5 repaired and to be tried again, 0 being tested, 1 waiting.

- Now: The owner’s two wishes of the film of 8:29 am: only the theme’s recent apps, and Pause and Stop for the recorder. The final test runs on two virtual phones, then the APK (approved).
- Test version: final code of 30 Dec, 11 am (foot-7), on two virtual phones with Android 15 and Android’s own launcher switched on

## Next steps

1. Final test on both virtual phones
2. Commit, push, start the APK build (approved by the owner) and give the link
3. Preview of the softer look of the whole app; nothing ships before the owner’s yes

## Computer checks

| | Test | Result | Last word |
|---|---|---|---|
| C1 | Types, lint, all logic and page tests, app bundle | ✅ passed | 4:36 am, with the new App Library opening (30 Dec, 04:43 AM) |
| C2 | Native code compiles for the test version | ✅ passed |  (30 Dec, 01:09 AM) |
| C3 | Names under the Control Center’s buttons: none cut, every size | ✅ passed | seen with the owner’s buttons, with two pages, on a small screen |
| C4 | A lakh of made-up uses: swipes, centres, button layouts, volume, recent apps, damaged settings, wallpapers, dates | ✅ passed | 30 Dec 5:20 am, all pass |
| C5 | Whole code read line by line; every fault found is repaired | 🟡 repaired, try again | 14 faults repaired, among them quick swipes lost on a busy phone. Not read: StatusParts.kt |
| C6 | Softer look (app menu, Search, widget menu, dock, glass edges) | ✅ passed | The owner said yes to all 6 |

## Recent apps

| | Test | Result | Last word |
|---|---|---|---|
| R1 | Swipe up and hold opens the list | ✅ passed |  (30 Dec, 01:39 AM) |
| R2 | No disturbance between the swipe and the list: the home screen goes back with the finger | ✅ passed | rec9: opened both times, nothing between; the home screen goes back with the finger (30 Dec, 06:54 AM) |
| R3 | The list opens again straight after it was closed | ✅ passed |  (30 Dec, 04:16 AM) |
| R4 | Swipe a card up: closed | ✅ passed |  (30 Dec, 01:40 AM) |
| R5 | Swipe a card down: locked, once more: unlocked; a locked one can’t be closed | ✅ passed |  (30 Dec, 01:40 AM) |
| R6 | “Close all” at the bottom closes all but the locked ones | ✅ passed | The locked one stays, all others closed (30 Dec, 04:48 AM) |
| R7 | Touch and hold, three dots: the menu; Back shuts only the menu | ✅ passed |  (30 Dec, 04:48 AM) |
| R8 | Menu: Lock, Hide content, App info, Manage | ✅ passed |  (30 Dec, 01:53 AM) |
| R9 | Menu: Floating window, Split View | ✅ passed | Split View opens two apps; Floating window can only show on a real OPPO phone, there the phone's own is used (30 Dec, 04:16 AM) |
| R10 | Back, Home, a tap beside the cards, screen off: the list goes | ✅ passed | Back, Home, beside and screen off all passed (30 Dec, 01:56 AM) |
| R11 | The list from inside another app | 🟡 repaired, try again | rec7: works, bar right; Android's own list showed for a moment before the app: the card stays longer now (30 Dec, 04:49 AM) |
| R12 | Only the theme’s recent apps, from the home screen and out of any app: Android’s own launcher never gets the finger | ⬜ waiting |  |

## Opening apps

| | Test | Result | Last word |
|---|---|---|---|
| O1 | An app grows out of its icon, no black in between | ✅ passed | rec7: the phone app grows out of its icon, nothing slides, nothing black (30 Dec, 04:53 AM) |
| O2 | The phone app opens in its own colour, not black | ✅ passed | light, as the phone is (30 Dec, 04:16 AM) |
| O3 | The App Library opens softly: home screen steps back, round glass sheet, boxes gather row by row (owner, 30 Dec 4:31 am) | ✅ passed | Air update sent 4:42 am without phone tests, as ordered; pictures in the browser fine (30 Dec, 04:43 AM) |
| O4 | The tapped icon comes up, the home screen steps back, and returns softly (owner, 30 Dec) | ✅ passed | rec9 and rec10: the phone app opens out of its icon and home comes back (30 Dec, 06:54 AM) |
| O5 | Lock screen: the light comes on, clock and cards glide in; unlocking brings the home screen forward (owner, 30 Dec) | ✅ passed | rec11: both times; Android pushed the page aside on unlocking, now it fades (30 Dec, 06:54 AM) |
| O6 | Search, groups, app menu, pop-ups, Settings: grow out of what was touched, and back (owner, 30 Dec) | ✅ passed | rec10: Search, app menu, Settings, group open and close, home as before (30 Dec, 06:54 AM) |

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
| S2 | An app without a Home screen icon has a symbol too: bar, pill, card, Notification Center, lock screen | ✅ passed | rec11: symbol on the lock screen too (30 Dec, 06:54 AM) |
| S3 | The card of the pill and its buttons | ✅ passed |  |
| S4 | The recorder’s card: Pause, Resume and Stop | ✅ passed | Pause, Resume and Stop reach the stand-in recorder; not tried with ColorOS’s own (30 Dec, 11:12 AM) |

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
| A1 | The bulk run as a whole: no crash, no “not responding”, no error in the phone’s log | ✅ passed | 12.8 min, 13 steps, no crash and no freeze. The colour comparison did not count: the test was started without the bar’s height |
| A2 | APK built and its link sent | ✅ passed | Run 52658896758, commit 60ca5a7, fingerprint 06d51865; link sent 7:40 am |
