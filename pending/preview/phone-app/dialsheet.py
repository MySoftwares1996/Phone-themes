# dialsheet.py <out.png> <dir> <mode> <cols> case…: pictures side by side, each with its name over it.
import sys
from PIL import Image, ImageDraw, ImageFont
out, d, mode, cols, *names = sys.argv[1:]; cols = int(cols)
ims = [(n, Image.open(f'outdial/{d}/{n}-{mode}.png').convert('RGB')) for n in names]
w = max(i.width for _, i in ims); h = max(i.height for _, i in ims); rows = (len(ims) + cols - 1) // cols
s = Image.new('RGB', (cols * (w + 14) + 14, rows * (h + 40) + 14), (120, 120, 126)); dr = ImageDraw.Draw(s); f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 18)
for k, (n, i) in enumerate(ims):
    x = 14 + (k % cols) * (w + 14); y = 8 + (k // cols) * (h + 40); dr.text((x, y), n, font=f, fill='white'); s.paste(i, (x, y + 26))
s.save(out)
