/** A small picture out of a PNG file's bytes, for its colours: React Native itself gives no pixels. Red, green, blue and alpha, row by row. */
export type Pixels = { width: number; height: number; data: Uint8Array };

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function bytesOf(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let held = 0;
  let at = 0;
  for (const c of clean) {
    bits = ((bits << 6) | LETTERS.indexOf(c)) & 0xffffff;
    held += 6;
    if (held >= 8) {
      held -= 8;
      out[at++] = (bits >> held) & 255;
    }
  }
  return out;
}

/** One Huffman code: how many symbols there are of each length, and the symbols in order. */
type Code = { counts: number[]; symbols: number[] };
function codeOf(lengths: number[]): Code {
  const counts: number[] = Array(16).fill(0);
  for (const l of lengths) counts[l]++;
  counts[0] = 0;
  const symbols = lengths.map((_, i) => i).filter((i) => lengths[i] > 0).sort((a, b) => lengths[a] - lengths[b] || a - b);
  return { counts, symbols };
}

const LENGTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const BACKS = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const BACK_BITS = BACKS.map((_, i) => Math.max(0, (i >> 1) - 1));
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const FIXED = codeOf(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)));
const FIXED_BACK = codeOf(Array(30).fill(5));

/** Deflate undone (RFC 1951). `size`: how many bytes come out of it. */
export function inflate(from: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size);
  let done = 0;
  let at = 0;
  let bit = 0;
  const one = () => {
    if (at >= from.length) throw new Error('cut off');
    const b = (from[at] >> bit) & 1;
    if (++bit === 8) {
      bit = 0;
      at++;
    }
    return b;
  };
  const many = (n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++) v |= one() << i;
    return v;
  };
  const next = ({ counts, symbols }: Code) => {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let l = 1; l < 16; l++) {
      code |= one();
      if (code - counts[l] < first) return symbols[index + code - first];
      index += counts[l];
      first = (first + counts[l]) << 1;
      code <<= 1;
    }
    throw new Error('no such code');
  };
  const put = (byte: number) => {
    if (done >= size) throw new Error('too long');
    out[done++] = byte;
  };
  let last = 0;
  while (!last) {
    last = one();
    const kind = many(2);
    if (kind === 0) {
      if (bit) {
        bit = 0;
        at++;
      }
      const n = from[at] | (from[at + 1] << 8);
      at += 4;
      for (let i = 0; i < n; i++) put(from[at++]);
      continue;
    }
    if (kind === 3) throw new Error('no such block');
    let words = FIXED;
    let backs = FIXED_BACK;
    if (kind === 2) {
      const a = many(5) + 257;
      const b = many(5) + 1;
      const c = many(4) + 4;
      const short: number[] = Array(19).fill(0);
      for (let i = 0; i < c; i++) short[ORDER[i]] = many(3);
      const code = codeOf(short);
      const lengths: number[] = [];
      while (lengths.length < a + b) {
        const s = next(code);
        if (s < 16) lengths.push(s);
        else {
          const what = s === 16 ? lengths[lengths.length - 1] : 0;
          const times = s === 16 ? 3 + many(2) : s === 17 ? 3 + many(3) : 11 + many(7);
          for (let i = 0; i < times; i++) lengths.push(what);
        }
      }
      words = codeOf(lengths.slice(0, a));
      backs = codeOf(lengths.slice(a, a + b));
    }
    for (;;) {
      const s = next(words);
      if (s === 256) break;
      if (s < 256) {
        put(s);
        continue;
      }
      const length = LENGTHS[s - 257] + many(LENGTH_BITS[s - 257]);
      const d = next(backs);
      const back = BACKS[d] + many(BACK_BITS[d]);
      if (back > done) throw new Error('too far back');
      for (let i = 0; i < length; i++) put(out[done - back]);
    }
  }
  return out;
}

/** Null for anything but a plain PNG with 8 bits a colour. */
export function pixelsOf(base64: string): Pixels | null {
  try {
    const file = bytesOf(base64);
    const number = (i: number) => file[i] * 0x1000000 + ((file[i + 1] << 16) | (file[i + 2] << 8) | file[i + 3]);
    let width = 0;
    let height = 0;
    let each = 0;
    const parts: number[] = [];
    for (let at = 8; at + 8 <= file.length; ) {
      const long = number(at);
      const name = String.fromCharCode(...file.slice(at + 4, at + 8));
      const from = at + 8;
      if (name === 'IHDR') {
        width = number(from);
        height = number(from + 4);
        const kind = file[from + 9];
        each = kind === 6 ? 4 : kind === 2 ? 3 : 0;
        if (file[from + 8] !== 8 || !each || file[from + 12] !== 0 || width * height > 4096) return null;
      } else if (name === 'IDAT') for (let i = 0; i < long; i++) parts.push(file[from + i]);
      else if (name === 'IEND') break;
      at = from + long + 4;
    }
    if (!each) return null;
    const row = width * each;
    // Two bytes of zlib's own stand before it.
    const raw = inflate(Uint8Array.from(parts).slice(2), (row + 1) * height);
    const lines = new Uint8Array(row * height);
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      const filter = raw[y * (row + 1)];
      for (let i = 0; i < row; i++) {
        const left = i >= each ? lines[y * row + i - each] : 0;
        const up = y ? lines[(y - 1) * row + i] : 0;
        const corner = y && i >= each ? lines[(y - 1) * row + i - each] : 0;
        let add = 0;
        if (filter === 1) add = left;
        else if (filter === 2) add = up;
        else if (filter === 3) add = (left + up) >> 1;
        else if (filter === 4) {
          const p = left + up - corner;
          const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
          add = a <= b && a <= c ? left : b <= c ? up : corner;
        }
        lines[y * row + i] = raw[y * (row + 1) + 1 + i] + add;
      }
      for (let x = 0; x < width; x++) {
        for (let k = 0; k < 4; k++) data[(y * width + x) * 4 + k] = k < each ? lines[y * row + x * each + k] : 255;
      }
    }
    return { width, height, data };
  } catch {
    return null;
  }
}
