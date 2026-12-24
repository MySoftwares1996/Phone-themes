#!/usr/bin/env python3
"""Opens each screen of the launcher, taps every control on it one at a time, and records what happened.

Run by run.sh (parts crawlhome, crawlsettings, crawleditor) on an emulator where the launcher is already set up.
For every control: the app must stay alive, log no JavaScript error, and it is noted whether the screen changed.
"""
import hashlib, io, os, re, subprocess, sys, time
import xml.etree.ElementTree as ET

from PIL import Image

PKG = 'com.phonethemes.launcher'
OUT = os.environ.get('OUT', 'out')
REPORT = os.path.join(OUT, 'report.txt')
DEADLINE = time.time() + 32 * 60
SHOTS = [0]


def adb(*args, binary=False, timeout=60):
    try:
        r = subprocess.run(['adb', *args], capture_output=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return b'' if binary else ''
    return r.stdout if binary else r.stdout.decode('utf-8', 'replace').replace('\r', '')


def log(line):
    print(line, flush=True)
    with open(REPORT, 'a') as f:
        f.write(line + '\n')


def size():
    w, h = re.findall(r'(\d+)x(\d+)', adb('shell', 'wm', 'size'))[-1]
    return int(w), int(h)


W, H = size()


def front():
    m = re.search(r'(?:topResumedActivity|mResumedActivity).*?\{(.*?)\}', adb('shell', 'dumpsys', 'activity', 'activities'))
    return (re.search(r'\s(\S+/\S+)', m.group(1)) or [None, '?'])[1] if m else '?'


def nodes():
    """(label, x, y, clickable, state) for every node of the launcher on screen."""
    for _ in range(3):
        adb('shell', 'rm', '-f', '/sdcard/ui.xml')
        adb('shell', 'uiautomator', 'dump', '--compressed', '/sdcard/ui.xml')
        raw = adb('shell', 'cat', '/sdcard/ui.xml')
        try:
            root = ET.fromstring(raw)
            break
        except ET.ParseError:
            time.sleep(1.5)
    else:
        return []
    out = []
    for n in root.iter('node'):
        if n.get('package') != PKG:
            continue
        b = list(map(int, re.findall(r'\d+', n.get('bounds', ''))))
        if len(b) != 4 or b[2] <= b[0] or b[3] <= b[1]:
            continue
        label = n.get('content-desc') or n.get('text') or ''
        if not label:
            label = next((c.get('text') or c.get('content-desc') for c in n.iter('node') if c.get('text') or c.get('content-desc')), '')
        state = ''.join(k[0] for k in ('selected', 'checked') if n.get(k) == 'true')
        out.append((label.strip(), (b[0] + b[2]) // 2, (b[1] + b[3]) // 2, n.get('clickable') == 'true', state, b))
    return out


def picture():
    raw = adb('exec-out', 'screencap', '-p', binary=True)
    try:
        return Image.open(io.BytesIO(raw)).convert('RGB')
    except Exception:
        return None


def small(img):
    # Without the status bar (its clock moves on its own).
    return img.crop((0, H // 20, W, H)).resize((54, 114)).convert('L').tobytes() if img else b''


def differs(a, b):
    return not a or not b or sum(1 for x, y in zip(a, b) if abs(x - y) > 24) > 25


def signature(ns):
    return hashlib.md5('|'.join(f'{n[0]}:{n[4]}' for n in ns if not re.fullmatch(r'\d{1,2}:\d\d.*', n[0])).encode()).hexdigest()


def save(name, img=None):
    SHOTS[0] += 1
    img = img or picture()
    if img:
        img.save(os.path.join(OUT, f'c{SHOTS[0]:03d}-{re.sub(r"[^a-z0-9]+", "-", name.lower())[:40]}.png'))


def key(name):
    adb('shell', 'input', 'keyevent', name)


def swipe(x1, y1, x2, y2, ms=300):
    adb('shell', 'input', 'swipe', *map(str, (x1, y1, x2, y2, ms)))


def scroll_down():
    swipe(W // 2, H * 72 // 100, W // 2, H * 40 // 100, 500)
    time.sleep(1)


def find(pattern, scrolls=4):
    for i in range(scrolls + 1):
        for n in nodes():
            if re.fullmatch(pattern, n[0], re.I | re.S):
                return n
        if i < scrolls:
            scroll_down()
    return None


def tap(n):
    adb('shell', 'input', 'tap', str(n[1]), str(n[2]))
    time.sleep(1.3)


def go_home(fresh=False):
    if fresh:
        adb('shell', 'am', 'force-stop', PKG)
        time.sleep(1)
        adb('shell', 'settings', 'put', 'secure', 'enabled_accessibility_services', f'{PKG}/expo.modules.launcherkit.LockScreenService')
        adb('shell', 'settings', 'put', 'secure', 'accessibility_enabled', '1')
    key('KEYCODE_HOME')
    time.sleep(3 if fresh else 1.2)


def goto(path):
    """From the home screen, follows path (labels to tap, or "@drawer" / "@edit"). False when a step is missing."""
    for attempt in (False, True):
        go_home(fresh=attempt or not path)
        ok = True
        for step in path:
            if step == '@drawer':
                swipe(W // 2, H * 70 // 100, W // 2, H * 20 // 100, 200)
                time.sleep(2)
            elif step == '@edit':
                swipe(W // 2, H * 12 // 100, W // 2, H * 12 // 100, 900)
                time.sleep(2)
            else:
                n = find(step)
                if not n:
                    ok = False
                    break
                tap(n)
                time.sleep(0.5)
        if ok:
            return True
    return False


def controls():
    """Every control on the current screen, scrolling down for more."""
    seen, order = set(), []
    for i in range(5):
        new = 0
        for n in nodes():
            if n[3] and n[0] not in seen:
                seen.add(n[0])
                order.append(n[0])
                new += 1
        if i and not new:
            break
        scroll_down()
    return order


def errors():
    out = adb('logcat', '-d', '-v', 'brief', 'ReactNativeJS:W', 'AndroidRuntime:E', '*:S')
    crash = adb('logcat', '-b', 'crash', '-d')
    anr = adb('logcat', '-d', '-v', 'brief', 'ActivityManager:E', '*:S')
    bad = [l for l in out.splitlines() if re.match(r'[EF]/', l)]
    bad += [l for l in crash.splitlines() if PKG in l]
    bad += [l for l in anr.splitlines() if 'ANR in ' + PKG in l]
    return bad


def clear_logs():
    adb('logcat', '-b', 'all', '-c')


def check_screen(title, path, long_press=False, skip=None, limit=45):
    log(f'== Screen: {title}')
    clear_logs()
    if not goto(path):
        log(f'FAIL  {title}: could not get there ({" > ".join(path)})')
        return
    time.sleep(1.5)
    save(title)
    found = controls()
    for bad in errors()[:5]:
        log(f'FAIL  {title}: error on opening: {bad[:220]}')
    log(f'NOTE  {title}: {len(found)} controls: {", ".join(repr(c[:30]) for c in found)}'[:1500])
    for index, label in enumerate(found[:limit]):
        for hold in ((False, True) if long_press else (False,)):
            what = f'{title} > {label[:45] or "(no name)"}' + (' [hold]' if hold else '')
            if time.time() > DEADLINE:
                log(f'NOTE  time ran out before {what}')
                return
            if skip and re.search(skip, label, re.I):
                continue
            if not label:
                log(f'FAIL  {what}: a control has no name for screen readers')
                break
            if not goto(path):
                log(f'FAIL  {what}: could not get back to the screen')
                continue
            n = find(re.escape(label))
            if not n:
                log(f'NOTE  {what}: not found again')
                continue
            clear_logs()
            before_nodes, before = nodes(), picture()
            if hold:
                swipe(n[1], n[2], n[1], n[2], 900)
                time.sleep(1.3)
            else:
                tap(n)
            after_nodes, after, where = nodes(), picture(), front()
            bad = errors()
            running = bool(adb('shell', 'pidof', PKG).strip())
            if bad or not running:
                log(f'FAIL  {what}: {"the app stopped" if not running else "error"}: {(bad or [""])[0][:220]}')
                save(what, after)
            elif not where.startswith(PKG):
                log(f'PASS  {what}: opens {where.split("/")[0]}')
            elif signature(before_nodes) != signature(after_nodes) or differs(small(before), small(after)):
                log(f'PASS  {what}: the screen changes')
            else:
                log(f'NOTE  {what}: NO VISIBLE CHANGE (selected={n[4] or "no"})')


PICKERS = [('App drawer', 'App drawer'), ('Rows and columns', 'Rows and columns'), ('App icons', 'App icons'), ('Icon shape', 'Icon shape'), ('Icon size', 'Icon size')]


def row(name):
    return name + r'(,.*)?'


def crawl_settings():
    s = ['Settings']
    check_screen('Settings', s)
    check_screen('About', s + [row('Phone Themes')])
    check_screen('Themes', s + [row('Themes')])
    check_screen('Home screen settings', s + [row('Home screen')])
    for name, step in PICKERS:
        check_screen(f'Home screen > {name}', s + [row('Home screen'), row(step)], limit=14)
    check_screen('Lock screen page', s + [row('Lock screen')], skip=r'^Customize')
    check_screen('Phone check', s + [row('Phone check')])
    check_screen('Report a problem', s + [row('Report a problem')])


def crawl_editor():
    base = ['Settings', row('Lock screen')]
    go_home()
    if goto(base) and not find(r'Customize.*', 1):
        n = find(row('Lock screen'), 1)
        if n:
            tap(n)
    editor = base + [r'Customize.*']
    check_screen('Lock editor list', editor)
    for name in ('Clock', 'Colour', 'Background', 'Widgets', 'Notifications', 'Buttons'):
        check_screen(f'Lock editor > {name}', editor + [name], limit=40)


def crawl_home():
    for i, (title, text) in enumerate([('Shop list', 'milk'), ('Second notice', 'two')]):
        adb('shell', f"cmd notification post -t '{title}' crawl-{i} '{text}'")
    check_screen('Home', [], long_press=True)
    check_screen('App Library', ['@drawer'], long_press=True, limit=20)
    check_screen('Home edit mode', ['@edit'])
    check_screen('Widget picker', ['@edit', r'Add widget'], limit=40)


log(f'== Crawl {sys.argv[1]}')
{'crawlhome': crawl_home, 'crawlsettings': crawl_settings, 'crawleditor': crawl_editor}[sys.argv[1]]()
