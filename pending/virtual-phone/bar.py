"""What the top of a screenshot shows, in dp. bar.py shot.png [dpi] -> the pill's box, its light edge, the bar's words."""
import sys, json
from PIL import Image
def read(p, D):
    im = Image.open(p).convert('RGB'); w, h = im.size; px = im.load(); cx = w // 2
    lum = lambda x, y: sum(px[x, y]) / 3
    black = lambda x, y: max(px[x, y]) <= 6
    # Down a column 30 dp left of the middle (no camera, no icon there while it is small): the longest black run.
    def run(x, top, end):
        best = (0, 0); y0 = None
        for y in range(int(top), int(end)):
            if black(x, y):
                if y0 is None: y0 = y
            else:
                if y0 is not None and y - y0 > best[1] - best[0]: best = (y0, y)
                y0 = None
        if y0 is not None and end - y0 > best[1] - best[0]: best = (y0, int(end))
        return best
    x = int(cx - 27 * D); a, b = run(x, 0, 330 * D)
    out = dict(top=round(a / D, 1), foot=round(b / D, 1), mid=round((a + b) / 2 / D, 1))
    if b - a > 8 * D:
        m = (a + b) // 2 if b - a < 40 * D else int(a + 14 * D)
        l = x
        while l > 1 and black(l - 1, m): l -= 1
        r = x
        while r < w - 2 and max(px[r + 1, m]) <= 6: r += 1
        if r < cx: r = 2 * cx - l
        out['wide'] = round((r - l) / D, 1)
        e = [max(lum(x, y) for y in range(max(0, a - int(2 * D)), a + 1)), max(lum(x, y) for y in range(b, min(h, b + int(2 * D)))), max(lum(q, m) for q in range(max(0, l - int(2 * D)), l + 1))]
        o = [lum(x, max(0, a - int(3.2 * D))), lum(x, min(h - 1, b + int(3.2 * D))), lum(max(0, l - int(3.2 * D)), m)]
        out['edge'] = [round(v) for v in e]; out['beyond'] = [round(v) for v in o]
    inside = sum(1 for q in range(int(cx - 50 * D), int(cx + 50 * D), 2) for y in range(int(a + 4), max(int(a + 5), int(b - 4)), 2) if max(px[q, y]) > 90 and abs(q - cx) > 13 * D) if b > a else 0
    out['inside'] = inside
    g = px[4, int(30 * D)]
    marks = lambda q0, q1: sum(1 for q in range(int(q0), int(q1), 2) for y in range(int(12 * D), int(36 * D), 2) if min(px[q, y]) > 200 or (sum(g) > 600 and max(px[q, y]) < 60))
    out['left'] = marks(10 * D, cx - 60 * D); out['right'] = marks(cx + 60 * D, w - 10 * D)
    return out
if __name__ == '__main__': print(json.dumps(read(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 3.0)))
