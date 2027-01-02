# Handover (2 Jan, afternoon)

**2 January 2027, about 1:35 pm (IST): the owner goes on in another account** ("Refresh this complete with GitHub I will continue with another chat of different account"). All work is on `claude/bold-mendel-844xd7`. Nothing is left on the old machine only, nothing is parked, nothing is half done, no build and no test is running. The prompt for the new session: `pending/CONTINUE.md`.

- **On the phone**: the newest APK is that of 1 January, 9:26 pm (fingerprint `f5847483`); the newest air update that of 2 January, 1:07 pm (run 53266897370, commit `2f1141d`), for that APK only. Whether the owner has installed that APK is not known. Both stand at the top of `pending/README.md`, with links and what is in them.
- **Done last: the Phone app in the look of iOS 27**, with the fix of the six call buttons in it (three in a row again with "Larger buttons"). The owner saw twelve screens, then wrote "Once coding is completed start air update", and got twelve more with the closing message. No word on those yet, so wishes for this look may come next. Where its parts are: top of `pending/README.md`.
  - `pending/preview/phone-app/` draws every page of it in a browser with made-up people; a preview takes a minute. Both pictures of the owner are there.
  - No phone has seen it: "I just asked not testing". Test it only when the owner asks. Say so plainly when it comes up.
  - Known and left: on a very small phone (320 x 568) the last two buttons of the page after a call need a short scroll.
- **Tests: 52 of 457 open, and 6 points beside the list**: `testing/STATUS.md`; how: `testing/PLAN.md`; a prompt for the tests alone: `testing/CONTINUE.md`. Start them only when the owner says so. The Phone app's buttons have new names and places since today: `testing/PLAN.md`, "New names in the Phone app". First of all the six mends of 1 January, evening, which no phone has seen yet (`pending/README.md`, "The APK of 1 Jan, 9:26 pm").
- **Only the owner's phone shows it**: the screen recorder and auto brightness are "mostly working" there (1 January); what still fails is not told yet. Don't start on it unasked; a problem report made right after it fails would help.
- The line with day and date over "Notification Center" (2 January) is not to be tested: "Direct implementation without testing."
- **The default branch** (`claude/nifty-johnson-5rdkll`) was brought to the state of 2 January, 8:38 am, by another session, and can be older than this branch. A new session starts there: check out `claude/bold-mendel-844xd7` first. A push to the default branch sends an air update by itself (`ota-update.yml`), unless its last commit says `[skip ci]`.
- How the owner likes it: short answers in simple words, one question at a time, no delays. A preview first for anything new; then the yes, the code, the computer checks, and the air update when asked. An APK only after a yes.

What follows is older (31 December and before); where it says something else, the lines above count.


For the next session. Read this, `AGENTS.md` and `pending/README.md` first. Delete this file and `pending/virtual-phone/`
when nothing here is open any more. Branch with all work: `claude/bold-mendel-844xd7` (no pull request; none was asked for).

## Where it stands

