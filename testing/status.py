"""Keeps testing/STATUS.md: what is tested, what passed, what comes next. The data is in checks.json beside it.
  python3 testing/status.py set M16 pass "words"     one or more checks (G12,G13): wait | run | pass | fail | fixed (repaired, or the test was wrong: to be tried again)
  python3 testing/status.py add Z7 "what" "how"      a new check
  python3 testing/status.py read <log> …             the PASS and FAIL lines of a test that has ended, into the open checks of the same command (queue3.sh and run.sh do it by themselves)
  python3 testing/status.py now "words"              what is being done at this moment
  python3 testing/status.py next "first" "second" …  the next steps, in order
  python3 testing/status.py build "words"            the test version that is being tried
  python3 testing/status.py apk "words"              how the APK stands
  python3 testing/status.py push                     writes STATUS.md, commits only the testing folder and pushes
  python3 testing/status.py keep                     the same every 2 minutes (owner's order, 30 Dec), until it is stopped; nothing is pushed while nothing changes
Every command writes STATUS.md, and CONTINUE.md: the prompt with which another session goes on. Own commits beside `keep`: `flock .git/testing.lock git commit …`."""
import datetime, fcntl, json, os, re, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); FILE = f'{HERE}/checks.json'; BRANCH = 'claude/bold-mendel-844xd7'
SAYS = {'wait': '⬜ waiting', 'run': '🔵 being tested', 'pass': '✅ passed', 'fail': '❌ failed', 'fixed': '🟡 repaired, try again'}
a = sys.argv[1:]
if a[:1] == ['keep']:
    while True: subprocess.run([sys.executable, __file__, 'push']); time.sleep(120)
lock = open(f'{HERE}/../.git/testing.lock', 'w'); fcntl.flock(lock, fcntl.LOCK_EX)
d = json.load(open(FILE))
utc = datetime.datetime.now(datetime.timezone.utc); clock = (utc + datetime.timedelta(hours=5, minutes=30)).strftime('%d %b, %I:%M %p').lstrip('0')
def one(i): return next(c for g in d['groups'] for c in g['checks'] if c['id'] == i)
if a[:1] == ['set']:
    assert a[2] in SAYS, a[2]
    for c in map(one, a[1].split(',')):
        c.update(state=a[2], at=clock)
        if len(a) > 3: c['note'] = a[3]
elif a[:1] == ['add']:
    g = next(g for g in d['groups'] if g['key'] == a[1][0]); g['checks'].append({'id': a[1], 'what': a[2], 'how': a[3] if len(a) > 3 else '', 'state': 'wait'})
elif a[:1] == ['read']:
    for log in a[1:]:
        lines = open(log, errors='replace').read().splitlines(); ran = next((l[9:].strip() for l in lines if l.startswith('command: ')), ''); got = {}
        mine = [c for g in d['groups'] for c in g['checks'] if c.get('line') and c['how'].split()[:1] == ran.split()[:1]]
        for l in lines:
            m = re.match(r'\s*\d+s (PASS|FAIL) (.*)', l)
            hits = [c for c in mine if m and m[2].startswith(c['line'])]
            # The longest words fit best; of two alike the one whose whole command it was.
            if hits: got[max(hits, key=lambda c: (len(c['line']), c['how'] == ran))['id']] = m
        for i, m in got.items():
            c = one(i); print(i, m[1], c['what'])
            if m[1] == 'FAIL' and c['state'] == 'pass': print('  passed before: look at it, nothing changed in the list'); continue
            if m[1] == 'PASS' and c['state'] == 'pass': continue
            c.update(state=m[1].lower(), at=clock)
            if m[1] == 'FAIL': c['note'] = 'Failed; see ' + os.path.basename(log) + ' of the session that ran it. Before: ' + c.get('note', '').split('Before: ')[-1]
