/** What an `rgba(...)` colour looks like laid over a solid one, as `rgba` with the given opacity. */
export function over(rgba: string, base: readonly [number, number, number], alpha: number) {
  const [r, g, b, a = 1] = (rgba.match(/[\d.]+/g) ?? []).map(Number);
  const mix = (top: number, under: number) => Math.round(top * a + under * (1 - a));
  return `rgba(${mix(r, base[0])},${mix(g, base[1])},${mix(b, base[2])},${alpha})`;
}