- **1 Jan 2027, about 1:40 am (IST): the complete test goes on** ("Start the testing"), on two virtual phones, with the APK of 1 Jan plus everything new since the pause. The pause below is over for this job. Ask before an air update or an APK.
- **31 Dec, about 7 am (IST): the complete test goes on**, on the owner's word ("Continue", 5:15 am), with these wishes of 30 Dec on top of it: a film on its side must not shrink at a swipe down; "Final output should be 100% recent apps features should
  work properly without android default recent apps screens"; "give permissions whatever you need", "if needed any permission or approval you should take freely". So the next APK is approved: it is built once the repairs since run 52784976126 are tried
  (first section of `pending/README.md`), and its link goes to the owner. Everything native since then needs it; an air update from here would not reach the phones that have the APK of 30 Dec, 9:30 pm.
  - What still has to run: `queue-1.txt` and `queue-2.txt` of `pending/virtual-phone/` (as of the last save of the tools), then the repeats of all that failed only by slowness.
  - `t_grab.py` is the test for recent apps: `grab/Grab.java` stands in for ColorOS and keeps the finger at the foot to itself; "kind=all|deaf|mute|old" says what the launcher hears of it; every picture of a gesture is compared with one of the phone's own list.
  - Done since: two copies of one app stand apart, Bluetooth battery beside the signal (look 1, the owner's choice); both only with the new APK.
  - **Paused since 31 Dec, about 10 am: "Present pause the testing until I told. Start testing."** No virtual phone until the owner says so. The same message asks for all pending features, "with Air and apk build as well".
  - In the app since then (first section of `pending/README.md`): notifications, clocks, the Clear button in the bottom row, internet speed on the battery side, auto brightness.
  - The Control Center's page signs at the top, with swipes: the owner's yes on 31 Dec ("Add Control Center buttons, and preview all five ideas"), in the code, sent by air to the APK of 31 Dec.
  - The five ideas (`preview/five-ideas/README.md`) have the owner's yes. By air (sent 31 Dec, 11:07 am, run 52909455014, `f34a2ba`): Copy code, Undo, the clock's colour, the easier swipe up. Written and parked for an APK, and the owner is asked first: Extra dim, low battery in the pill, the sturdier swipe up (`extra-dim-low-battery-lock-swipe.patch`).
  - Of the copies: `t_copy.py` failed on the slow virtual phone (front card, back to the copy, closing it); not known whether by slowness. Repeat it first.
- **Newest APK of all** (1 Jan 2027, "Add the glass clock and build APK"): run 53024623961, artifact 18355047503, fingerprint `ee9c973b1031d96d118558aff797a0e21e89baa8`:
  https://github.com/MySoftwares1996/Phone-themes/actions/runs/53024623961/artifacts/18355047503 . New in it: the Liquid Glass clock and what was parked before (top of `README.md`). Nothing is parked.
- **The APK before it** (31 Dec, evening; installed by the owner): run 53008907835 (`c0f57f0`), artifact 18348486460, fingerprint `cf710d0ab326d19380064e76323978da37bd8b61`.
- **An older APK** (31 Dec, about 11:10 am; "Yes, build the APK and give me the download link"): run 52910368578 (`fda209f`), artifact 18307676613, fingerprint `edb1f7721b3ba047851480a93e445a252dbd551b`:
  https://github.com/MySoftwares1996/Phone-themes/actions/runs/52910368578/artifacts/18307676613 . Computer checks only. New in it: Extra dim, low battery in the pill, the sturdier swipe up (what was parked before).
- **Six ideas** ("Build all six ideas", 31 Dec): 1 to 5 went out by air (run 52915284437), 6 is in the code. The keyboard, the Messages app and new signs for ring, vibrate and silent have the owner's yes too: all in the code for the APK of 31 Dec, evening (first
  section of `README.md`). Written and parked, goes into the next APK (the owner's word): the free room of the status bar (`bar-room.patch`).
- **The APK before it** (31 Dec, about 10:45 am; "Implement all pending new features as of now with Air and apk build as well"): run 52905612218 (`82d950a`), artifact 18305517440, fingerprint `16c580474f218ede5677679a8c356ae34c715d4e`:
  https://github.com/MySoftwares1996/Phone-themes/actions/runs/52905612218/artifacts/18305517440 . Computer checks only. New in it: the first section of `pending/README.md`. The Control Center's signs at the top came after it, by air (`e9bfcd9`).
- **The APK before it** (30 Dec, 9:30 pm; "Start apk as of now complete with completed as of now items"): run 52784976126 (`05a9fc1`), artifact 18255674006, fingerprint `4c9bf0d67bb48d9fa0cc3c580c802926732fb2ac`:
  https://github.com/MySoftwares1996/Phone-themes/actions/runs/52784976126/artifacts/18255674006 . New in it: Photos widget, move and zoom, Hidden folder, double tap to lock, the pill that stays small, and all mends of the complete test up to then (top of `pending/README.md`).
  The complete test was about half done. Air updates from this branch now reach only a phone that has this APK, as long as the native code stays the same.
- **The APK before it** (30 Dec, 6:19 pm; "Add it and build APK"): run 52751723283 (`8b75883`), artifact 18241966922, fingerprint `ee85e947…`:
  https://github.com/MySoftwares1996/Phone-themes/actions/runs/52751723283/artifacts/18241966922 . New in it: own photos out of the phone's gallery apps, several at once (top of `pending/README.md`).
- **Asked for by the owner then** ("If any new features idea's, Enhancements, Upgraded do those first & Start the complete App testing from Scratch with emulator. For all you can do with Approval. If any errors or bugs found we need to reapeat loop
  until all succes."): this lifted the rule "no emulator" for this one job. Done, all on this branch and in the newest APK:
  - New (`5133f48`): Photos widget, move and zoom for one photo, Hidden folder, double tap to lock. The pill stays small and opens only at a tap (`b8223b9`). The mends of the test (`4b002d6` and after). All of it at the top of `pending/README.md`.
  - The complete test on two virtual phones side by side: see "The complete test" below.
- **The APK before that** (30 Dec, 5:27 pm; "Add it and build APK"): run 52743280847 (`a290a87`), artifact 18237747833, fingerprint `a77a2dcd…`:
  https://github.com/MySoftwares1996/Phone-themes/actions/runs/52743280847/artifacts/18237747833 . Air updates no longer reach it. Computer checks only. New in it: the cover over Android’s own lock screen, the ringing alarm in the pill, the black status bar (top of `pending/README.md`).
- **The APK before that** (30 Dec, 3:39 pm; "Add it and build APK"): run 52726577584 (`d60dfc6`), artifact 18231865685, fingerprint `675f2186…`:
  https://github.com/MySoftwares1996/Phone-themes/actions/runs/52726577584/artifacts/18231865685 . New in it: the home picture as the phone's own wallpaper (top of
  `pending/README.md`). Air updates no longer reach it. Computer checks only.
- **Smooth openings, alarms, the lock screen's look** (30 Dec; "send the air update once fixed"): top of `pending/README.md`. Sent as an air update for the newest APK (5:03 pm, run 52741000884, commit `989cb4c`, runtime `675f2186…`). Computer checks only.
- **Several wallpapers that take turns** (30 Dec; the owner's yes: "Add it and send update"): sent as an air update for that APK (3:46 pm, run 52728663000, commit `11722ec`, runtime `675f2186…`). Computer checks only.
- **The APK before that** (30 Dec, 3:13 pm; "Yes, build the APK and give me the download link"): run 52721754623 (`59b9822`), artifact 18230070274, fingerprint `23eb5e8e…`:
  https://github.com/MySoftwares1996/Phone-themes/actions/runs/52721754623/artifacts/18230070274 . New in it: the empty blue screen on the way home (top of
  `pending/README.md`); all else as in the one below. Air updates no longer reach it. Computer checks only.
- **The APK before it** (30 Dec, 2:40 pm; "Yes, add the names and build the APK"): run 52716731643 (`dbe938c`), artifact 18227551547, fingerprint `2467b278…`:
  https://github.com/MySoftwares1996/Phone-themes/actions/runs/52716731643/artifacts/18227551547 . In it: Stop and Pause of the phone's recorder, Screen
  record and every switch of the Control Center, the phone's lock screen, the phone's own recent apps coming first, and the names of the Wi-Fi network, the
  Bluetooth device and the mobile operator. All about them stands in `pending/README.md`.
  Computer checks only. Least certain on the owner's phone: Pause, the recent apps, and whether ColorOS tells the network's name and the battery.
  The two builds before it (52712876248 and 52714647993) were never given out.
- **The one before** (30 Dec, about 11 am): the owner's two wishes of the film of 8:29 am, only the theme's recent apps and Pause and
  Stop for the recorder. All about them, and what could not be tried, stands at the top of `pending/README.md`. **The newest APK**: run 52692000081,
  built from `51a0857`, fingerprint `e81400cb…`, https://github.com/MySoftwares1996/Phone-themes/actions/runs/52692000081/artifacts/18215969752. Air updates from this
  branch now reach only a phone that has it. Before it: the
  APK of run 52667002171 (fingerprint `67708db9…`) and the air update of run 52669645642 (the new arrows).
- **The newest APK of all** (30 Dec, 1:36 pm, asked for by the owner "with including all pending items"; nothing was parked): run 52707353412 on
  `0e943a0`, the same fingerprint `e81400cb…`, https://github.com/MySoftwares1996/Phone-themes/actions/runs/52707353412/artifacts/18221989258. The air updates
  reach it and the one of run 52692000081 alike.
- **From the owner's film of 30 Dec, 1:31 pm** (on the APK of run 52692000081, before the softer look), in the newest air update (1:45 pm, run 52709668886, commit `ae9b69e`), not in that APK:
  - A live call lost its screen and lived on in the pill. The call screen closed itself after 0.6 s with nothing to show, and the phone's answer
    which call is on took 0.77 s (all native calls of all modules wait in one line). `src/dialer/calls.ts` now listens from the start, the screen goes only
    once the phone has said that there is no call, and an order that comes late is taken back (`closeCallScreen`). `tests/dialer/callScreen.test.tsx`.
  - Wi-Fi is switched at a press like Hotspot (`QuickTap`), no pop-up. If it did not switch within six seconds, Android's small pop-up opens as before:
    a phone may call that switch by the network's name once it is on. Not tried on ColorOS. Mobile data and NFC still open the pop-up.
  - **Mended in the newest APK, not yet seen on the phone:** Stop in the recorder's card did not stop ColorOS's recorder ("Your phone's recorder didn't stop"); the pill stood still, half open, for
    three seconds meanwhile. A problem report made after such a try has the lines `recorder: …` with the names of its buttons.
- **The air update before that** (30 Dec, 1:24 pm): run 52706481835, commit `cd217bf`, fingerprint `e81400cb…`, for the newest APK only: the nine
  changes of the softer look, one notification for one missed call, the Phone app clear of the clock. Not tried on a phone: the missed call.
- **The virtual phone needs Android's own launcher switched on** (`pm enable com.google.android.apps.nexuslauncher`, then
  `kill $(pidof com.android.systemui)`): on Android 15 it draws the line at the foot, and it is the rival for the finger.
