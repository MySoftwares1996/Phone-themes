#!/usr/bin/env python3
"""Makes the keyboard's word lists (android/src/main/assets/keys). Not part of the app's build: run by hand.

  python3 build.py <folder with the unpacked sources>

Sources: wordfreq 3.1.1 (PyPI, data CC BY-SA 4.0): how often a word is used, English and Hindi. SCOWL (Debian's
wamerican-large and wbritish-large): which English words are spelled rightly. wordsegment 1.3.1 (PyPI, Apache 2.0): pairs of
words. @langle/en-te (npm, CC BY-SA 4.0): Telugu words. emojibase-data (npm, MIT): emoji and their names. naughty-words (npm,
CC BY 4.0): what is never offered. The files common-*, next-*, phrases-* and fix-* beside this script were written for the app.

A line of a word list: the word, a tab, how often (0 to 80, tenths on the Zipf scale), and "?" for one that no dictionary has.
"""
import gzip, json, math, re, sys, unicodedata
from collections import defaultdict
from pathlib import Path

import msgpack

SRC, HERE = Path(sys.argv[1]), Path(__file__).parent
OUT = HERE.parent / 'android/src/main/assets/keys'
OUT.mkdir(parents=True, exist_ok=True)
rows = lambda name: [l for l in (HERE / name).read_text().splitlines() if l and not l.startswith('#')]
frequencies = lambda name: {w: 90 - i / 10 for i, ws in enumerate(msgpack.load(gzip.open(SRC / f'wf/wordfreq/data/{name}.msgpack.gz'), raw=False)[1:]) for w in ws}
naughty = lambda l: {w.lower() for w in json.loads((SRC / f'em/nw/package/{l}.json').read_text())}


def write(name, words):
    lines = [f'{w}\t{max(1, min(80, round(z)))}{"?" if weak else ""}' for _, (w, z, weak) in sorted(words.items())]
    (OUT / name).write_text('\n'.join(lines) + '\n')
    print(name, len(lines), (OUT / name).stat().st_size)


# English
spelled = {}
for f in ('american', 'british'):
    for w in (SRC / f'wd/usr/share/dict/{f}-english-large').read_text().split():
        k = w.lower()
        if re.fullmatch(r"[a-z]+('[a-z]+)?", k) and (k not in spelled or w == k): spelled[k] = w
often, bad = frequencies('large_en'), naughty('en')
bad |= {w + s for w in bad if ' ' not in w for s in ('s', 'er', 'ers', 'ing', 'ed', 'y')}
bad -= {'ass', 'suck', 'sucks'} & set()
fixes = dict(l.split(' ', 1) for l in rows('fix-en.txt'))
en = {}
for w, z in often.items():
    if not re.fullmatch(r"[a-z]+('[a-z]+)?", w) or len(w) > 22 or w in bad or w in fixes: continue
    if len(w) == 1 and w not in 'ai': continue
    known = w in spelled
    if known and w.endswith("'s") and z < 38: continue
    if z < (16 if known else 31): continue
    if len(w) == 2 and not known and z < 45: continue
    shown = spelled.get(w, w)
    en[w] = (shown, z, not known)
for w in ("i", "i'm", "i'll", "i've", "i'd"):
    en[w] = ('I' + w[1:], often.get(w, 60), False)
for w in 'monday tuesday wednesday thursday friday saturday sunday january february april june july august september october november december india indian hyderabad telugu hindi english google whatsapp facebook youtube instagram'.split():
    en[w] = ({'whatsapp': 'WhatsApp', 'youtube': 'YouTube'}.get(w, w.capitalize()), max(often.get(w, 40), 40), False)
for w in 'diwali ugadi sankranti dasara dussehra holi biryani dosa idli chutney roti paneer anna akka amma nanna bhai didi ji namaste lakh crore rupees paisa'.split():
    en[w] = (w.capitalize() if w in 'diwali ugadi sankranti dasara dussehra holi' else w, max(often.get(w, 33), 33), False)
