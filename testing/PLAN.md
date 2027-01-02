# Testing plan

For whoever tests this app next, also from another account. What is open and what has passed: [STATUS.md](STATUS.md).
The prompt for a new session that only tests: [CONTINUE.md](CONTINUE.md); for all else: [../pending/CONTINUE.md](../pending/CONTINUE.md).

## Orders of the owner

- Run only what is open in STATUS.md. **Never repeat a test that has passed** ("If it is already passed, please ignore.").
- Test on the session's own machine, never with GitHub's `emulator-test.yml`. Never ask the owner to test.
- If a test fails: find the cause, repair it, try that test again, until all have passed
  ("If any errors or bugs found we need to repeat loop until all success.").
- **Ask before an air update and before an APK.** As much as possible goes out by air update; what needs native code waits as a
  patch in `pending/` for the next APK, which starts only after the owner's yes.
- New features and new looks: first a preview, then the owner's yes, then the code. Repairs need no preview.
- Pictures for the owner only with this theme on them, never Android's own pages.
- **Test through the theme's own screens only, not Android's default ones** (owner, 2 Jan): "While testing you should follow my
  themes screens only, Not default android systems." A test goes by the theme's home screen, App Library, Settings, Phone app,
  Control Center and so on; it does not start from, or judge by, Android's Settings or its other pages. Where a step ends on an
  Android page (App info, for one), only that it opened counts.
- The repository is public: no picture, film, name or number of the owner goes into it.
- Commit and push only on `claude/bold-mendel-844xd7`, no pull request. Short answers in simple words.

## Begin

1. `git fetch origin claude/bold-mendel-844xd7 && git checkout claude/bold-mendel-844xd7 && npm ci`. All code is there, nothing is parked.
2. The machine: 4 cores and 16 GB of memory are enough, with about 40 GB of free disk (Android's tools 21, Gradle 6, the build 3, and 8
   that must be free at the phone's first start; it then fills 2 or 3 of them). Its network must allow `dl.google.com` (Android's tools)
   and `docs.expo.dev`. There is no `/dev/kvm`, so the virtual phone is about 60 times slower than a real one.
3. Set it up, once (about an hour, most of it the first build; it goes on by itself):

   ```bash
   export S=<a folder outside the project> P=$PWD PROJECT=$PWD
   mkdir -p $S && cp -r pending/virtual-phone/. $S/
   (cd $S && setsid bash first.sh tools copy small app phone > first.txt 2>&1 &)
   ```

   `first.txt` says which part is running; it ends with "first.sh ended", or with "… FAILED" and the reason. Each part can be run again
   by itself. Put together on 2 January out of the steps by which the machine before was set up, and tried there in an empty folder:
   `copy`, `small` and `phone` ran through (`phone` took 27 minutes); `tools` and `app` are the same steps as before, not run again there.
   "TimeoutException" on the way is no fault: the phone is slow, and the theme becomes its home app all the same.
4. Put the open tests in a line and let them run:

   ```bash
   cp $S/queue-1.txt $S/q-1.txt && cp $S/queue-2.txt $S/q-2.txt
   (cd $S && setsid bash queue3.sh 1 > /dev/null 2>&1 &)
   ```

   Every line is `<name of the log> <script> <part> …`. `queue3.sh` takes them one after the other, writes `$S/<log>.txt`, and what passed
   or failed into `testing/` (`status.py read`). With one phone only: add the lines of `q-2.txt` to `q-1.txt`. A second phone:
   `first.sh second`, then `queue3.sh 2`.
5. `python3 testing/status.py keep &` pushes the list every 2 minutes when something has changed, so nothing is lost when a session ends.

## The loop

1. A test ends with FAIL: look at its sheet of pictures (`$S/snap/`) and its log. Slowness of the virtual phone or a wrong test is not a
   fault of the app: then mend the test. Otherwise repair the app.
2. `bash scripts/check.sh` (types, lint, all tests, bundle; about two minutes, with no phone running beside it).
3. The test build with the repair: TypeScript only: `bash $S/rejs.sh $S/test1.apk $S/test2.apk` (half a minute). Native code: `bash $S/sync.sh`,
   then `bash $S/build.sh` (4 minutes, with no test running), or `lean.sh` beside a phone. Put it on: a line `fit test2` in the queue.
4. Run only the failed test again. Commit and push each repair.
5. By hand: `python3 testing/status.py set M16 pass "a few words"`, `now "what is being done"`, `add Z7 "what" "command"`.

A PASS only proves what it asked: look at the sheets too. What each test looks for besides its own question: `FATAL EXCEPTION`, "isn't
responding", a page that stays black, letters nobody can read, something cut off, a finger that is not followed.

## New names in the Phone app

Since 2 January, 1:07 pm the Phone app has the look of iOS 27. The open tests `t_phone.py flight` and `overlist` were fitted to it (they find
the knob "slide to answer" by its words; `overlist` could not be started before, as it was missing in the script's table). Neither was run since.
The other parts of `t_phone.py` and `callt.py` passed with the look before and were left as they are: where one has to run again, mind this.

| Before | Now |
|---|---|
| Tabs Favourites, Recents, Contacts, Keypad | Calls (favourites on top, then "Recents"), Contacts, Keypad. With Settings > Calls > Classic: Favourites and Recents apart |
| "All" and "Missed" on the page | behind the button "Filter, now All Calls" |
| A tap on a call calls back | It opens the person; the round button "Call <name>" calls. The other way round with "Tap a call to call back" |
| Search field on the page | round button "Search" beside the tabs |
| Gear at the top of every page | button "Settings" at the top of Calls |
| In a call: Hold, Add call, Merge, Swap, Notes on the page | "More": Add Call, Hold, Swap Calls, Call Note. The middle button is Record, Resume, Merge, People or Swap, whichever is wanted just then |
| In a call: Mute, Speaker, Keypad, End; after it: Call Back, Message, Close | the same names, in other places |

## The virtual phone

- `vp.py` and `eyes.py` are the hand and the eye: they tap, drag and read the names on the screen. Pages may rest for seconds in the
  middle of a movement: wait for what must come, never for a fixed time.
- **The first 15 minutes after a start it is far too slow for tests.** Wait until `cat /proc/loadavg` on the phone begins with less than 9
  and its home screen answers (`settle.py`). If Android's lock screen is up: `adb shell wm dismiss-keyguard`.
- After every install or force-stop: `on.sh` (both accesses are switched off by them; `fit.sh` does it).
- **Memory:** each phone takes 6 GB and one core. Never more than two at once; no build while tests run or a phone starts.
- `start2.sh 1 5556` starts phone 1 again. To stop it: `adb -s emulator-5556 emu kill`. Do not use `up.sh`, `fork.sh`, `forkof.sh`:
  they delete files of a phone. `first.sh` and `start2.sh` delete nothing.
- Movements are off in most tests (`fit.sh`); those of opening and closing need them: `MOVE=1` or `fit <apk> 1`.
- Cannot be tried there: ColorOS itself (its recent apps, lock screen, recorder, galleries), a real Bluetooth device, real weather,
  smoothness. Those places have a second way in the code; only the owner's phone shows them.
- More about it, and about every script: `pending/HANDOVER.md`, "The virtual phone".
