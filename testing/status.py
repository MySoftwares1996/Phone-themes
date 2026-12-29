"""Keeps testing/STATUS.md: what is tested, what passed, what comes next. The data is in checks.json beside it.
  python3 testing/status.py set R1 pass "words"      one check: wait | run | pass | fail | fixed (repaired, to be tried again)
  python3 testing/status.py add R9 "what" "how"      a new check
  python3 testing/status.py now "words"              what is being done at this moment
  python3 testing/status.py next "first" "second" …  the next steps, in order
  python3 testing/status.py build "words"            the test version that is being tried
  python3 testing/status.py run <log file>           the run that is going on: its PASS and FAIL lines come into STATUS.md
  python3 testing/status.py push                     writes STATUS.md, commits only the testing folder and pushes
  python3 testing/status.py keep                     the same every 5 minutes (owner's order, 30 Dec), until it is stopped
Every command writes STATUS.md. Own commits beside `keep`: `flock .git/testing.lock git commit …`."""
import datetime, fcntl, json, os, re, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); FILE = f'{HERE}/checks.json'; BRANCH = 'claude/bold-mendel-844xd7'
SAYS = {'wait': '⬜ waiting', 'run': '🔵 being tested', 'pass': '✅ passed', 'fail': '❌ failed', 'fixed': '🟡 repaired, try again'}
a = sys.argv[1:]
if a[:1] == ['keep']:
    while True: subprocess.run([sys.executable, __file__, 'push']); time.sleep(300)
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
elif a[:1] == ['run']: d['log'] = a[1] if len(a) > 1 else ''
json.dump(d, open(FILE, 'w'), indent=1, ensure_ascii=False); open(FILE, 'a').write('\n')
every = [c for g in d['groups'] for c in g['checks']]; n = {k: sum(c['state'] == k for c in every) for k in SAYS}
o = ['# Testing status', '', f'**{clock}** (India time), renewed every 5 minutes while a session works. The plan and how each test is run: [PLAN.md](PLAN.md).', '',
     f"**{n['pass']} of {len(every)} passed**, {n['fail']} failed, {n['fixed']} repaired and to be tried again, {n['run']} being tested, {n['wait']} waiting.", '',
     f"- Now: {d['now']}", f"- Test version: {d['build']}", '', '## Next steps', '', *[f'{i}. {s}' for i, s in enumerate(d['next'], 1)], '']
for g in d['groups']:
    o += [f"## {g['name']}", '', '| | Test | Result | Last word |', '|---|---|---|---|']
    o += [f"| {c['id']} | {c['what']} | {SAYS[c['state']]} | {c.get('note', '')}{' (' + c['at'] + ')' if c.get('at') else ''} |" for c in g['checks']] + ['']
if os.path.exists(d.get('log') or ''):
    lines = [l.strip()[:150] for l in open(d['log'], errors='replace') if re.search(r'\b(PASS|FAIL)\b', l)]
    ended = [l for l in open(d['log'], errors='replace') if l.startswith('exit ')]
    o += [f"## The bulk run on the virtual phone {'has ended' if ended else 'is going on'}", '', 'Seconds since its start, result, what was asked:', '', '```', *lines, '```', '']
open(f'{HERE}/STATUS.md', 'w').write('\n'.join(o))
if a[:1] == ['push']:
    git = lambda *w: subprocess.run(['git', '-C', HERE, *w], capture_output=True, text=True)
    git('add', '--', '.')
    r = git('commit', '-q', '-m', f'Testing status {clock} [skip ci]\n\n{os.environ.get("TRAILER", "")}'.strip(), '--', '.'); print('commit', r.returncode, (r.stdout + r.stderr)[-200:])
    for wait in (0, 2, 4, 8):
        subprocess.run(['sleep', str(wait)]); r = git('push', '-q', 'origin', f'HEAD:{BRANCH}')
        if r.returncode == 0: break
    print('push', r.returncode, r.stderr[-300:])
print(f"{clock}: {n}")