for w in ('ok', 'mom', 'dad'):
    en[w] = (w, often[w], False)
write('en.txt', en)

# English: what comes next
near = defaultdict(dict)
for l in (SRC / 'ws/wordsegment/bigrams.txt').read_text().splitlines():
    pair, n = l.split('\t')
    a, b = pair.split(' ')
    if a in en and b in en and not en[b][2] and not (len(b) == 1 and b not in 'ai'):
        near[a][b] = int(n)
own = dict((l.split(' ')[0], l.split(' ')[1:]) for l in rows('next-en.txt'))
lines = []
for a in sorted(set(own) | {w for w in near if often[w] > 34}):
    # Often after this word, and not only because it is often everywhere.
    best = sorted(near.get(a, {}), key=lambda b: -(math.log(near[a][b]) - 0.25 * often[b] / 10 * math.log(10)))[:4]
    top = own.get(a, []) + [b for b in best if b not in own.get(a, [])]
    lines.append(' '.join([a] + [en.get(b.lower(), (b,))[0] for b in top[:4]]))
(OUT / 'next-en.txt').write_text('\n'.join(lines) + '\n')
(OUT / 'phrases-en.txt').write_text('\n'.join(rows('phrases-en.txt')) + '\n')
(OUT / 'fix-en.txt').write_text('\n'.join(f'{a}\t{b}' for a, b in fixes.items()) + '\n')
print('next', len(lines), (OUT / 'next-en.txt').stat().st_size)

# Hindi and Telugu
nfc = lambda w: unicodedata.normalize('NFC', w)
common = lambda name: {nfc(w): 72 - 20 * i / 400 for i, w in reversed(list(enumerate(' '.join(rows(name)).split())))}
bad = naughty('hi')
hi = {nfc(w): z for w, z in frequencies('small_hi').items() if re.fullmatch(r'[\u0900-\u0963\u0970-\u097f\u200c\u200d]{2,}', w) and w not in bad}
for w, z in common('common-hi.txt').items(): hi[w] = max(z, hi.get(w, 0))
write('hi.txt', {w: (w, z, False) for w, z in hi.items()})
te = {}
for part in ('dict-1', 'dict-2'):
    for word, entry in json.loads((SRC / f'em/langle-en-te/package/{part}.json').read_text()).items():
        # As often as the English word that it stands for, a little less for each further meaning.
        for i, sense in enumerate(entry[0]):
            for w in re.findall(r'[\u0c00-\u0c65\u200c\u200d]{2,}', sense[1]):
                w = nfc(w.strip('\u200c\u200d'))
                if len(w) > 1: te[w] = max(te.get(w, 0), min(55, often.get(word, 20) - 6 - 3 * i))
for w, z in common('common-te.txt').items(): te[w] = max(z, te.get(w, 0))
write('te.txt', {w: (w, z, False) for w, z in te.items()})

# Emoji: a group a line begins with "#"; then the emoji, whether it has skin tones, and its words
data = json.loads((SRC / 'em/emojibase-data/package/en/compact.json').read_text())
GROUPS = [('Smileys', (0,)), ('People', (1,)), ('Animals & Nature', (3,)), ('Food & Drink', (4,)), ('Activity', (6,)), ('Travel & Places', (5,)), ('Objects', (7,)), ('Symbols', (8,)), ('Flags', (9,))]
lines = []
for name, ids in GROUPS:
    lines.append('#' + name)
    for e in sorted((e for e in data if e.get('group') in ids), key=lambda e: e['order']):
        words = ' '.join(dict.fromkeys(re.findall(r'[a-z0-9]+', ' '.join([e['label'], *e.get('tags', [])]).lower())))
        skins = [s['unicode'] for s in e.get('skins', [])]
        lines.append('\t'.join([e['unicode'], ' '.join(skins) if len(skins) == 5 else '', words]))
(OUT / 'emoji.txt').write_text('\n'.join(lines) + '\n')
print('emoji', len(lines), (OUT / 'emoji.txt').stat().st_size)
