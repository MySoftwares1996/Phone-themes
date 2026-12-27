/** The editable contact model shared by the contact page and the app's own editor. Pure, unit-tested. */

export interface MultiItem {
  id: number; // data row id, <= 0 for a new row
  value: string;
  type: number;
  label: string | null; // only for type 0 (custom)
  also?: number[]; // the same value saved in another account: updated / removed together
  changed?: boolean;
}

export interface NameFields {
  id: number;
  prefix: string;
  given: string;
  middle: string;
  family: string;
  suffix: string;
  phoneticGiven: string;
  phoneticMiddle: string;
  phoneticFamily: string;
}

export interface SingleText {
  id: number;
  value: string;
}

export interface OrgFields {
  id: number;
  company: string;
  title: string;
}

export interface Account {
  type: string | null;
  name: string | null;
  label: string;
  count?: number;
}

export interface Source {
  label: string;
  name: string | null;
  count: number;
  readOnly: boolean;
}

export type MultiKey = 'phones' | 'emails' | 'addresses' | 'websites' | 'events' | 'relations';
export const MULTI_KEYS: MultiKey[] = ['phones', 'emails', 'addresses', 'websites', 'events', 'relations'];

export interface ContactForm {
  contactId: number;
  rawContactId: number;
  anyRawContactId: number;
  displayName: string;
  photoUri: string | null;
  starred: boolean;
  ringtone: string | null;
  ringtoneTitle: string | null;
  account: Account | null;
  name: NameFields | null;
  nickname: SingleText | null;
  org: OrgFields | null;
  note: SingleText | null;
  phones: MultiItem[];
  emails: MultiItem[];
  addresses: MultiItem[];
  websites: MultiItem[];
  events: MultiItem[];
  relations: MultiItem[];
  sources: Source[];
}

/** An action another app added to the contact ("Voice call on WhatsApp"). kind: 0 message, 1 voice, 2 video. */
export interface ContactAppAction {
  id: number;
  mime: string;
  label: string;
  kind: number;
}
export interface ContactApp {
  pkg: string;
  name: string;
  icon: string | null;
  actions: ContactAppAction[];
}

/** Android's type codes for each kind, in the order the label picker shows them. */
export const TYPES: Record<MultiKey, [number, string][]> = {
  phones: [[2, 'Mobile'], [1, 'Home'], [3, 'Work'], [12, 'Main'], [4, 'Work fax'], [5, 'Home fax'], [6, 'Pager'], [7, 'Other']],
  emails: [[1, 'Home'], [2, 'Work'], [4, 'Mobile'], [3, 'Other']],
  addresses: [[1, 'Home'], [2, 'Work'], [3, 'Other']],
  websites: [[1, 'Homepage'], [4, 'Home'], [5, 'Work'], [2, 'Blog'], [3, 'Profile'], [7, 'Other']],
  events: [[3, 'Birthday'], [1, 'Anniversary'], [2, 'Other']],
  relations: [
    [14, 'Spouse'], [10, 'Partner'], [3, 'Child'], [8, 'Mother'], [5, 'Father'], [9, 'Parent'], [2, 'Brother'], [13, 'Sister'],
    [6, 'Friend'], [12, 'Relative'], [7, 'Manager'], [1, 'Assistant'], [4, 'Domestic partner'], [11, 'Referred by'],
  ],
};
export const DEFAULT_TYPE: Record<MultiKey, number> = {phones: 2, emails: 1, addresses: 1, websites: 1, events: 3, relations: 14};

export function typeName(key: MultiKey, type: number, label: string | null | undefined): string {
  if (type === 0) return label?.trim() || 'Custom';
  return TYPES[key].find(([t]) => t === type)?.[1] ?? (key === 'phones' ? 'Phone' : 'Other');
}

const blankName = (): NameFields => ({
  id: -1, prefix: '', given: '', middle: '', family: '', suffix: '', phoneticGiven: '', phoneticMiddle: '', phoneticFamily: '',
});

export function emptyForm(number?: string, account: Account | null = null): ContactForm {
  return {
    contactId: -1, rawContactId: -1, anyRawContactId: -1, displayName: '', photoUri: null, starred: false,
    ringtone: null, ringtoneTitle: null, account,
    name: blankName(), nickname: null, org: null, note: null,
    phones: number ? [{id: -1, value: number, type: DEFAULT_TYPE.phones, label: null}] : [],
    emails: [], addresses: [], websites: [], events: [], relations: [], sources: [],
  };
}

/** Fills the optional parts so the editor can bind every field. */
export function complete(f: ContactForm): ContactForm {
  return {
    ...f,
    name: f.name ?? blankName(),
    nickname: f.nickname ?? {id: -1, value: ''},
    org: f.org ?? {id: -1, company: '', title: ''},
    note: f.note ?? {id: -1, value: ''},
  };
}

