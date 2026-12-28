function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The colour `t` (0..1) of the way down a list of colours, with the given opacity. */
export function mix(colors: string[], t: number, alpha = 1): string {
  const at = colors.length === 1 ? 0 : Math.min(colors.length - 1.0001, Math.max(0, t * (colors.length - 1)));
  const i = Math.floor(at);
  const f = at - i;
  const a = hexToRgb(colors[i]);
  const b = hexToRgb(colors[Math.min(colors.length - 1, i + 1)]);
  return `rgba(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')},${alpha})`;
}
