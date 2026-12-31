// The clock's figures, after the proportions measured on Apple's own lock screen picture: narrow, flat ends, sharp
// corners, one pen width. Drawn out, only the straight parts get longer. `w`, `h` are the whole figure's, `s` the pen's width.
const WIDE = { ':': 0.33, 4: 1.04, 7: 0.94 };
const wideOf = (ch, w, s) => (ch === ':' ? s * 1.18 : ch === '1' ? s * 2.14 : w * (WIDE[ch] || 1));
/** Room between two figures, as a part of a figure's width: 4 and 1 lean towards each other. */
const gapOf = (a, b) => (b === undefined ? 0 : a === ':' || b === ':' ? 0.105 : b === '1' ? 0.03 : b === '4' || a === '4' ? 0.06 : a === '7' ? 0.05 : 0.13);
function figure(q, ch, w, h, s) {
  const W = w - s, H = h - s, K = 0.575, bend = (top) => Math.min(W * 0.54, top), CUT = h * 0.287 - s / 2;
  const poly = (list) => { q.beginPath(); list.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); q.closePath(); };
  if (ch === ':') { const r = s * 0.59; for (const y of [0.296, 0.709]) { q.beginPath(); q.arc(r, h * y, r, 0, 7); q.fill(); } return; }
  if (ch === '1') { const x = w - s; poly([[x, 0], [w, 0], [w, h], [x, h], [x, s], [0, s * 1.97], [0, s * 1.13]]); q.fill(); return; }
  if (ch === '4') {
    const r = w - s * 0.52, l = r - s, t = h * 0.738, a = l - s * 0.69, f = t + s * 0.88, k = a / (t - s * 0.1), i = s * 0.88, y = t - (l - i) / k;
    poly([[a, 0], [r, 0], [r, t], [w, t], [w, f], [r, f], [r, h], [l, h], [l, f], [0, f], [0, t - s * 0.1]]); q.moveTo(l, Math.max(s, y)); q.lineTo(l, t); q.lineTo(i, t); q.closePath(); q.fill('evenodd'); return;
  }
  if (ch === '7') { const b = s * 0.92, x = w * 0.16; poly([[0, 0], [w, 0], [w, b], [x + s * 1.06, h], [x, h], [w - s * 1.08, b], [0, b]]); q.fill(); return; }
  q.save(); q.translate(s / 2, s / 2); q.lineWidth = s; q.lineCap = 'butt'; q.lineJoin = 'miter'; q.miterLimit = 20; q.beginPath();
  const over = (x0, y0, x1, y1) => q.bezierCurveTo(x0, y0 + (y1 - y0) * K, x1 + (x0 - x1) * K, y1, x1, y1);
  const down = (x0, y0, x1, y1) => q.bezierCurveTo(x0 + (x1 - x0) * K, y0, x1, y1 + (y0 - y1) * K, x1, y1);
  const ring = (a, b, t, f) => { const m = (a + b) / 2, r = Math.min((b - a) * 0.54, (f - t) / 2); q.moveTo(a, t + r); over(a, t + r, m, t); down(m, t, b, t + r); q.lineTo(b, f - r); over(b, f - r, m, f); down(m, f, a, f - r); q.closePath(); };
  const M = H * 0.475;
  if (ch === '0') ring(0, W, 0, H);
  else if (ch === '2') { const r = bend(H * 0.28); q.moveTo(0, Math.max(r, CUT)); q.lineTo(0, r); over(0, r, W / 2, 0); down(W / 2, 0, W, r); const y = r + (H - r) * 0.16; q.lineTo(W, y); q.bezierCurveTo(W, y + (H - y) * 0.30, W * 0.06, y + (H - y) * 0.62, s * 0.02, H); q.lineTo(w, H); }
  else if (ch === '3') { const r = bend(M / 2), l = bend((H - M) / 2), e = W * 0.97; q.moveTo(0, Math.max(r, CUT)); q.lineTo(0, r); over(0, r, W / 2, 0); down(W / 2, 0, e, r); q.lineTo(e, M - r); over(e, M - r, W * 0.48, M); q.lineTo(W * 0.26, M); q.stroke(); q.beginPath(); q.moveTo(W * 0.26, M); q.lineTo(W * 0.48, M); down(W * 0.48, M, W, M + l); q.lineTo(W, H - l); over(W, H - l, W / 2, H); down(W / 2, H, 0, H - l); q.lineTo(0, Math.min(H - l, H - CUT)); }
  else if (ch === '5') { const t = H * 0.36, l = bend((H - t) / 2); q.moveTo(W + s * 0.3, 0); q.lineTo(W * 0.03, 0); q.lineTo(0, t + l * 0.75); q.stroke(); q.beginPath(); q.moveTo(0, t + l * 0.75); q.bezierCurveTo(W * 0.06, t + l * 0.2, W * 0.26, t, W * 0.52, t); down(W * 0.52, t, W, t + l); q.lineTo(W, H - l); over(W, H - l, W / 2, H); down(W / 2, H, 0, H - l); q.lineTo(0, Math.min(H - l, H - CUT)); }
  else if (ch === '6' || ch === '9') { if (ch === '9') { q.translate(W, H); q.rotate(Math.PI); } const r = bend(H * 0.28); q.moveTo(W, Math.max(r, CUT)); q.lineTo(W, r); over(W, r, W / 2, 0); down(W / 2, 0, 0, r); q.lineTo(0, H - r); q.stroke(); q.beginPath(); ring(0, W, H * 0.36, H); }
  else if (ch === '8') { ring(W * 0.04, W * 0.96, 0, M); q.stroke(); q.beginPath(); ring(0, W, M, H); }
  q.stroke(); q.restore();
}