/** "Dr Vishnu K Marri, Accounts" — the same order Android uses to build a display name. */
export function displayNameOf(n: NameFields | null | undefined): string {
  if (!n) return '';
  const main = [n.prefix, n.given, n.middle, n.family].map(s => s.trim()).filter(Boolean).join(' ');
  const suffix = n.suffix.trim();
  return suffix ? (main ? `${main}, ${suffix}` : suffix) : main;
}

/** Any character that isn't an ASCII digit, space or punctuation counts as a letter (works for Telugu, Hindi…). */
const letterish = (c: string) => c !== '' && !/[0-9!-/:-@[-`{-~\s]/.test(c);

/** "Ravi Kumar (City Hospital)" as the name and, on a line of its own, what is in the brackets. */
export function nameAndPlace(title: string): [string, string] {
  const found = /^(.*\S)\s*\(([^()]+)\)\s*$/.exec(title);
  return found ? [found[1], found[2].trim()] : [title, ''];
}

export function initialsOf(name: string): string {
  const inWords = (s: string) => s.trim().split(/\s+/).filter(w => letterish(w.charAt(0)));
  // What is in brackets says where they are from, not who they are.
  const plain = inWords(name.replace(/\([^)]*\)|\[[^\]]*\]/g, ' '));
  const words = plain.length ? plain : inWords(name);
  if (words.length === 0) return '';
  const first = words[0].charAt(0);
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
  return (first + last).toUpperCase();
}

const itemIds = (it: MultiItem) => [...(it.id > 0 ? [it.id] : []), ...(it.also ?? [])];
const sameItem = (a: MultiItem, b: MultiItem) =>
  a.value.trim() === b.value.trim() && a.type === b.type && (a.type !== 0 || (a.label ?? '') === (b.label ?? ''));

/** The JSON native saveContact() takes: unchanged rows are marked so, and rows the user removed are listed by id. */
export function toSaveJson(
  original: ContactForm | null,
  edited: ContactForm,
  extras: {newPhoto?: string | null; removePhoto?: boolean; ringtoneChanged?: boolean} = {},
): Record<string, unknown> {
  const removed: number[] = [];
  const out: Record<string, unknown> = {...edited, ...extras};
  for (const key of MULTI_KEYS) {
    const before = new Map((original?.[key] ?? []).filter(i => i.id > 0).map(i => [i.id, i]));
    const keep = new Set<number>();
    out[key] = edited[key]
      .filter(i => i.id > 0 || i.value.trim() !== '')
      .map(i => {
        if (i.id > 0) keep.add(i.id);
        const was = before.get(i.id);
        return {...i, value: i.value.trim(), changed: !was || !sameItem(was, i)};
      });
    before.forEach((item, id) => {
      if (!keep.has(id)) removed.push(...itemIds(item));
    });
  }
  out.removed = removed;
  return out;
}

export function hasContent(f: ContactForm): boolean {
  const n = f.name;
  return (
    (n != null && [n.prefix, n.given, n.middle, n.family, n.suffix].some(s => s.trim() !== '')) ||
    (f.org != null && (f.org.company.trim() !== '' || f.org.title.trim() !== '')) ||
    MULTI_KEYS.some(k => f[k].some(i => i.value.trim() !== ''))
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "1990-05-21" -> "21 May 1990", "--05-21" -> "21 May"; anything else is shown as stored. */
export function formatEventDate(s: string): string {
  const m = /^(\d{4}|-)-(\d{2})-(\d{2})/.exec(s.trim());
  if (!m) return s;
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return s;
  return `${day} ${MONTHS[month - 1]}${m[1] === '-' ? '' : ` ${m[1]}`}`;
}

/** Accepts 2026-05-21, 21/05/2026, 21-05-2026, 21.05.2026 or 21/05 (no year) and returns Android's stored form. */
export function normalizeEventDate(input: string): string | null {
  const s = input.trim();
  const two = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  // The month's own length; without a year, 29 February is allowed.
  const valid = (d: number, m: number, y = 2000) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m && valid(Number(m[3]), Number(m[2]), Number(m[1]))) return `${m[1]}-${two(Number(m[2]))}-${two(Number(m[3]))}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m && valid(Number(m[1]), Number(m[2]), Number(m[3]))) return `${m[3]}-${two(Number(m[2]))}-${two(Number(m[1]))}`;
  m = /^(\d{1,2})[/.-](\d{1,2})$/.exec(s);
  if (m && valid(Number(m[1]), Number(m[2]))) return `--${two(Number(m[2]))}-${two(Number(m[1]))}`;
  m = /^--(\d{2})-(\d{2})$/.exec(s);
  if (m && valid(Number(m[2]), Number(m[1]))) return s;
  return null;
}
