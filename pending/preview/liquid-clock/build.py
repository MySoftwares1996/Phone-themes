"""Makes the Liquid Glass clock preview from the app's own wallpapers and clock figures. Usage: python3 build.py OUT.html"""
import base64, colorsys, io, json, math, pathlib, sys
from PIL import Image, ImageFilter

repo = pathlib.Path(__file__).resolve().parents[3]
WALLS = [('moonlight', 'Moonlight'), ('ocean', 'Ocean'), ('dusk', 'Dusk'), ('lagoon', 'Lagoon'), ('rose', 'Rose'), ('marigold', 'Marigold'), ('emerald', 'Emerald'), ('black', 'Black')]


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


walls = []
for key, name in WALLS:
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
    walls.append({**parts, 'rise': round(rise, 3), 'name': name, 'src': 'data:image/jpeg;base64,' + base64.b64encode(out.getvalue()).decode(), 'soft': 'data:image/jpeg;base64,' + base64.b64encode(soft.getvalue()).decode(), 'one': one, 'multi': multi})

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
page = page.replace('/*WALLS*/[]', json.dumps(walls)).replace('/*GLYPHS*/{}', json.dumps(glyphs))
pathlib.Path(sys.argv[1]).write_text(page)
for w in walls:
    print(w['name'], w['one'], w['multi'])
