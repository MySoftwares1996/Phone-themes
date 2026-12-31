# Preview: the lower keyboard with its space bar as long as before (the owner, 31 Dec): three other places for the smile.
# python3 -I pending/preview/keyboard-same-space/build.py <folder with r400/r500/r600/r700.woff2 and ion.ttf> <out.png>   (Pillow, Playwright; all made up)
import base64, io, pathlib, subprocess, sys
from PIL import Image

root = pathlib.Path(__file__).resolve().parents[3]
fonts, out = pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(sys.argv[2]).resolve()
b64 = lambda b: base64.b64encode(b).decode()


def wall(name):
    back = Image.open(root / f'assets/wallpapers/{name}-back.webp').convert('RGBA')
    front = Image.open(root / f'assets/wallpapers/{name}-front.webp').convert('RGBA').resize(back.size)
    whole = Image.alpha_composite(back, front).convert('RGB')
    whole.thumbnail((300, 700))
    data = io.BytesIO()
    whole.save(data, 'JPEG', quality=86)
    return 'data:image/jpeg;base64,' + b64(data.getvalue())


W = {n: wall(n) for n in ['dusk', 'rose', 'emerald', 'marigold']}
ion = lambda c, s=24, col='inherit': f'<i style="font-size:{s}px;color:{col}">&#x{c};</i>'
SMILE, MIC, PICS, PLAY, BACK, UP, DOWN, CLOSE = 'f362', 'f45e', 'f392', 'f4c6', 'f155', 'f145', 'f232', 'f24a'
WIDE, GAP, X0, TOP, STEP, TALL = 360, 6, 6, 50, 54, 43


def key(face, x, y, w, kind='', small=''):
    return f'<div class="k {kind}" style="left:{x:.1f}px;top:{y}px;width:{w:.1f}px;height:{TALL}px">{face}{f"<u>{small}</u>" if small else ""}</div>'


def letters():
    room, h = WIDE - 2 * X0, ''
    w = (room - GAP * 9) / 10
    for j, row in enumerate(['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']):
        y = TOP + j * STEP
        if j < 2:
            off = (room - (len(row) * w + (len(row) - 1) * GAP)) / 2
            for i, c in enumerate(row):
                h += key(c, X0 + off + i * (w + GAP), y, w, '', str((i + 1) % 10) if j == 0 else '')
        else:
            side = w * 1.28 + 4
            each = (room - 2 * side - 24 - 6 * GAP) / 7
            for i, c in enumerate(row):
                h += key(c, X0 + side + 12 + i * (each + GAP), y, each)
            h += key('<b class="shift"></b>', X0, y, side, 'lit') + key(ion(BACK, 23), X0 + room - side, y, side, 'f')
    return h


def last(parts):
    """(face, width or None for the space bar, kind)"""
    room = WIDE - 2 * X0
    free = room - GAP * (len(parts) - 1) - sum(p[1] or 0 for p in parts)
    x, h = X0, ''
    for face, w, kind in parts:
        w = w or free
        h += key(face, x, TOP + 3 * STEP, w, kind)
        x += w + GAP
    return h


def shot(n, h, long='', w=None):
    inside = '<span class="mini"><s></s><s></s><s></s><s></s><s></s><s></s><s></s><s></s></span>'
    return (f'<div class="shot" style="background-image:url({W[n]});height:{h}px;width:{w or round(h * .8)}px">{inside if not long else ""}'
            f'{f"<em>{ion(PLAY, 9)} {long}</em>" if long else ""}</div>')


OLD = last([('123', 69.6, 'f'), (',', 33, ''), ('English', None, 'sp'), ('.', 33, ''), ('go', 69.6, 'go')])
HALF = last([('<span style="font-size:14px">123</span>', 31.8, 'f'), (ion(SMILE, 23), 31.8, 'f'), (',', 33, ''), ('English', None, 'sp'), ('.', 33, ''), ('go', 69.6, 'go')])
HOLD = last([('123', 69.6, 'f'), (f'<span class="lowcomma">,</span><span class="tiny">{ion(SMILE, 15)}</span>', 33, ''), ('English', None, 'sp'), ('.', 33, ''), ('go', 69.6, 'go')])
words = lambda left='', right='': f'<div class="bar">{left}<p>I</p><p>The</p><p>Thanks</p>{right}</div>'
recent = lambda right='', left='', n=4: (f'<div class="bar new">{left}{shot("emerald", 40)}{shot("rose", 40, "0:48", 46)}{shot("dusk", 40)}{shot("marigold", 40, "1:12", 46) if n > 3 else ""}'
                           f'<span class="more">{ion(PICS, 22)}</span>{right}</div>')