- **An older APK** (30 Dec, 7:37 am, asked for by the owner): GitHub run 52658896758, built from `60ca5a7`, fingerprint
  `06d51865…`, https://github.com/MySoftwares1996/Phone-themes/actions/runs/52658896758/artifacts/18202454839. The one before it: fingerprint `e40f353d…`, run 52569836373 on `e775a99`.
- **In it for the first time:** recent apps drawn by the launcher itself, apps that open out of their icon, the faults of
  four films, the softer look (6 changes), and the notification icons in a glass capsule (`StatusStripView.capsule`) or
  stacked, by choice. The last two were not tried on the virtual phone: the owner did not want that.
- **Air update of 30 Dec, 7:50 am** (runtime `06d51865…`, commit `f621825`): the volume screen in iOS 27 style
  (`VolumeStage.tsx`), opened by touching and holding Volume in the Control Center.
- **Screen record** presses the phone's own recorder in the quick settings (owner, 30 Dec: never Android's "share your screen"); while
  that one runs already it says so.
- **Air update of 30 Dec, 8:04 am** (commit `0701ec9`): the phone's own recent apps no
  longer stay in front (`src/phoneRecents.ts`, taken out on 1 Jan: the APK does it itself since). Neither was tried on a phone (owner's wish).
- **The next APK** was asked for by the owner on 30 Dec, 8:30 am, with everything that was parked (see `pending/README.md`).
- **New in its JavaScript:** the letters of the status bar
  are always those of the screen that is on show (`BarWords`); clearing notifications and the swipes of both centres go
  softly, driven by springs (`src/design/soft.ts`, `SoftList.tsx`); the Control Center closes the gaps by itself when
  shortcuts are put on or taken off (`arrange.ts`), and touch and hold moves one; full battery is called full; the
  battery widget keeps step with the bar; the apps' icons are there at once. Settings → Movement and touch with how fast
  everything moves (`src/design/pace.ts`) and vibration off or on (`src/design/feel.ts`); softer lock screen swipes. A
  notification's card reacts up to its edges; an app opened from a centre comes over it, where the centre fell off the
  screen before (`Panel.tsx`, `covered`); the music card begins with the last known song, not with "Not playing".
- **New in its native part** (all of it in `pending/README.md`): the battery in three sizes; the bar takes the wallpaper's colour at
  once, no grey band over an app, no charging sign in the bar at 100 %; and the advanced Android features (apps open out of
  their icon, blur that comes and goes, the swipe back followed by the centres, ticks of the motor, the highest screen
  speed).
- **Rule of the owner since 30 December:** every change first as a preview, then their yes, then the code. No virtual phone unless the owner asks for it, as for the complete test of 30 Dec (see `AGENTS.md`).

## The complete test

The owner's job of 30 Dec ("Start the complete App testing from Scratch with emulator ... repeat loop until all succes", "start the 2 phones at a time", "speed up testing process but result should Quality only"), **paused by the owner
at 9:20 pm** ("Start apk as of now complete with completed as of now items. After some time I will send continue then you should start where we stopped."). Then: "If I missed you should start continue testing 11:32pm today." (a reminder to this session is set for that). At "continue", or then: go on here, without new questions.

- **How it runs.** Two virtual phones side by side (Android 15, 360 x 791 dp; ports 5556 = phone 1, 5558 = phone 2), no `/dev/kvm`, about 60 times slower than a real phone. Tools: `pending/virtual-phone/` (files ending in `.txt` lose that ending). `queue.sh <1|2>`
  takes the lines of `$S/q-1.txt`, `$S/q-2.txt` one after the other: `log script.py part ...`, `fit <apk>`, `stop`. What was still waiting stands in `queue-1.txt` and `queue-2.txt`. Every part prints PASS or FAIL and leaves a sheet of pictures in `$S/snap/`.
  `mk.sh <name>` is a full build, `js.sh <from.apk> <name>` a quick one (15 s) for repairs in TypeScript only. `web/allw.sh` draws every widget in every state and size in the browser (30 s) and lists what is cut; `allw/index.sheet.tsx` does the same on the phone.
  `report/make.py` writes the owner's report page (a private page; its link is not in this repository) out of the logs.
- **Passed:** first start and all permissions; every page and nearly every switch of Settings; all 15 widgets added, corner, moving, taking away, widgets of other apps; Control Center buttons, sliders, editor; Notification Center (group, swipe, Clear all, hidden words, blocked app, history,
  rules, reminders); the pill (7 kinds stay small, a tap opens); the status bar's words on every page; wallpapers for home and lock screen each their own; own photo: the question which gallery, closed without a choice, a broken photo.
- **Still to run:** the two queue files. Then `hist.py letin` (is in it), `w1.py photos` again with 110 s for "Photo 1 of 3", `w1.py quick unhost`, `wall.py zoom` again: **the photo stayed black for 40 s on the page "Move and zoom"** while the computer was busy with other work; the part that was cut
  out of it was right, and the wallpaper came. See whether it is only slowness (`MoveAndZoom.tsx`; between the choice and the page nothing tells that it works either: a small sign would help). With one phone alone: `cc2.py opens` (Scan QR, Cast), `cc2.py switches record volume`, `lockt.py lockphoto`,
  movements with `fit <apk> 1` (`t_rec.py`, `turns.py`, `renew.py`), then random use on both (`stress.py <seed> <minutes>`). The mended widgets once on the phone's sheet (`allwfast.py`), the small world clock and the Music widget on a full home screen.
- **Failed and to be looked at again** (phone 1, 9:30 pm): "three photos at once" (only one had come when the test looked: slow, or two are lost?), the switch "Mixed order" (off, on, back). In `queue-1.txt` as `wall.py zoom several`.
- **Mended so far:** top of `pending/README.md`.
- **Cannot be tried here:** ColorOS itself (its recent apps, lock screen, recorder, galleries), a real Bluetooth device, real weather, smoothness.
- **A wish that waits for the owner's answer:** Bluetooth sign with the device's battery in the status bar. The preview with three looks was sent (9 pm, `pending/preview/bluetooth-battery/`), asked: "which look do you want, 1, 2 or 3?" No code before the answer. `Names.bluetooth(context)` already gives
  name and battery; `StatusReadings.kt` and `StatusStripView.right()` would draw it, with a switch "Bluetooth battery" in Settings, iPhone status bar. Native: needs an APK.

## Checked

- `scripts/check.sh`: types, lint, all tests, bundle.
- On the virtual phone, with the native code of the APK before and the new JavaScript: Notification Center and its stacks,
  the editor (take off, put on, Done, Cancel), the sideways swipes, the lock screen (a swipe clears, a swipe up opens),
  Settings → Movement and touch (Movement and Vibration only, as that APK can do no more).
- With the new native code: home from a film, from an app and from a centre over an app (the bar has the home screen's look in the
  first picture, wallpaper and icons are there); an app out of its icon; the blur of the centres, also over the launcher's
  own Settings; a centre pulled down in the moment the last one goes; a dark page; a banner longer than ten seconds; the
  swipe back followed and taken back; an app out of the card of its notification; the Back key in the editor and in a centre; vibration; screen speed; all sideways
  swipes; the battery at 15 % (red), charging (green, with the sign) and at 100 % (plain), its number inside.
- One bulk run of all that was changed last (29 Dec, 10 pm): no fault, no crash, random use of six minutes included.
- The battery's three sizes with its number off, inside and outside, and everything large at once: all of it has its place.
- The pill, every choice: always, only while something runs, off; short, long; edge; tap = card or the app; "Say what
  starts"; an app switched off under "Apps"; Timers, Phone calls, Downloads, Directions, Food, Music off and on. `pt.py`: over apps, switch, alive, clearing.
- Earlier the same day: the battery's number inside and outside, the icons, their number, none, the three sizes, the five
  heights, the speed off, both pages; the pill with every kind of running thing, its card and its buttons.

## Not tried on the virtual phone

Nothing that has to be done. `.github/emulator/run.sh` as a whole would take hours here; the parts that matter are in the scripts below.
Not tried by themselves: an app opened from the App Library, the search and Recent apps (the same code as
from the home screen, which is proven).

Cannot be tried here: the owner's own phone (ColorOS). If the timer of its Clock still does not show in the pill, the
problem report made while the timer runs has a line "Pill: <the clock's package> …" that tells why.

## Known, not changed

- Kept back: TypeScript 7 and ESLint 10 (their plugins do not take them yet), React Native 0.88 and React 19.3 (what Expo
  58 expects), Expo 59 (only on "next").

## The virtual phone

**Newest way (2 January): `first.sh` sets everything up, from nothing, and deletes nothing; `testing/PLAN.md` says how.** Afterwards
`start2.sh <n> <port>` starts a phone again, `fit.sh <port> <apk>` puts a build on, `queue3.sh <1|2>` works a list of tests off.
Do not use `up.sh`, `fork.sh` and `forkof.sh` (they delete files of a phone), nor `mk.sh` (`sync.sh` and `build.sh`, or `rejs.sh`,
do the same). The points below are older; what they say about the phone itself still holds.

Set `S` to a folder outside the project, copy `pending/virtual-phone/` into it and `export S`. The network must allow
`dl.google.com` (Android SDK) and `docs.expo.dev`.

- SDK in `$S/sdk`: platform-tools, emulator, platforms;android-37.0, build-tools;36.0.0 and 37.0.0, ndk;27.1.12297006,
  cmake;3.22.1, system-images;android-35;google_apis;x86_64. AVD `t0`: 1080x2400, 420 dpi, 4 GB, 4 cores.
- `boot.sh` starts `t0`, `fork.sh <n> <port>` makes a copy `t<n>` of it that runs beside it, `up.sh <n> <port>` starts a phone
  that is there already, `ready.sh <port> [apk]` installs the app and gives it its accesses. All of them give Android's own
  watchdog more time (`ro.hw_timeout_multiplier 30`) before the system starts; without that it starts again by itself.
- A snapshot of a running phone can be saved but not loaded again without `/dev/kvm`: every start takes 8 to 10 minutes.
- **Memory:** after a build stop the Gradle and Kotlin helpers, or the phone beside them stalls.
- **No more than two at once on a machine with 16 GB** (each grows to 4.7 GB), and only one while an APK is being built.
- `setup.sh` makes it like the owner's phone (360 dp wide, a hole in the middle; `wm size` or `wm density` later on moves the
  hole: switch its overlay off and on again); `calm.sh` stops what only costs time.
