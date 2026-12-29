# Testing plan

For whoever tests this app next, also from another account. What has passed and what comes next is in [STATUS.md](STATUS.md);
the prompt for a new session is in [CONTINUE.md](CONTINUE.md);
that page is renewed every 2 minutes while a session works.

## Orders of the owner

- Work until every test has passed, without asking. Then build the APK and send its link (allowed by the owner on 30 Dec, 0:47 am).
- Code first, then one test: write everything that belongs together, with a second way ready where the first may fail, build once,
  try it all in one bulk run. Keep the way that works, delete the others. Never repeat a test that has passed.
- Test on the session's own machine, never with GitHub's `emulator-test.yml`. Never ask the owner to test.
- One virtual phone at a time. With two on four processors everything came up to a minute late: neither PASS nor FAIL meant anything.
- Commit and push only on `claude/bold-mendel-844xd7`, no pull request. No air update unless the owner asks for one.
- The repository is public: no picture, film, name or number of the owner goes into it.

## Go on where the last session stopped

1. Read [STATUS.md](STATUS.md) ("Now", "Next steps"), then `AGENTS.md`, `pending/HANDOVER.md` and `pending/README.md`.
2. `git fetch origin claude/bold-mendel-844xd7 && git checkout claude/bold-mendel-844xd7 && npm ci`.
3. The newest native code is in the tree already; nothing is parked as a patch.
4. Set up the virtual phone (below), build the test version, run only the tests that are not ✅ yet.
5. Let `python3 testing/status.py keep &` run: it pushes the status every 2 minutes. Write each result down at once:
   `python3 testing/status.py set R4 pass "one or two words"`.

## The loop

1. **Look**: every fault gets a number in STATUS.md (`status.py add V7 "what is wrong" "how it is tried"`).
2. **Repair** all of them in the code. State: 🟡 repaired, try again.
3. **Computer checks**: `bash scripts/check.sh` (types, lint, all tests, app bundle; about two minutes).
4. **One test version**: `mk.sh <name>` (about 4 minutes).
5. **One bulk run** on the virtual phone. Each test says PASS or FAIL in one line and leaves a sheet of pictures; look at the
   sheets too, a PASS only proves what it asked.
6. Something failed: find the cause, repair, then run only the failed parts again. Back to 2 until nothing is ❌, 🟡 or ⬜.
7. **APK**: commit, push, then
   `gh api -X POST repos/mysoftwares1996/phone-themes/actions/workflows/android-apk.yml/dispatches -f ref=claude/bold-mendel-844xd7`.
   It takes about 12 minutes; send the owner the link of the file at once.

## What is tested, and with what

| Part | What has to be true | Script (all in `pending/virtual-phone/`) |
|---|---|---|
| C – computer | types, lint, more than a thousand tests, bundle; every page drawn without a cut word | `scripts/check.sh` |
| R – recent apps | swipe up and hold opens it without a flicker; up closes, down locks; menu; Close all; every way out | `t_rec.py recents cards menu ways_out from_app` |
| O – opening apps | out of the icon, no black, no jump; phone app in its own colour | `t_rec.py opening` |
| N – both centres | the swipes the owner asked for and no others, soft, no loop; the phone's own panel never stays open | `t_rec.py centres switch`, `turns.py`, `blurlog.py` |
| S – status bar, pill | right colour and letters over every page; a symbol for everything that runs; card and buttons | `t_rec.py running`, `kinds.sh`, `t_pill.py`, `pt.py`, `batt.py`, `sizes.py` |
| V – the owner's films | every fault seen in them, one number each | named with each test |
| A – the whole | random use without a crash; nothing in the phone's log; then the APK | `bulk.sh`, `stress.py` |

What each test looks for besides its own question: `FATAL EXCEPTION`, "isn't responding" (a deadlock shows up as that), a page
that stays black, letters nobody can read, something cut off, a finger that is not followed.

## The virtual phone

Everything about it (setting up, starting, building, what is slow, what cannot be tried there) is in `pending/HANDOVER.md`,
"The virtual phone". In short, with `S` = a folder outside the project that holds a copy of `pending/virtual-phone/`:

```
bash $S/up.sh 1 5556                      # start phone t1 (8 to 10 minutes), at most two at once
P=<project> bash $S/mk.sh rec4            # build the test version $S/rec4.apk
bash $S/go.sh $S/rec4.apk > $S/run.log    # install it, then everything; or go.sh "" cards menu for single parts
```

It is slow: wait for what must come, never for a fixed time, and judge behaviour there, not smoothness. What only the owner's
phone has (ColorOS: floating windows, its own panel, its Clock) cannot be tried here; those places have a second way in the code.