smile = f'<span class="more lead">{ion(SMILE, 25)}</span>'
mic = f'<span class="more">{ion(MIC, 23)}</span>'
pics = f'<span class="more">{ion(PICS, 22)}</span>'


def board(inside, high, foot=''):
    return f'<div class="kb" style="height:{high}px">{inside}{foot}<div class="line"></div></div>'


oldfoot = f'<div class="foot">{ion(SMILE, 27)}{ion(MIC, 27)}</div><div class="foot two">{ion(DOWN, 19)}<span class="board"></span></div>'
def phone(kb, high, sent=False, field='Message'):
    bubbles = '<div class="b in">Can you send me the picture?</div>' + ('<div class="b out pic">' + shot('emerald', 130, '', 84) + '</div>' if sent else '<div class="b out">Yes, one moment</div>')
    return f'<div class="phone"><header>Asha</header><div class="chat" style="bottom:{high}px">{bubbles}<div class="field">{field}</div></div>{kb}</div>'


NOW, NEW = 329, 284
both = pics + mic
cards = [
    ('Now', 'A row of its own under the keys.', board(words() + letters() + OLD, NOW, oldfoot), board(words() + letters() + OLD, NOW, oldfoot), NOW, 'grey'),
    ('Look 3', 'Smile at the top left, microphone at the top right. The keys do not change at all.', board(recent(mic, smile, 3) + letters() + OLD, NEW), board(words(smile, both) + letters() + OLD, NEW), NEW, ''),
    ('Look 4', 'The wide 123 key becomes two keys: 123 and smile. Microphone at the top.', board(recent(mic) + letters() + HALF, NEW), board(words('', both) + letters() + HALF, NEW), NEW, ''),
    ('Look 5', 'Tap the comma key for a comma, hold it for the smile. Microphone at the top.', board(recent(mic) + letters() + HOLD, NEW), board(words('', both) + letters() + HOLD, NEW), NEW, ''),
]
html = f'''<!doctype html><meta charset=utf8><style>
{''.join(f"@font-face{{font-family:R;font-weight:{w};src:url(data:font/woff2;base64,{b64((fonts / f'r{w}.woff2').read_bytes())})}}" for w in (400, 500, 600, 700))}
@font-face{{font-family:Ion;src:url(data:font/ttf;base64,{b64((fonts / 'ion.ttf').read_bytes())})}}
*{{box-sizing:border-box;margin:0}}body{{width:1640px;padding:44px 40px 40px;background:#F3F1F8;font-family:R,sans-serif;color:#17151F}}
i{{font-family:Ion;font-style:normal;font-weight:400;line-height:1}}h1{{font-size:42px;letter-spacing:-.8px}}h1+p{{font-size:23px;color:#56525F;margin:8px 0 30px}}
main{{display:flex;gap:40px}}section{{width:360px}}h2{{font-size:29px;margin-bottom:4px}}h2+p{{font-size:19px;line-height:25px;color:#56525F;height:78px}}.grey h2{{color:#8A8694}}
.phone{{position:relative;width:360px;height:560px;border-radius:34px;overflow:hidden;background:#fff;box-shadow:0 12px 34px rgba(40,20,60,.18)}}
header{{padding:16px 22px;font-size:22px;font-weight:700}}.chat{{position:absolute;left:0;right:0;padding:0 14px 10px;display:flex;flex-direction:column;gap:8px}}
.b{{max-width:78%;padding:9px 14px;border-radius:20px;font-size:16px;align-self:flex-start;background:#E9E9EB}}.b.out{{align-self:flex-end;background:#0A7CFF;color:#fff}}.b.pic{{background:none;padding:0}}
.field{{height:40px;border-radius:20px;border:1px solid #D6D6DC;color:#8A8A90;font-size:16px;padding:9px 16px;margin-top:4px}}
.kb{{position:absolute;left:0;right:0;bottom:0;background:#E0E2E8;border-radius:26px 26px 0 0;color:#0B0B0F}}
.k{{position:absolute;border-radius:9.5px;background:#FDFDFE;display:flex;align-items:center;justify-content:center;font-size:23px}}.k u{{position:absolute;right:4px;top:2px;font-size:10px;color:#73737B;text-decoration:none}}
.k.f{{background:#F0F1F4;font-size:16px}}.k.lit{{background:#fff}}.k.sp{{font-size:15px;color:#73737B}}.k.go{{background:#0A7CFF;color:#fff;font-size:16px}}
.shift{{width:20px;height:19px;background:#000;clip-path:polygon(50% 0,100% 54%,74% 54%,74% 100%,26% 100%,26% 54%,0 54%)}}
.bar{{position:absolute;left:8px;right:8px;top:4px;height:42px;display:flex;align-items:center}}.bar p{{flex:1;text-align:center;font-size:17px}}.bar p+p{{border-left:1px solid rgba(120,120,128,.35)}}
.bar.new{{gap:8px;padding-left:10px}}.more{{width:38px;height:38px;display:flex;align-items:center;justify-content:center}}.bar.new .shot+.more{{margin-left:auto}}.more.lead{{margin-left:-6px}}.bar p+.more{{margin-left:4px}}.lowcomma{{margin-top:12px}}.tiny{{position:absolute;top:3px;color:#56565E}}.kb.alone{{position:relative;border-radius:26px;overflow:hidden;box-shadow:0 12px 34px rgba(40,20,60,.18)}}h3{{font-size:19px;font-weight:600;color:#56525F;margin:26px 0 12px}}.k.sp{{outline:2.5px solid #E08A00;outline-offset:1.5px}}
.shot{{position:relative;border-radius:9px;background-size:cover;background-position:center;box-shadow:0 0 0 1.5px #fff,0 2px 6px rgba(0,0,0,.2);overflow:hidden;flex:none}}
.shot em{{position:absolute;left:3px;bottom:3px;font-style:normal;font-size:9.5px;font-weight:600;color:#fff;background:rgba(0,0,0,.6);border-radius:6px;padding:1px 4px;white-space:nowrap}}
.mini{{position:absolute;inset:auto 12% 10%;display:grid;grid-template-columns:repeat(4,1fr);gap:8%}}.mini s{{aspect-ratio:1;border-radius:28%;background:rgba(255,255,255,.85)}}
.foot{{position:absolute;left:24px;right:24px;top:273px;display:flex;justify-content:space-between}}.foot.two{{top:298px;padding:0 4px;color:#66666E}}
.board{{width:21px;height:14px;border-radius:3px;border:1.6px solid #66666E;background:radial-gradient(#66666E 1px,transparent 1.2px) 1px 1px/4.4px 4px}}
.line{{position:absolute;bottom:6px;left:120px;width:120px;height:4px;border-radius:2px;background:#8D8D93}}
.tray{{padding:12px 14px}}.tray h4{{display:flex;justify-content:space-between;align-items:center;font-size:16px;margin-bottom:9px}}.grid{{display:grid;grid-template-columns:repeat(4,80px);justify-content:space-between;row-gap:7px}}
figcaption{{font-size:11px;color:#56525F;text-align:center;margin-top:3px}}
.notes{{margin-top:30px;display:grid;grid-template-columns:repeat(3,1fr);gap:22px}}.notes div{{background:#fff;border-radius:24px;padding:20px 24px;font-size:19px;line-height:27px;color:#44404E}}.notes b{{display:block;font-size:21px;color:#17151F;margin-bottom:4px}}
</style><h1>Lower keyboard, space bar as long as before</h1><p>Preview only. The orange frame marks the space bar: the same length in every look.</p>
<main>{''.join(f'<section class="{c}"><h2>{t}</h2><p>{d}</p>{phone(a, h)}<h3>While you type</h3>{b.replace('class="kb"', 'class="kb alone"')}</section>' for t, d, a, b, h, c in cards)}</main>'''
page = out.with_suffix('.html')
page.write_text(html)
subprocess.run(['node', '-e', f"const{{chromium}}=require('playwright');(async()=>{{const b=await chromium.launch();const p=await b.newPage({{viewport:{{width:1640,height:900}},deviceScaleFactor:2}});await p.goto('file://{page}');await p.evaluate(()=>document.fonts.ready);await p.screenshot({{path:'{out}',fullPage:true}});await b.close()}})()"], check=True)