- `mk.sh <name>` (with `P` = the project) builds the project as it stands into `$S/<name>.apk`, about 4 minutes. To try the
  native part: a second folder (`git worktree`) with the patch applied as `P`. The first build of all takes about 25 minutes;
  BlurView has to be built from its sources there, because jitpack.io is not reachable (`blurview/build.gradle`).
- **After every install or force-stop run `on.sh`:** both switch the app's Accessibility access off (`ready.sh`, `up.sh` do it).
- `vp.py` is the hand and the eye of all newer scripts (`ANDROID_SERIAL` says which phone): it takes a picture in a tenth of
  a second, taps, holds, drags (`move` goes TO its first point), and waits until the picture stands still. The phones are
  slow: a page can rest for more than a second in the middle of a movement, so wait for what must come (a stored choice, the
  window in front, a title), never for a fixed time. A touch and hold needs 3.2 s there.
- **`t_rec.py [part …]` tries the recent apps, the opening of apps, the centres and the rest of what is new in one go**
  (parts: setup recents cards menu ways_out from_app opening centres switch buttons signs running); its sheets are `$S/snap/rec-*.png`.
- **`bulk.sh <port>` tries all that changed last, once, with one line of result for each** (the owner's rule: code first,
  then one test; no repeats). Each part by itself: `t_adv.py` and `t_fix.py` the native part (openings, blur, swipe back,
  vibration, speed, dark page, home from a film, a tapped notification), `t_ota2.py` the air update (lock screen,
  notifications, editor), `t_pill.py` every choice of the pill, `pt.py` pill and bar over apps, `turns.py` the sideways
  swipes of the centres, `blurlog.py` their blur, `renew.py` a pull as the last one goes, `homepics.py` the first pictures
  after going home, `batt.py` the battery at any charge, `sizes.py` its three sizes, `stress.py <seed> <minutes>` random use (with `BAR=136`).
