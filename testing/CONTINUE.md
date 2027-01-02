# Go on in another session

State of **2 Jan, 11:32 AM** (India time).

Copy all of the text in the box into a new Claude Code session whose GitHub account may write to this repository. Its network
must allow `dl.google.com` (Android's tools) and `docs.expo.dev`; everything else is in the normal list.

```text
You are taking over the open tests of my Android launcher app from another Claude session in a different account.

Repository: MySoftwares1996/Phone-themes
Branch: claude/bold-mendel-844xd7
Fetch and check out this branch. Commit and push on this same branch only. No pull request.

State of 2 Jan, 11:32 AM (India time): 404 of 457 tests have passed, 53 are open, and 6 of 6 points beside the list.

Read first, in this order: testing/STATUS.md, testing/PLAN.md, AGENTS.md, then the top of pending/HANDOVER.md and pending/README.md.

Start the open tests now, without asking me:
1. Set up the virtual phone and build the test version: testing/PLAN.md, "Begin".
2. First what was mended on 1 January and no phone has seen yet: calls (`t_phone.py flight`, `t_phone.py overlist`), Split View (`t_rec.py setup split`), Control Center (`cc2.py mine`, `scan`, `record`, `volume`, with nothing running beside them), the clock’s editor (`t_new.py edit2`).
3. Then the other open tests, in the order of `pending/virtual-phone/queue-1.txt` and `queue-2.txt`.
4. Random use last (`stress.py`). Then tell me the result with the list, and ask before an air update or an APK if something was repaired.

Rules:
- Never repeat a test that has passed. Run only what is open in testing/STATUS.md.
- Test on your own machine with a virtual phone, as testing/PLAN.md says, never with GitHub's emulator test. Do not ask me to test.
- Something fails: find the cause, repair it, bash scripts/check.sh, commit, push, then run only that test again. Repeat until all have passed.
- No air update and no APK unless I say yes. Ask me in one line when a repair needs one.
- Write each result down at once (python3 testing/status.py set ...) and push it, so that nothing is lost when a session ends.
- Pictures for me only with my own theme on them, never Android's own pages.
- The repository is public: never put my pictures, films, names or numbers into it.
- Short answers in simple words: what works, what you fixed, what is still open.
```

Open tests: 59

- A16: Out of the pill again after the swipe (t_phone.py flight)
- B3: Slider from Clear to Tinted (t_new.py edit2)
- D8: Lock screen switched on out of Phone check (start.py lockcheck)
- D9: Bank mode: switches the service off (start.py bank)
- D10: Bank mode off again: everything comes back (start.py bank)
- F14: Rows on one screen (start.py list)
- F19: Darkness (every.py y)
- F49: Frosted glass (every.py y)
- F50: See-through (every.py y)
- G1: Bottom icon 1: Phone (lib.py dock)
- G2: Bottom icon 2: Messages (lib.py dock)
- G3: Bottom icon 3: Browser (lib.py dock)
- G6: The first result opens (lib.py search)
- G12: Remove from home screen (lib.py menu)
- G13: Rest this app (lib.py menu)
- G14: Stop resting (lib.py menu)
- G15: A group of your own (lib.py menu groups)
- G19: Two taps lock the phone (lib.py twice)
- H16: Menu of a widget (w1.py edit)
- H21: Home screens change places (w1.py edit)
- H23: Photos widget: three photos chosen (w1.py photos unhost)
- H24: Photos widget: swipe to the next photo (w1.py photos unhost)
- I1: All apps in one list, A to Z (start.py list)
- I2: An app opens out of the list (start.py list)
- I3: A group opens (lib.py groups)
- I4: A group gets a new name (lib.py groups)
- J1: Every wallpaper can be chosen (wall.py pictures)
- K20: Recorder that hides in the side bar, like OPPO’s: found and stopped (t_side.py setup start record centre_stop clean)
- K21: The same: Pause and Resume (t_side.py setup start record centre_stop clean)
- K22: The same: stopped by the button in the Control Center (t_side.py setup start record centre_stop clean)
- M4: Button Dark mode (cc2.py mine)
- M5: Button Bluetooth (cc2.py mine)
- M6: Button Wi-Fi (cc2.py mine)
- M7: Button Mobile data (cc2.py mine)
- M9: Volume keys of the phone (cc2.py volume)
- M15: Button Scan QR (cc2.py scan)
- M17: Screen record (cc2.py record)
- M18: Screen record is lit while it records (cc2.py record)
- M19: A second tap ends the recording (cc2.py record)
- M20: Add a button and use it (cc2.py edit)
- Q13: Two apps at once (Split View) (t_rec.py setup split)
- Q21: An app opens out of its icon (t_rec.py opening centres)
- Q22: An app opens out of the App Library (t_rec.py opening centres)
- Q23: Notification Center: comes in one piece (t_rec.py opening centres)
- Q24: Control Center: comes in one piece (t_rec.py opening centres)
- S7: An app whose film shrinks all the same is remembered (t_land.py hint pause forget)
- S8: A film that only stops (t_land.py hint pause forget)
- U1: Random taps and swipes on phone 1 (stress.py 11 15)
- U2: Random taps and swipes on phone 2 (stress.py 22 15)
- U3: No crash in all tests (all of them)
- V3: Auto brightness: dark room, day, sun, night (t_dec.py swipe light)
- V4: Swipe right clears one notification of the small list (t_dec.py swipe light)
- V6: Both copies of one app side by side (t_copy.py lean copy both clean)
- Z1: The black pill answers over the recent apps (t_phone.py overlist)
- Z2: Wallpaper page: the heading "Lock and home screen" and the blur (wall.py mended)
- Z3: A long list of choices says that it goes on (every.py r)
- Z4: Switch "Fill the empty space" (every.py r)
- Z5: Widgets on very full home screens: small world clock, Music (small.py)
- Z6: Largest letters (dark.py large)
