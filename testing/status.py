"""Keeps testing/STATUS.md: what is tested, what passed, what comes next. The data is in checks.json beside it.
  python3 testing/status.py set R1 pass "words"      one check: wait | run | pass | fail | fixed (repaired, to be tried again)
  python3 testing/status.py add R9 "what" "how"      a new check
  python3 testing/status.py now "words"              what is being done at this moment
  python3 testing/status.py next "first" "second" …  the next steps, in order
  python3 testing/status.py build "words"            the test version that is being tried
  python3 testing/status.py run <log file>           the run that is going on: its PASS and FAIL lines come into STATUS.md
  python3 testing/status.py apk "words"              how the APK stands
  python3 testing/status.py push                     writes STATUS.md, commits only the testing folder and pushes
  python3 testing/status.py keep                     the same every 2 minutes (owner's order, 30 Dec), until it is stopped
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
    c = one(a[1]); assert a[2] in SAYS, a[2]; c.update(state=a[2], at=clock)
    if len(a) > 3: c['note'] = a[3]
elif a[:1] == ['add']:
    g = next(g for g in d['groups'] if g['key'] == a[1][0]); g['checks'].append({'id': a[1], 'what': a[2], 'how': a[3] if len(a) > 3 else '', 'state': 'wait'})
elif a[:1] == ['now']: d['now'] = a[1]
elif a[:1] == ['next']: d['next'] = a[1:]
elif a[:1] == ['build']: d['build'] = a[1]
elif a[:1] == ['run']: d['log'] = a[1:]
elif a[:1] == ['apk']: d['apk'] = a[1]
json.dump(d, open(FILE, 'w'), indent=1, ensure_ascii=False); open(FILE, 'a').write('\n')
every = [c for g in d['groups'] for c in g['checks']]; n = {k: sum(c['state'] == k for c in every) for k in SAYS}
o = ['# Testing status', '', f'**{clock}** (India time), renewed every 2 minutes while a session works. The plan and how each test is run: [PLAN.md](PLAN.md).', '',
     f"**{n['pass']} of {len(every)} passed**, {n['fail']} failed, {n['fixed']} repaired and to be tried again, {n['run']} being tested, {n['wait']} waiting.", '',
     f"- Now: {d['now']}", f"- Test version: {d['build']}", '', '## Next steps', '', *[f'{i}. {s}' for i, s in enumerate(d['next'], 1)], '']
for g in d['groups']:
    o += [f"## {g['name']}", '', '| | Test | Result | Last word |', '|---|---|---|---|']
    o += [f"| {c['id']} | {c['what']} | {SAYS[c['state']]} | {c.get('note', '')}{' (' + c['at'] + ')' if c.get('at') else ''} |" for c in g['checks']] + ['']
logs = d.get('log') or []; logs = [logs] if isinstance(logs, str) else logs; ran = []
for log in filter(os.path.exists, logs):
    all_lines = open(log, errors='replace').read().splitlines(); lines = [l.strip()[:150] for l in all_lines if re.search(r'\b(PASS|FAIL)\b', l)]; ran += lines
    ended = any(l.startswith(('exit ', 'end ')) for l in all_lines)
    o += [f"## The bulk run on virtual phone {logs.index(log) + 1} {'has ended' if ended else 'is going on'}", '', 'Seconds since its start, result, what was asked:', '', '```', *lines, '```', '']
open(f'{HERE}/STATUS.md', 'w').write('\n'.join(o))

def names(*states): return [f"- {c['id']}: {c['what']}{' (' + c['note'] + ')' if c.get('note') else ''}" for c in every if c['state'] in states] or ['- none']
prompt = f"""You are taking over the work on my Android launcher app from another Claude session in a different account. That session may have stopped in the middle of a test. Go on exactly where it stopped.

Repository: MySoftwares1996/Phone-themes
Branch: {BRANCH}
Fetch and check out this branch. Commit and push on this same branch only. No pull request.

State of {clock} (India time):
- {n['pass']} of {len(every)} tests passed, {n['fail']} failed, {n['fixed']} repaired and to be tried again, {n['run']} being tested, {n['wait']} waiting.
- Last work: {d['now']}
- Test version: {d['build']}
- APK: {d.get('apk', 'not started')}

Read first, in this order: testing/STATUS.md, testing/PLAN.md, AGENTS.md, pending/HANDOVER.md, pending/README.md.

Do these steps next:
""" + '\n'.join(f'{i}. {x}' for i, x in enumerate(d['next'], 1)) + """

Still to test (never repeat a test that has passed):
""" + '\n'.join(names('fail', 'fixed', 'run', 'wait')) + """

Rules:
- All the code is on the branch already, the native code too. The virtual phone, its test version and its log files are gone with the old session: set up a new one as pending/HANDOVER.md says ("The virtual phone"). Its scripts are in pending/virtual-phone/.
- Write all repairs first, build one test version, then try everything in one bulk run. After that run only the parts that failed.
- Test on your own machine, not with GitHub's emulator test. Do not ask me to test.
- Work without asking me until every test has passed: repair, bash scripts/check.sh, commit, push, test again.
- When every test has passed, start the APK (I allow it) and send me its link at once. No air update unless I ask for one.
- Keep the status up to date: run "python3 testing/status.py keep" in the background; it renews testing/STATUS.md and this prompt every 2 minutes. Write each result down at once with "python3 testing/status.py set ...".
- The repository is public: never put my pictures, films, names or numbers into it.
- Short answers in simple words: what works, what you fixed, what is still open."""
open(f'{HERE}/CONTINUE.md', 'w').write(f"""# Go on in another session

Renewed every 2 minutes while a session works. Last time: **{clock}** (India time).

Copy all of the text in the box into a new Claude Code session whose GitHub account may write to this repository.

```text
{prompt}
```
""")
if a[:1] == ['push']:
    git = lambda *w: subprocess.run(['git', '-C', HERE, *w], capture_output=True, text=True)
    git('add', '--', '.')
    r = git('commit', '-q', '-m', f'Testing status {clock} [skip ci]\n\n{os.environ.get("TRAILER", "")}'.strip(), '--', '.'); print('commit', r.returncode, (r.stdout + r.stderr)[-200:])
    for wait in (0, 2, 4, 8):
        subprocess.run(['sleep', str(wait)]); r = git('push', '-q', 'origin', f'HEAD:{BRANCH}')
        if r.returncode == 0: break
    print('push', r.returncode, r.stderr[-300:])
print(f"{clock}: {n}")
