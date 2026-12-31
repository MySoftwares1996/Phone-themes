"""Makes the Liquid Glass clock preview from the app's own wallpapers and clock figures. Usage: python3 build.py OUT.html"""
import base64, colorsys, io, json, math, pathlib, sys
from PIL import Image, ImageFilter

repo = pathlib.Path(__file__).resolve().parents[3]
WALLS = [('sky', 'Day sky, a sample'), ('moonlight', 'Moonlight'), ('ocean', 'Ocean'), ('dusk', 'Dusk'), ('lagoon', 'Lagoon'), ('rose', 'Rose'), ('marigold', 'Marigold'), ('emerald', 'Emerald'), ('black', 'Black')]


def tone(hue, light, strong):
    r, g, b = colorsys.hls_to_rgb((hue % 360) / 360, light, strong)
    return '#%02X%02X%02X' % (round(r * 255), round(g * 255), round(b * 255))


def hues(img):
    """The picture's colours, the most there is first: at most three, well apart."""
    parts = [[0.0, 0.0, 0.0] for _ in range(24)]
    seen = 0
    for r, g, b in img.resize((48, 96)).getdata():
        most, least = max(r, g, b), min(r, g, b)
        seen += 1
        strong, light = ((most - least) / most if most else 0), most / 255
        if strong < 0.12 or light < 0.12:
            continue
        hue = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)[0] * 360
        part = parts[int(hue // 15) % 24]
        weight = strong * light
        part[0] += weight
        part[1] += weight * math.cos(math.radians(hue))
        part[2] += weight * math.sin(math.radians(hue))
    groups = []
    for i in range(24):
        three = [parts[(i - 1) % 24], parts[i], parts[(i + 1) % 24]]
        much, x, y = (sum(p[k] for p in three) for k in range(3))
        if much / seen > 0.01:
            groups.append((much, math.degrees(math.atan2(y, x)) % 360))
    found = []
    for much, hue in sorted(groups, reverse=True):
        if all(min(abs(hue - h), 360 - abs(hue - h)) >= 40 for h in found):
            found.append(hue)
        if len(found) == 3:
            break
    return found


def sky(size=(600, 1560)):
    """A plain day picture of our own: sky, a few clouds, hills in front. Only to see the glass on something light."""
    import random
    rnd, (w, h) = random.Random(7), size
    def noise(cells, soft):
        img = Image.new('L', cells)
        img.putdata([rnd.randrange(256) for _ in range(cells[0] * cells[1])])
        return img.resize(size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(soft))
    back = Image.new('RGB', (1, h))
    back.putdata([tuple(round(a + (b - a) * min(1, y / (h * .62)) ** 1.15) for a, b in zip((36, 108, 178), (168, 206, 222))) for y in range(h)])
    back = back.resize(size)
    puff = Image.blend(Image.blend(noise((4, 20), 40), noise((9, 50), 18), .4), Image.blend(noise((26, 130), 7), noise((70, 350), 3), .4), .30)
    fade = Image.new('L', (1, h))
    fade.putdata([max(0, min(255, round(255 * (1 - abs(y / h - .43) / .13)))) for y in range(h)])
    fade = fade.resize(size)
    mask = Image.composite(puff.point(lambda v: max(0, min(230, (v - 126) * 5.5))), Image.new('L', size), fade).filter(ImageFilter.GaussianBlur(4))
    back.paste((255, 240, 228), (0, 0), mask)
    front = Image.new('RGBA', size)
    grain = Image.blend(noise((60, 156), 2), noise((300, 780), 1), .5)
    for base, high, low, tint, far in ((.455, .035, (52, 92, 96), (96, 142, 150), 1.7), (.62, .035, (18, 60, 34), (86, 150, 62), .9), (.76, .05, (12, 34, 22), (190, 74, 46), 1.4)):
        ridge = [h * (base + high * (math.sin(x / w * far * 3 + base * 40) + .35 * math.sin(x / w * far * 11 + base * 9))) for x in range(w)]
        hill = Image.new('L', size)
        from PIL import ImageDraw
        ImageDraw.Draw(hill).polygon([(0, h), *((x, ridge[x]) for x in range(w)), (w, h)], fill=255)
        lit = Image.new('L', (1, h))
        lit.putdata([max(0, min(255, round(255 * (1 - (y / h - base + high) / .24)))) for y in range(h)])
        lit = Image.blend(lit.resize(size), grain, .35)
        front.paste(Image.composite(Image.new('RGB', size, tint), Image.new('RGB', size, low), lit), (0, 0), hill.filter(ImageFilter.GaussianBlur(.8)))
    return back.convert('RGBA'), front


walls = []
for key, name in WALLS:
    if key == 'sky':
        back, front = sky()
    else:
        back = Image.open(repo / f'assets/wallpapers/{key}-back.webp').convert('RGBA')
        front = Image.open(repo / f'assets/wallpapers/{key}-front.webp').convert('RGBA').resize(back.size)
    whole = Image.alpha_composite(back, front).convert('RGB').resize((600, 1560), Image.LANCZOS)
    out = io.BytesIO()
    whole.save(out, 'JPEG', quality=80)
    found = hues(whole)
    soft = io.BytesIO()
    whole.resize((90, 234)).filter(ImageFilter.GaussianBlur(9)).point(lambda v: v * 0.62).save(soft, 'JPEG', quality=80)
    if not found:
        one, multi = ['#FFFFFF'], ['#FFFFFF', '#C9D3E6', '#FFFFFF']
    else:
        main = found[0]
        one = [tone(main, 0.86, 0.85), tone(main, 0.74, 0.75)]
        wide = found[:3] if len(found) > 1 else [main]
        # A picture of one colour only: its neighbours on the colour circle make up the three.
        while len(wide) < 3:
            wide.append(main + (55 if len(wide) == 1 else -55))
        multi = [tone(h, 0.78, 0.9) for h in wide]
    parts = {}
    for part, img in (('back', back), ('front', front)):
        out2 = io.BytesIO()
        img.resize((600, 1560), Image.LANCZOS).save(out2, 'WEBP', quality=82)
        parts[part] = 'data:image/webp;base64,' + base64.b64encode(out2.getvalue()).decode()
    # Where the picture's front begins, from its top: 0 to 1; 1 when there is none.
    rows = front.getchannel('A').resize((60, 312))
    rise = next((y / 312 for y in range(312) if sum(rows.getpixel((x, y)) > 60 for x in range(60)) > 3), 1)
    thumb = io.BytesIO()
    whole.resize((120, 312)).save(thumb, 'JPEG', quality=80)
    walls.append({**parts, 'thumb': 'data:image/jpeg;base64,' + base64.b64encode(thumb.getvalue()).decode(), 'rise': round(rise, 3), 'name': name, 'src': 'data:image/jpeg;base64,' + base64.b64encode(out.getvalue()).decode(), 'soft': 'data:image/jpeg;base64,' + base64.b64encode(soft.getvalue()).decode(), 'one': one, 'multi': multi})

face = json.loads((repo / 'src/lockscreen/faces/soft.json').read_text())
glyphs = {}
for ch in '0123456789:':
    glyphs[ch] = face[ch]

page = (pathlib.Path(__file__).parent / (sys.argv[2] if len(sys.argv) > 2 else 'page.html')).read_text()
page = page.replace('/*FIGURES*/', (pathlib.Path(__file__).parent / 'figures.js').read_text())
if 'w.src' not in page.replace('w.src}', ''):
    # That page draws the picture in two parts; of the whole only the small one in the row is needed.
    for w, (key, _) in zip(walls, WALLS):
        small = io.BytesIO()
        Image.open(io.BytesIO(base64.b64decode(w['src'].split(',')[1]))).resize((120, 312)).save(small, 'JPEG', quality=80)
        w['src'] = 'data:image/jpeg;base64,' + base64.b64encode(small.getvalue()).decode()
for w in walls:
    for part in ('back', 'thumb'):
        if f'w.{part}' not in page:
            del w[part]
page = page.replace('/*WALLS*/[]', json.dumps(walls)).replace('/*GLYPHS*/{}', json.dumps(glyphs))
pathlib.Path(sys.argv[1]).write_text(page)
for w in walls:
    print(w['name'], w['one'], w['multi'])
