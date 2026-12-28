import {nameToT9} from './dial';

/** Where the typed digits appear in a phone number, as [start, end) in the original text (spaces and dashes skipped). */
export function digitRange(query: string, text: string): [number, number] | null {
  const q = query.replace(/\D/g, '');
  if (!q) return null;
  const at: number[] = [];
  let digits = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch >= '0' && ch <= '9') {
      digits += ch;
      at.push(i);
    }
  }
  const i = digits.indexOf(q);
  if (i < 0) return null;
  return [at[i], at[i + q.length - 1] + 1];
}

/** Where keypad digits match a name through its letters ("266" matches "Ann" in "Ann Lee"), as [start, end). */
export function t9Range(query: string, name: string): [number, number] | null {
  const q = query.replace(/\D/g, '');
  if (!q) return null;
  const at: number[] = [];
  let t9 = '';
  for (let i = 0; i < name.length; i++) {
    const k = nameToT9(name[i]);
    if (k) {
      t9 += k;
      at.push(i);
    }
  }
  const i = t9.indexOf(q);
  if (i < 0) return null;
  return [at[i], at[i + q.length - 1] + 1];
}

/** Splits text into [before, match, after] for bold highlighting. */
export function splitAt(text: string, range: [number, number] | null): [string, string, string] {
  if (!range) return [text, '', ''];
  return [text.slice(0, range[0]), text.slice(range[0], range[1]), text.slice(range[1])];
}
