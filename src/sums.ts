/** The answer to a sum typed into Search ("250*4", "1,200 + 18%"), worked out on the phone. Null when it is not one. */
export function answer(text: string): number | null {
  const words = text.replace(/[\s,]/g, '').replace(/[x×]/gi, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/=$/, '');
  // Digits and signs only, with at least one sign between two numbers: a phone number or a word is not a sum.
  if (words.length > 60 || !/^[\d.+\-*/()%]+$/.test(words) || !/[\d%)][+\-*/]/.test(words)) return null;
  const parts = words.match(/\d*\.?\d+|\d+\.|./g)!;
  let at = 0;
  const take = (sign: string) => (parts[at] === sign ? (at++, true) : false);
  // A number, a bracket or a minus before one. `percent` says it ended in %.
  const one = (): { v: number; percent: boolean } => {
    if (take('-')) {
      const next = one();
      return { ...next, v: -next.v };
    }
    let v: number;
    if (take('(')) {
      v = sum();
      if (!take(')')) return { v: NaN, percent: false };
    } else v = /^\d|^\.\d/.test(parts[at] ?? '') ? Number(parts[at++]) : NaN;
    return take('%') ? { v: v / 100, percent: true } : { v, percent: false };
  };
  const product = () => {
    let { v, percent } = one();
    for (;;) {
      if (take('*')) v *= one().v;
      else if (take('/')) v /= one().v;
      else return { v, percent };
      percent = false;
    }
  };
  function sum(): number {
    let v = product().v;
    for (;;) {
      const sign = take('+') ? 1 : take('-') ? -1 : 0;
      if (!sign) return v;
      const next = product();
      // As on a phone's calculator, "500 + 18%" adds 18% of the 500.
      v += sign * (next.percent ? v * next.v : next.v);
    }
  }
  const v = sum();
  return at === parts.length && Number.isFinite(v) && Math.abs(v) < 1e15 ? Number(v.toFixed(8)) : null;
}
