# Preview: home and lock screen show different pictures out of the chosen ones.
# python3 -I pending/preview/apart/build.py <out.png>   (needs Pillow and Playwright; made-up time and date)
import base64, io, pathlib, subprocess, sys
from PIL import Image

root = pathlib.Path(__file__).resolve().parents[3]
out = pathlib.Path(sys.argv[1]).resolve()


def picture(name):
    back = Image.open(root / f'assets/wallpapers/{name}-back.webp').convert('RGBA')
    front = Image.open(root / f'assets/wallpapers/{name}-front.webp').convert('RGBA').resize(back.size)
    whole = Image.alpha_composite(back, front).convert('RGB')
    whole.thumbnail((480, 1100))
    data = io.BytesIO()
    whole.save(data, 'JPEG', quality=86)
    return 'data:image/jpeg;base64,' + base64.b64encode(data.getvalue()).decode()


NAMES = ['dusk', 'rose', 'emerald', 'marigold']
P = {n: picture(n) for n in NAMES}
ICONS = ''.join(f'<i style="background:{c}"></i>' for c in ['#34c759', '#0a84ff', '#ff9f0a', '#bf5af2'])


def lock(n, big=True):
    inside = '<small>Thursday, 31 December</small><b>6:45</b>' if big else '<b>6:45</b>'
    return f'<div class="phone" style="background-image:url({P[n]})"><div class="clock">{inside}</div></div>'


def home(n, big=True):
    return f'<div class="phone" style="background-image:url({P[n]})"><div class="apps">{ICONS * 2}</div><div class="dock">{ICONS}</div></div>'


def pair(a, b):
    return (f'<div class="pair"><figure>{lock(a)}<figcaption>Lock screen<br><em>{a.title()}</em></figcaption></figure>'
            f'<figure>{home(b)}<figcaption>Home screen<br><em>{b.title()}</em></figcaption></figure></div>')


chosen = ''.join(f'<div class="chip" style="background-image:url({P[n]})"><s>{i + 1}</s></div>' for i, n in enumerate(NAMES))
turns = ''.join(
    f'<div class="turn"><h4>{when}</h4>{lock(NAMES[(i + 2) % 4], False)}{home(NAMES[i], False)}</div>'
    for i, when in enumerate(['Now', '1st change', '2nd change', '3rd change']))

page = f'''<!doctype html><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0;padding:0}}
body{{width:420px;background:#0d0f14;color:#fff;font-family:Inter,Roboto,Arial,sans-serif;padding:20px 18px 26px}}
h2{{font-size:19px;margin:4px 0 4px}} p{{color:#aab0bd;font-size:13px;line-height:1.4;margin-bottom:12px}}
h3{{font-size:15px;margin:22px 0 10px}}
.pair{{display:flex;justify-content:center;gap:22px}} figure{{text-align:center}}
figcaption{{font-size:12px;color:#aab0bd;margin-top:6px}} em{{font-style:normal;color:#fff;font-weight:600}}
.phone{{width:150px;height:322px;border-radius:24px;border:3px solid #2b2f39;background-size:cover;background-position:center;position:relative;overflow:hidden}}
.clock{{position:absolute;top:30px;width:100%;text-align:center;text-shadow:0 1px 6px #0009}}
.clock small{{display:block;font-size:9px}} .clock b{{font-size:44px;letter-spacing:-1px}}
.apps{{position:absolute;top:34px;left:14px;right:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px 8px}}
.dock{{position:absolute;bottom:10px;left:9px;right:9px;padding:8px;border-radius:18px;background:#ffffff33;display:grid;grid-template-columns:repeat(4,1fr);gap:8px}}
i{{display:block;aspect-ratio:1;border-radius:28%}}
.card{{background:#1a1d25;border-radius:18px;padding:14px}}
.card label{{font-size:13px;font-weight:600;display:block;margin-bottom:9px}}
.seg{{display:flex;background:#0d0f14;border-radius:12px;padding:3px}}
.seg span{{flex:1;text-align:center;font-size:13px;padding:9px 0;border-radius:9px;color:#aab0bd}}
.seg span.on{{background:#0a84ff;color:#fff;font-weight:600}}
.chips{{display:flex;gap:10px;margin-top:12px}}
.chip{{width:52px;height:72px;border-radius:10px;background-size:cover;position:relative;border:2px solid #0a84ff}}
.chip s{{position:absolute;right:3px;top:3px;width:17px;height:17px;border-radius:9px;background:#0a84ff;font:700 11px/17px Arial;text-align:center;text-decoration:none}}
.turns{{display:flex;gap:10px;justify-content:space-between}}
.turn{{display:flex;flex-direction:column;align-items:center;gap:8px}} h4{{font-size:11px;color:#aab0bd;font-weight:500}}
.turn .phone{{width:88px;height:190px;border-radius:14px;border-width:2px}}
.turn .clock{{top:18px}} .turn .clock b{{font-size:24px}}
.turn .apps{{top:20px;left:8px;right:8px;gap:6px 5px}} .turn .dock{{bottom:6px;left:5px;right:5px;padding:4px;gap:4px;border-radius:10px}}
</style>
<h2>Today</h2><p>With several wallpapers on both screens, they show the same picture at the same time.</p>
{pair('dusk', 'dusk')}
<h3>New choice in Settings → Wallpaper</h3>
<div class="card"><label>Lock and home screen</label><div class="seg"><span>Same picture</span><span class="on">Different pictures</span></div>
<div class="chips">{chosen}</div></div>
<h3>With "Different pictures"</h3><p>Both come from your chosen ones, and are never the same at one time.</p>
{pair('emerald', 'dusk')}
<h3>As they change (4 chosen)</h3><p>Top: lock screen. Below: home screen.</p>
<div class="turns">{turns}</div>'''

html = out.with_suffix('.html')
html.write_text(page)
subprocess.run(['node', '-e', '''const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 420, height: 800 }, deviceScaleFactor: 2 });
await p.goto('file://' + process.argv[1]); await p.screenshot({ path: process.argv[2], fullPage: true }); await b.close(); })();''', str(html), str(out)], check=True)
