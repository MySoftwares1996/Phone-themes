import type { ClockWeight } from './config';
import { WEIGHTS } from './config';

/**
 * The iPhone-like figures, after the proportions measured on Apple's own pictures: narrow, flat ends, sharp corners, one pen
 * width. Drawn out, only the straight parts get longer, so a stroke is as wide at any height. Each comes as pieces for the glass:
 * "f" filled, "e" filled with a hole, "s" a line of the pen's width (see GlassField.kt).
 */
type Half = 'f' | 'e' | 's';
class Pen {
  readonly pieces: string[] = [];
  private d = '';
  constructor(private readonly x: number, private readonly y: number, private readonly turn?: { w: number; h: number }) {}
  private at(...n: number[]) {
    return n.map((v, i) => {
      const from = i % 2 ? this.y : this.x;
      const turned = this.turn ? (i % 2 ? this.turn.h : this.turn.w) - v : v;
      return +(from + turned).toFixed(2);
    }).join(' ');
  }
  move(x: number, y: number) { this.d += `M${this.at(x, y)}`; }
  line(x: number, y: number) { this.d += `L${this.at(x, y)}`; }
  curve(a: number, b: number, c: number, d: number, e: number, f: number) { this.d += `C${this.at(a, b, c, d, e, f)}`; }
  close() { this.d += 'Z'; }
  end(how: Half, pen = 0) {
    this.pieces.push(`${how} 1 1 0 0 ${+pen.toFixed(2)}|${this.d}`);
    this.d = '';
  }
}

const WIDE: Record<string, number> = { 4: 1.04, 7: 0.94 };
const wideOf = (ch: string, w: number, s: number) => (ch === ':' ? s * 1.18 : ch === '1' ? s * 2.14 : w * (WIDE[ch] ?? 1));
/** Room between two figures, as a part of a figure's width: 4 and 1 lean towards each other. */
const gapOf = (a: string, b?: string) => (b === undefined ? 0 : a === ':' || b === ':' ? 0.105 : b === '1' ? 0.03 : b === '4' || a === '4' ? 0.06 : a === '7' ? 0.05 : 0.13);

