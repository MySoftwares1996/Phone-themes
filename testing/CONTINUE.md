# Go on in another session

State of **2 Jan, 09:07 PM** (India time).

Copy all of the text in the box into a new Claude Code session whose GitHub account may write to this repository. Its network
must allow `dl.google.com` (Android's tools) and `docs.expo.dev`; everything else is in the normal list. Where Claude asks there to
allow them, say yes.

```text
You are taking over the open tests of my Android launcher app from another Claude session in a different account.

Repository: MySoftwares1996/Phone-themes
Branch: claude/bold-mendel-844xd7
Fetch and check out this branch. Commit and push on this same branch only. No pull request.

State of 2 Jan, 09:07 PM (India time): 441 of 457 tests have passed, 16 are open, and 6 of 6 points beside the list.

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

The open tests themselves: [STATUS.md](STATUS.md).
