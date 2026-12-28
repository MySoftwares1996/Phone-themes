#!/usr/bin/env python3
"""Opens each screen of the launcher, taps every control on it one at a time, and records what happened.

Run by run.sh (the crawl... parts) on an emulator where the launcher is already set up.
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
            elif step == '@settings':
                # Holding empty space opens Settings.
                swipe(W // 2, H * 72 // 100, W // 2, H * 72 // 100, 900)
                time.sleep(2)
            elif step == '@edit':
                swipe(W // 4, H * 19 // 100, W // 4, H * 19 // 100, 900)
                time.sleep(2)
                n = find(r'Move widgets', 0)
                if not n:
                    ok = False
                    break
                tap(n)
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
    """(ours, others): JavaScript errors, crashes and hangs of the launcher; crashes of other apps apart."""
    js = adb('logcat', '-d', '-v', 'brief', 'ReactNativeJS:E', '*:S')
    ours = [l for l in js.splitlines() if re.match(r'[EF]/', l)]
    others = []
    crash = adb('logcat', '-b', 'crash', '-d', '-v', 'brief').splitlines()
    for k, line in enumerate(crash):
        m = re.search(r'Process: ([\w.:]+)', line)
        if m:
            why = ' '.join(l.split('): ', 1)[-1] for l in crash[k + 1:k + 4])
            (ours if m.group(1).startswith(PKG) else others).append(f'{m.group(1)}: {why}')
    anr = adb('logcat', '-d', '-v', 'brief', 'ActivityManager:E', '*:S')
    ours += [l for l in anr.splitlines() if 'ANR in ' + PKG in l]
    return ours, others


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
    for bad in errors()[0][:5]:
        log(f'FAIL  {title}: error on opening: {bad[:220]}')
    log(f'NOTE  {title}: {len(found)} controls: {", ".join(repr(c[:30]) for c in found)}'[:1500])
    home = signature(nodes())
    fresh = False
    for label in found[:limit]:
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
            # Still on the screen as it was: no need to walk there again.
            if not (fresh and front().startswith(PKG) and signature(nodes()) == home):
                if not goto(path):
                    log(f'FAIL  {what}: could not get back to the screen')
                    continue
            fresh = True
            n = find(re.escape(label))
            if not n:
                log(f'NOTE  {what}: not found again')
                fresh = False
                continue
            clear_logs()
            before_nodes, before = nodes(), picture()
            if hold:
                swipe(n[1], n[2], n[1], n[2], 900)
                time.sleep(1.3)
            else:
                tap(n)
            after_nodes, after, where = nodes(), picture(), front()
            unchanged = where.startswith(PKG) and signature(before_nodes) == signature(after_nodes) and not differs(small(before), small(after))
            slow = ''
            if unchanged and 's' not in n[4]:
                time.sleep(4)
                after_nodes, after, where = nodes(), picture(), front()
                unchanged = signature(before_nodes) == signature(after_nodes) and not differs(small(before), small(after))
                slow = '' if unchanged else ' (slow: more than 3 seconds)'
            bad, others = errors()
            running = bool(adb('shell', 'pidof', PKG).strip())
            for other in others[:1]:
                log(f'NOTE  {what}: another app crashed: {other[:200]}')
            if bad or not running:
                log(f'FAIL  {what}: {"the app stopped" if not running else "error"}: {(bad or [""])[0][:220]}')
                save(what, after)
                fresh = False
            elif not where.startswith(PKG):
                log(f'PASS  {what}: opens {where.split("/")[0]}')
                fresh = False
            elif not unchanged:
                log(f'PASS  {what}: the screen changes{slow}')
                if slow:
                    log(f'NOTE  {what}: slow to respond')
            else:
                log(f'NOTE  {what}: NO VISIBLE CHANGE (selected={n[4] or "no"})')
                if 's' not in n[4]:
                    save(what, after)


# The tabs of the Home screen page.
PICKERS = ['Layout', 'Icons', 'Apps', 'Look']


def row(name):
    return name + r'(,.*)?'


LOCK_TILE = 'Customize lock screen'


def crawl_settings():
    s = ['@settings']
    # Bank mode would switch the launcher's Accessibility service off for the rest of the run.
    check_screen('Settings', s, skip=r'^Bank mode')
    check_screen('About', s + [row('About and updates')])
    check_screen('Themes', s + [row('Themes')])
    check_screen('Lock screen page', s + [LOCK_TILE], skip=r'^Customize')
    check_screen('Phone check', s + [row('Phone check')])
    check_screen('Save and restore', s + [row('Save and restore')])
    check_screen('Report a problem', s + [row('Report a problem')])


def crawl_pickers():
    s = ['@settings', row('Home screen')]
    check_screen('Home screen settings', s)
    for name in PICKERS:
        check_screen(f'Home screen > {name}', s + [row(name)], limit=30)


# The saved screens as cards, the chosen one edited on itself, and "More" with a list for each part.
EDITOR = ['@settings', LOCK_TILE, r'Customize(,.*)?', r'Customize']


def crawl_editor():
    check_screen('Lock editor cards', EDITOR[:-1])
    check_screen('Lock editor', EDITOR)
    check_screen('Lock editor > More', EDITOR + ['More'])
    for name in ('Clock', 'Widgets'):
        check_screen(f'Lock editor > {name}', EDITOR + ['More', row(name)])


def crawl_editor_more():
    for name in ('Background', 'Notifications', 'Buttons'):
        check_screen(f'Lock editor > {name}', EDITOR + ['More', row(name)])


def crawl_home():
    for i, (title, text) in enumerate([('Shop list', 'milk'), ('Second notice', 'two')]):
        adb('shell', f"cmd notification post -t '{title}' crawl-{i} '{text}'")
    check_screen('Home', [], long_press=True)


def crawl_library():
    check_screen('App Library', ['@drawer'], long_press=True, limit=24)


def animations(scale):
    for name in ('window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'):
        adb('shell', 'settings', 'put', 'global', name, str(scale))


def crawl_widgets():
    # Jiggling widgets never let the screen be read: "Remove animations" holds them still.
    animations(0)
    check_screen('Widget picker', ['@edit', r'Add widget'])
    # Without "Remove ...": taken away one by one, there is no widget left to hold for the next control.
    check_screen('Home edit mode', ['@edit'], skip=r'^Remove .* widget$')
    animations(1)
    check_screen('Home with every widget', [], long_press=True)


log(f'== Crawl {sys.argv[1]}')
{'crawlhome': crawl_home, 'crawllibrary': crawl_library, 'crawlwidgets': crawl_widgets, 'crawlsettings': crawl_settings,
 'crawlpickers': crawl_pickers, 'crawleditor': crawl_editor, 'crawleditormore': crawl_editor_more}[sys.argv[1]]()