function figure(ch: string, x0: number, y0: number, w: number, h: number, s: number): string[] {
  const W = w - s;
  const H = h - s;
  const K = 0.575;
  const CUT = h * 0.287 - s / 2;
  const bend = (top: number) => Math.min(W * 0.54, top);
  const q = new Pen(x0, y0);
  const poly = (list: number[][]) => {
    list.forEach(([x, y], i) => (i ? q.line(x, y) : q.move(x, y)));
    q.close();
  };
  if (ch === ':') {
    const r = s * 0.59;
    const k = r * 0.5523;
    for (const part of [0.296, 0.709]) {
      const y = h * part;
      q.move(2 * r, y);
      q.curve(2 * r, y + k, r + k, y + r, r, y + r);
      q.curve(r - k, y + r, 0, y + k, 0, y);
      q.curve(0, y - k, r - k, y - r, r, y - r);
      q.curve(r + k, y - r, 2 * r, y - k, 2 * r, y);
      q.close();
      q.end('f');
    }
    return q.pieces;
  }
  if (ch === '1') {
    const x = w - s;
    poly([[x, 0], [w, 0], [w, h], [x, h], [x, s], [0, s * 1.97], [0, s * 1.13]]);
    q.end('f');
    return q.pieces;
  }
  if (ch === '4') {
    const r = w - s * 0.52;
    const l = r - s;
    const t = h * 0.738;
    const a = l - s * 0.69;
    const f = t + s * 0.88;
    const k = a / (t - s * 0.1);
    const i = s * 0.88;
    const y = t - (l - i) / k;
    poly([[a, 0], [r, 0], [r, t], [w, t], [w, f], [r, f], [r, h], [l, h], [l, f], [0, f], [0, t - s * 0.1]]);
    poly([[l, Math.max(s, y)], [l, t], [i, t]]);
    q.end('e');
    return q.pieces;
  }
  if (ch === '7') {
    const b = s * 0.92;
    const x = w * 0.16;
    poly([[0, 0], [w, 0], [w, b], [x + s * 1.06, h], [x, h], [w - s * 1.08, b], [0, b]]);
    q.end('f');
    return q.pieces;
  }
  // The rest are lines, from the middle of the pen. A 9 is a 6 turned round.
  const p = new Pen(x0 + s / 2, y0 + s / 2, ch === '9' ? { w: W, h: H } : undefined);
  const over = (ax: number, ay: number, bx: number, by: number) => p.curve(ax, ay + (by - ay) * K, bx + (ax - bx) * K, by, bx, by);
  const down = (ax: number, ay: number, bx: number, by: number) => p.curve(ax + (bx - ax) * K, ay, bx, by + (ay - by) * K, bx, by);
  const ring = (a: number, b: number, t: number, f: number) => {
    const m = (a + b) / 2;
    const r = Math.min((b - a) * 0.54, (f - t) / 2);
    p.move(a, t + r);
    over(a, t + r, m, t);
    down(m, t, b, t + r);
    p.line(b, f - r);
    over(b, f - r, m, f);
    down(m, f, a, f - r);
    p.close();
  };
  const stroke = () => p.end('s', s);
  const M = H * 0.475;
  if (ch === '0') ring(0, W, 0, H);
  else if (ch === '2') {
    const r = bend(H * 0.28);
    const y = r + (H - r) * 0.16;
    p.move(0, Math.max(r, CUT));
    p.line(0, r);
    over(0, r, W / 2, 0);
    down(W / 2, 0, W, r);
    p.line(W, y);
    p.curve(W, y + (H - y) * 0.3, W * 0.06, y + (H - y) * 0.62, s * 0.02, H);
    p.line(w, H);
  } else if (ch === '3') {
    const r = bend(M / 2);
    const l = bend((H - M) / 2);
    const e = W * 0.97;
    p.move(0, Math.max(r, CUT));
    p.line(0, r);
    over(0, r, W / 2, 0);
    down(W / 2, 0, e, r);
    p.line(e, M - r);
    over(e, M - r, W * 0.48, M);
    p.line(W * 0.26, M);
    stroke();
    p.move(W * 0.26, M);
    p.line(W * 0.48, M);
    down(W * 0.48, M, W, M + l);
    p.line(W, H - l);
    over(W, H - l, W / 2, H);
    down(W / 2, H, 0, H - l);
    p.line(0, Math.min(H - l, H - CUT));
  } else if (ch === '5') {
    const t = H * 0.36;
    const l = bend((H - t) / 2);
    p.move(W + s * 0.3, 0);
    p.line(W * 0.03, 0);
    p.line(0, t + l * 0.75);
    stroke();
    p.move(0, t + l * 0.75);
    p.curve(W * 0.06, t + l * 0.2, W * 0.26, t, W * 0.52, t);
    down(W * 0.52, t, W, t + l);
    p.line(W, H - l);
    over(W, H - l, W / 2, H);
    down(W / 2, H, 0, H - l);
    p.line(0, Math.min(H - l, H - CUT));
  } else if (ch === '8') {
    ring(W * 0.04, W * 0.96, 0, M);
    stroke();
    ring(0, W, M, H);
  } else {
    const r = bend(H * 0.28);
    p.move(W, Math.max(r, CUT));
    p.line(W, r);
    over(W, r, W / 2, 0);
    down(W / 2, 0, 0, r);
    p.line(0, H - r);
    stroke();
    ring(0, W, H * 0.36, H);
  }
  stroke();
  return p.pieces;
}

const PENS = [0.17, 0.275, 0.37];

export type Shape = {
  /** For the glass, in dp of a view that begins at `pad`. */
  parts: string[];
  wide: number;
  high: number;
  pen: number;
  /** Where each sign ends, in the same dp. */
  ends: number[];
};

/** The time in these figures, `high` dp tall and at most `maxWidth` wide; null for a sign they do not have. A taller clock fills the width no more than looks good. */
export function figures(text: string, { high, maxWidth, weight, pad }: { high: number; maxWidth: number; weight: ClockWeight; pad: number }): Shape | null {
  if (!text || !/^[0-9:]+$/.test(text)) return null;
  const pen = PENS[Math.max(0, WEIGHTS.indexOf(weight))];
  const signs = [...text];
  const sum = (w: number) => signs.reduce((a, ch, i) => a + wideOf(ch, w, w * pen) + w * gapOf(ch, signs[i + 1]), 0);
  // Measured on a screen 320 wide; on a wider one all of it is that much larger.
  const k = Math.min(1.25, maxWidth / 284);
  const w = Math.min(maxWidth / sum(1), (66 + Math.max(0, 150 - high / k) * 0.16) * k, high * 0.62);
  const s = w * pen;
  let x = pad;
  const parts: string[] = [];
  const ends: number[] = [];
  signs.forEach((ch, i) => {
    const wide = wideOf(ch, w, s);
    parts.push(...figure(ch, x, pad, wide, high, s));
    x += wide + w * gapOf(ch, signs[i + 1]);
    ends.push(+(x - (w * gapOf(ch, signs[i + 1])) / 2).toFixed(1));
  });
  return { parts, wide: x - pad, high, pen: s, ends };
}
