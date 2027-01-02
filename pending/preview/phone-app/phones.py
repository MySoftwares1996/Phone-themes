# phones.py <out.png> <in a row> <case>-<light|dark>=<title> …: the drawn pages as rounded phones with a title over each, for the owner. Drawn with SCALE=2.
import os, sys
from PIL import Image, ImageDraw, ImageFont
out, cols, *show = sys.argv[1:]; cols = int(cols); show = [s.split('=', 1) for s in show]
W, GAP, HEAD = 540, 56, 74
first = Image.open(f'outdial/new/{show[0][0]}.png'); H = round(W * first.height / first.width); rows = -(-len(show) // cols)
page = Image.new('RGB', (cols * W + (cols + 1) * GAP, rows * (H + HEAD) + (rows + 1) * GAP - GAP // 2), '#E9EBF0')
d = ImageDraw.Draw(page); font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 30)
mask = Image.new('L', (W * 2, H * 2), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, W * 2 - 1, H * 2 - 1), 116, fill=255); mask = mask.resize((W, H), Image.LANCZOS)
for i, (name, title) in enumerate(show):
    x = GAP + (i % cols) * (W + GAP); y = GAP // 2 + (i // cols) * (H + HEAD + GAP)
    d.text((x + W / 2, y + HEAD / 2 + 4), title, font=font, fill='#1C1C22', anchor='mm')
    d.rounded_rectangle((x - 5, y + HEAD - 5, x + W + 4, y + HEAD + H + 4), 62, fill='#14141A')
    page.paste(Image.open(f'outdial/new/{name}.png').convert('RGB').resize((W, H), Image.LANCZOS), (x, y + HEAD), mask)
page.save(out, optimize=True); print(page.size, os.path.getsize(out))
