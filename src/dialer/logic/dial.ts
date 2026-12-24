/** Number/name helpers for the keypad, search and caller matching. Pure, unit-tested. */

const T9: Record<string, string> = {
  a: '2', b: '2', c: '2', d: '3', e: '3', f: '3', g: '4', h: '4', i: '4', j: '5', k: '5', l: '5',
  m: '6', n: '6', o: '6', p: '7', q: '7', r: '7', s: '7', t: '8', u: '8', v: '8', w: '9', x: '9', y: '9', z: '9',
};

/** "Ann Lee" -> "266533" so a keypad query can be matched against names. */
export function nameToT9(name: string): string {
  let out = '';
  for (const ch of name.toLowerCase()) {
    if (ch >= '0' && ch <= '9') out += ch;
    else if (T9[ch]) out += T9[ch];
  }
  return out;
}

/** Digits and a leading/embedded '+', everything else dropped. */
export function digitsOnly(s: string): string {
  return s.replace(/[^\d+]/g, '');
}

export function isBlankNumber(n: string | null | undefined): boolean {
  return !n || digitsOnly(n).length === 0;
}

/** True when the typed digits match the number, or the T9 form of the name. */
export function matches(query: string, name: string, number: string): boolean {
  const q = digitsOnly(query);
  if (q.length === 0) return false;
  return digitsOnly(number).includes(q) || nameToT9(name).includes(q);
}

/** Same phone number across formats ("+91 98765 43210" == "098765 43210"); blank never matches. */
export function sameNumber(a: string, b: string): boolean {
  if (isBlankNumber(a) || isBlankNumber(b)) return false;
  const da = a.replace(/\D/g, '');
  const db = b.replace(/\D/g, '');
  const k = Math.min(10, da.length, db.length);
  if (k < 7) return da === db;
  return da.slice(-k) === db.slice(-k);
}

/** Light-weight display formatting for the most common shapes; anything else is shown as typed. */
export function formatNumber(n: string): string {
  const s = n.replace(/[\s()-]/g, '');
  let m = /^\+91(\d{5})(\d{5})$/.exec(s);
  if (m) return `+91 ${m[1]} ${m[2]}`;
  m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(s);
  if (m) return `+1 (${m[1]}) ${m[2]}-${m[3]}`;
  m = /^(\d{5})(\d{5})$/.exec(s);
  if (m) return `${m[1]} ${m[2]}`;
  return n;
}

/** Characters allowed when pasting into the keypad. */
export function cleanPasted(text: string): string {
  return text.replace(/[^\d+*#]/g, '').slice(0, 32);
}
