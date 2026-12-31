// The clock's figures as middle lines, drawn with one pen: a stroke is as wide everywhere, at any height. Drawn out,
// only the straight parts get longer; the bends keep their shape. `w` and `h` are the whole figure's, `s` the pen's width.
const WIDE = { 1: 0.76, ':': 0.36, 4: 1.06, 7: 0.96 };
const wideOf = (ch, w, s) => (ch === ':' ? s * 1.15 : w * (WIDE[ch] || 1));
function figure(q, ch, w, h, s) {
  const W = w - s, H = h - s, K = 0.60, R = Math.min(W * 0.60, H / 4);
  q.save(); q.translate(s / 2, s / 2); q.lineWidth = s; q.lineCap = 'butt'; q.lineJoin = 'miter'; q.miterLimit = 20;
  q.beginPath(); q.rect(-s / 2, -s / 2, w, h); q.clip(); q.beginPath();
  // From a side to the top or the foot of a bend, and back.
  const over = (x0, y0, x1, y1) => q.bezierCurveTo(x0, y0 + (y1 - y0) * K, x1 + (x0 - x1) * K, y1, x1, y1);
  const down = (x0, y0, x1, y1) => q.bezierCurveTo(x0 + (x1 - x0) * K, y0, x1, y1 + (y0 - y1) * K, x1, y1);
  const ring = (a, b, t, f) => { const m = (a + b) / 2, r = Math.min((b - a) * 0.60, (f - t) / 2); q.moveTo(a, t + r); over(a, t + r, m, t); down(m, t, b, t + r); q.lineTo(b, f - r); over(b, f - r, m, f); down(m, f, a, f - r); q.closePath(); };
  const M = H * 0.475;
  if (ch === '0') ring(0, W, 0, H);
  else if (ch === '1') { const x = W, f = Math.min(W * 0.95 + s * 0.45, h * 0.5); q.moveTo(x, -s); q.lineTo(x, H + s); q.stroke(); q.beginPath(); q.rect(-s, -s / 2, x + s, h); q.clip(); q.beginPath(); const y = -s * 0.23; q.moveTo(x - f - s * 0.1, y + (f + s * 0.1) * 0.66); q.lineTo(x + s * 0.2, y - s * 0.13); }
  else if (ch === '2') { const r = Math.min(W * 0.60, H * 0.3); q.moveTo(0, r * 0.98); over(0, r, W / 2, 0); down(W / 2, 0, W, r); const l = H - r; q.bezierCurveTo(W, r + l * 0.36, W * 0.70, r + l * 0.50, W * 0.42, r + l * 0.70); q.bezierCurveTo(W * 0.20, r + l * 0.86, s * 0.06, r + l * 0.90, s * 0.02, H); q.lineTo(w, H); }
  else if (ch === '3') { const r = Math.min(W * 0.56, M / 2), l = Math.min(W * 0.60, (H - M) / 2), e = W * 0.95; q.moveTo(W * 0.03, r * 0.95); over(W * 0.03, r, W / 2, 0); down(W / 2, 0, e, r); q.lineTo(e, M - r); over(e, M - r, W * 0.46, M); q.lineTo(W * 0.30, M); q.stroke(); q.beginPath(); q.moveTo(W * 0.30, M); q.lineTo(W * 0.46, M); down(W * 0.46, M, W, M + l); q.lineTo(W, H - l); over(W, H - l, W / 2, H); down(W / 2, H, 0, H - l * 0.95); }
  else if (ch === '4') { const x = W * 0.74, y = H * 0.70 + s * 0.1; q.moveTo(w, y); q.lineTo(s * 0.12, y); q.lineTo(x - s * 0.04, -s * 0.12); q.stroke(); q.beginPath(); q.moveTo(x, -s); q.lineTo(x, H + s); }
  else if (ch === '5') { const t = H * 0.365, l = Math.min(W * 0.60, (H - t) / 2); q.moveTo(W * 0.96, 0); q.lineTo(W * 0.10, 0); q.lineTo(W * 0.04, t + l * 0.62); q.stroke(); q.beginPath(); q.moveTo(W * 0.04, t + l * 0.62); q.bezierCurveTo(W * 0.14, t + l * 0.18, W * 0.30, t, W * 0.50, t); down(W * 0.50, t, W, t + l); q.lineTo(W, H - l); over(W, H - l, W / 2, H); down(W / 2, H, 0, H - l * 0.95); }
  else if (ch === '6' || ch === '9') { if (ch === '9') { q.translate(W, H); q.rotate(Math.PI); } const r = Math.min(W * 0.60, H * 0.3), t = H * 0.40; q.moveTo(W * 0.96, r * 0.92); over(W * 0.96, r, W * 0.52, 0); down(W * 0.52, 0, 0, r * 1.05); q.lineTo(0, H - r); q.stroke(); q.beginPath(); ring(0, W, t, H); }
  else if (ch === '7') { q.moveTo(-s, 0); q.lineTo(W - s * 0.02, 0); q.bezierCurveTo(W - s * 0.1, H * 0.12, W * 0.38, H * 0.5, W * 0.26, H + s); }
  else if (ch === '8') { ring(W * 0.05, W * 0.95, 0, M); q.stroke(); q.beginPath(); ring(0, W, M, H); }
  if (ch === ':') { q.restore(); q.save(); const d = s * 1.15; for (const y of [0.30, 0.72]) { q.beginPath(); q.arc(d / 2, h * y, d / 2, 0, 7); q.fill(); } } else q.stroke();
  q.restore();
}