- This Android's own low-battery warning is broken: unplugged at 20 % or less, its SystemUI ends and the screen stays black
  for a minute. `batt.py` says "plugged in, not charging" instead.
- `snap.sh <name> tap <x> <y> <wait> …` taps (in dp) and takes a picture with a ruler. `kinds.sh` shows everything that can run
  in the pill, with the helper app in `pillbox/` (`make.sh`).
- The launcher's lock screen comes only while Android's own lock is on: `locksettings set-disabled false`.
- `way.py <name>` walks eleven steps and prints the bar's letters, its colour and the page's; `top.py gesture|key` watches the
  top of the screen while it goes home; `nc.py`, `cc.py` go through the centres' movements; `notes.sh <n>` posts messages;
  `finger.py` moves a finger at any speed.
- `input swipe` shorter than about a second sends no movement there at all, and counts as a tap: use 1200 ms.
  `uiautomator dump` ends the accessibility service for a moment. Keep the screen on: `settings put system
  screen_off_timeout 86400000`.

## Waiting for the owner (30 Dec, about 8:35 am)

- **Calls**: the owner said yes to the preview (`pending/preview/calls`). The APK with everything pending is run 52667002171, fingerprint `67708db945187486cdca77d42dee8c4edb444c50`. From the time the owner has installed it, air updates go to that one.
- **"Swipe up to unlock"**: the owner chose A, two arrows (`src/lockscreen/SwipeHint.tsx`). It is in the code, but not in that APK: it goes out with the next air update, on the owner's word.
- **Look of the whole app** (30 Dec): the owner answered "yes to all, then send the air update". All nine numbers are in the code (commit `dd0518d`): 1 small words larger (nothing under 12), 2 small buttons easier to hit (`src/design/useReach.ts`), 3 everything gives under the finger (`useGive.ts`), 4 calmer movement (`pace.ts`, soft 0.85), 5 rounder shapes, 6 no hard white lines, 7 warm glass, 8 calmer Settings, 9 calmer Phone app. JavaScript only: the fingerprint stays `e81400cb…`. Recent apps is drawn in Kotlin and was not part of it.
  - Tried on the virtual phone (30 Dec, `t_soft.py`, `t_soft2.py`, not kept in here): home, touch and hold, search, seven pages of Settings, a notification swiped off and all cleared, Control Center (brightness, pages, Do not disturb, volume screen, editor, closing), the Phone app with its keypad, the lock screen (a swipe clears, a swipe up opens). No crash. That phone answers seconds late, above all in the first half hour after its start: wait for what must come.
  - Found by it, and older than the look: the Phone app asked for the height of the status bar once, as the app started. Started without a screen it got 0, and its titles lay under the clock. Now `SafeArea` gives it, as everywhere else (`src/dialer/components/insets.ts`).
  - The preview page stays for comparison: https://claude.ai/artifact/TP4ZjJNSgGNSUqVWMsj3xP (private to the owner), its sources are in `pending/preview/softer-2`: the real screens of the app in a browser, a good start for the next preview.
- **One missed call told twice** (the owner's picture of 30 Dec, 11:57 am; "Yes, add the fix"): done in `src/hooks/missedCalls.ts`. The phone's own call service and the Phone app in here both posted "Missed call". The one from here stays, under the Phone app's name and sign, as it has the buttons (Call back, In 15 min, Message); the phone's own is left out of the lists and taken off the phone as it comes, but only if the one from here is there too. Android then counts the call as seen in its call list; nothing in here reads that. Not tried on ColorOS: if both still show there, its call service has a package name that `PHONES` does not know. The cleaner way, a receiver for `android.telecom.action.SHOW_MISSED_CALLS_NOTIFICATION`, with which the phone never posts its own, is native and would need an APK.