elif a[:1] == ['now']: d['now'] = a[1]
elif a[:1] == ['next']: d['next'] = a[1:]
elif a[:1] == ['build']: d['build'] = a[1]
elif a[:1] == ['apk']: d['apk'] = a[1]
# The time is that of the last change: where nothing changes, `keep` has nothing to push.
if a and a[0] != 'push': d['at'] = clock
clock = d.get('at', clock)
json.dump(d, open(FILE, 'w'), indent=1, ensure_ascii=False); open(FILE, 'a').write('\n')
every = [c for g in d['groups'] for c in g['checks']]; n = {k: sum(c['state'] == k for c in every) for k in SAYS}; listed = [c for g in d['groups'] if g['key'] != 'Z' for c in g['checks']]; passed = sum(c['state'] == 'pass' for c in listed)
beside = len(every) - len(listed)
counts = f"{passed} of {len(listed)} tests have passed, {len(listed) - passed} are open" + (f", and {sum(c['state'] != 'pass' for g in d['groups'] if g['key'] == 'Z' for c in g['checks'])} of {beside} points beside the list" if beside else '')
mark = {'wait': '⬜', 'run': '🔵', 'pass': '✅', 'fail': '❌', 'fixed': '🔁'}
o = ['# Tests: what is open, what has passed', '', f'**{clock}** (India time). {counts}.', '',
     'How each test is run: [PLAN.md](PLAN.md). The prompt for a new session: [CONTINUE.md](CONTINUE.md). Results are written down with `python3 testing/status.py set <number> pass "words"`, not by hand.', '',
     f"- Now: {d['now']}", f"- Test version: {d['build']}", f"- APK and air update: {d.get('apk', 'not started')}", '', '## Next steps', '', *[f'{i}. {s}' for i, s in enumerate(d['next'], 1)], '',
     '## Open tests', '', '🔁 tried, to be repeated · ⬜ never run · 🔵 running now · ❌ failed. All commands stand in `pending/virtual-phone/`.', '']
heads = {}
for g in d['groups']:
    for c in g['checks']:
        if c['state'] != 'pass': heads.setdefault(c.get('area') or g['name'], []).append(c)
order = d.get('areas', [])
for i, (name, left) in enumerate(sorted(heads.items(), key=lambda h: order.index(h[0]) if h[0] in order else len(order)), 1):
    o += [f"### {i}. {name} ({len(left)})", '', '| | Test | Command | Last time |', '|---|---|---|---|', *[f"| {mark[c['state']]} {c['id']} | {c['what']} | `{c['how']}` | {c.get('note', '')} |" for c in left], '']
o += ['## Passed: not to be run again', '']
for g in d['groups']:
    done = [c for c in g['checks'] if c['state'] == 'pass']
    if done: o += ['<details>', f"<summary>✅ {g['name']}: {len(done)} of {len(g['checks'])}</summary>", '', *[f"- ✅ {c['id']} {c['what']}{' (' + c['at'] + ')' if c.get('at') else ''}" for c in done], '', '</details>', '']
open(f'{HERE}/STATUS.md', 'w').write('\n'.join(o))

names = [f"- {c['id']}: {c['what']} ({c['how']})" for c in every if c['state'] != 'pass'] or ['- none']
prompt = f"""You are taking over the open tests of my Android launcher app from another Claude session in a different account.

Repository: MySoftwares1996/Phone-themes
Branch: {BRANCH}
Fetch and check out this branch. Commit and push on this same branch only. No pull request.

State of {clock} (India time): {counts}.

Read first, in this order: testing/STATUS.md, testing/PLAN.md, AGENTS.md, then the top of pending/HANDOVER.md and pending/README.md.

Start the open tests now, without asking me:
""" + '\n'.join(f'{i}. {x}' for i, x in enumerate(d['next'], 1)).replace('the owner', 'me') + """

Rules:
- Never repeat a test that has passed. Run only what is open in testing/STATUS.md.
- Test on your own machine with a virtual phone, as testing/PLAN.md says, never with GitHub's emulator test. Do not ask me to test.
- Something fails: find the cause, repair it, bash scripts/check.sh, commit, push, then run only that test again. Repeat until all have passed.
- No air update and no APK unless I say yes. Ask me in one line when a repair needs one.
- Write each result down at once (python3 testing/status.py set ...) and push it, so that nothing is lost when a session ends.
- Pictures for me only with my own theme on them, never Android's own pages.
- The repository is public: never put my pictures, films, names or numbers into it.
- Short answers in simple words: what works, what you fixed, what is still open."""
open(f'{HERE}/CONTINUE.md', 'w').write(f"""# Go on in another session

State of **{clock}** (India time).

Copy all of the text in the box into a new Claude Code session whose GitHub account may write to this repository. Its network
must allow `dl.google.com` (Android's tools) and `docs.expo.dev`; everything else is in the normal list.

```text
{prompt}
```

Open tests: {len(names)}

""" + '\n'.join(names) + '\n')
if a[:1] == ['push']:
    git = lambda *w: subprocess.run(['git', '-C', HERE, *w], capture_output=True, text=True)
    git('add', '--', '.')
    r = git('commit', '-q', '-m', f'Testing status {clock} [skip ci]\n\n{os.environ.get("TRAILER", "")}'.strip(), '--', '.'); print('commit', r.returncode, (r.stdout + r.stderr)[-200:])
    for wait in (0, 2, 4, 8):
        subprocess.run(['sleep', str(wait)]); r = git('push', '-q', 'origin', f'HEAD:{BRANCH}')
        if r.returncode == 0: break
    print('push', r.returncode, r.stderr[-300:])
print(f"{clock}: {n}")
