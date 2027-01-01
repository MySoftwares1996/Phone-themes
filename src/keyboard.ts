import { requireOptionalNativeModule } from 'expo';

import { LauncherKit } from '../modules/launcher-kit';
import { readKept, setKept } from './settings/kept';

type Native = {
  id(): string;
  state(): 'off' | 'on' | 'chosen';
  openList(): void;
  choose(): void;
  /** Whether it may see the phone's screenshots and recordings; missing in APKs before that. */
  seesPictures?(): boolean;
  askPictures?(): void;
  /** It keeps what was copied, and knows short words. Missing in older APKs. */
  hasClips?(): boolean;
  options(): string;
  setFlag(key: string, on: boolean): void;
  setWord(key: string, value: string): void;
  forget(): void;
};

/** The theme's own keyboard (modules/keyboard). Missing in older builds of the app. */
export const Keyboard = requireOptionalNativeModule<Native>('Keyboard');

export const LANGUAGES = { en: 'English', te: 'తెలుగు', hi: 'हिन्दी' } as const;
export type Language = keyof typeof LANGUAGES;

export type KeyboardOptions = {
  languages: Language[];
  offers: boolean;
  mends: boolean;
  capitals: boolean;
  slides: boolean;
  dots: boolean;
  bubbles: boolean;
  learns: boolean;
  marks: boolean;
  digits: boolean;
  /** A sign on each letter under the top row (needs an app from 1 January 2027 on). */
  symbols: boolean;
  shots: boolean;
  clips: boolean;
  sound: boolean;
  feel: 'off' | 'soft' | 'strong';
  look: 'phone' | 'light' | 'dark';
  size: 'small' | 'normal' | 'large';
};
/** The same as in Options.kt. */
export const USUAL: KeyboardOptions = {
  languages: ['en', 'te', 'hi'],
  offers: true, mends: true, capitals: true, slides: true, dots: true, bubbles: true, learns: true, marks: true, digits: true, symbols: true, shots: true, clips: true, sound: false,
  feel: 'soft', look: 'phone', size: 'normal',
};

export function readKeyboard(): KeyboardOptions {
  try {
    const saved = JSON.parse(Keyboard?.options() || '{}') as Record<string, unknown>;
    const out = { ...USUAL } as Record<string, unknown>;
    for (const [key, usual] of Object.entries(USUAL)) if (typeof saved[key] === typeof usual) out[key] = saved[key];
    const languages = String(saved.languages ?? '').split(',').filter((l): l is Language => l in LANGUAGES);
    return { ...(out as KeyboardOptions), languages: languages.length ? languages : USUAL.languages };
  } catch {
    return USUAL;
  }
}

export function saveKeyboard(part: Partial<KeyboardOptions>) {
  for (const [key, value] of Object.entries(part)) {
    if (typeof value === 'boolean') Keyboard?.setFlag(key, value);
    else Keyboard?.setWord(key, Array.isArray(value) ? value.join(',') : value);
  }
}

/** Short words of one's own and what they stand for, in the order they were made. */
export type Short = { short: string; full: string };
export const SHORT_MAX = 20;
export const FULL_MAX = 500;
/** Without spaces or signs: the keyboard looks at one word. */
export const shortWord = (typed: string) => typed.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]/gu, '').slice(0, SHORT_MAX);

export function readShorts(): Short[] {
  try {
    const options = JSON.parse(Keyboard?.options() || '{}') as { shorts?: string };
    const saved = JSON.parse(options.shorts || '{}') as Record<string, unknown>;
    return Object.entries(saved).flatMap(([short, full]) => (shortWord(short) === short && typeof full === 'string' && full ? [{ short, full }] : []));
  } catch {
    return [];
  }
}

export const saveShorts = (shorts: Short[]) => Keyboard?.setWord('shorts', JSON.stringify(Object.fromEntries(shorts.map((s) => [s.short.toLowerCase(), s.full]))));

const BEFORE = 'keyboardBefore';

/**
 * The keyboard for every app. With the launcher's service on, one tap is enough; else Android's own list or question comes up.
 * What was used until now is kept for the way back.
 */
export function turnOn(): 'done' | 'asked' {
  if (!Keyboard) return 'asked';
  const now = LauncherKit?.keyboardInUse?.() ?? '';
  if (now && now !== Keyboard.id()) setKept(BEFORE, now);
  if (LauncherKit?.putKeyboard?.(Keyboard.id())) return 'done';
  if (Keyboard.state() === 'off') Keyboard.openList();
  else Keyboard.choose();
  return 'asked';
}

/** Back to the keyboard of before. */
export function turnOff(): 'done' | 'asked' {
  const before = readKept(BEFORE);
  if (before && LauncherKit?.putKeyboard?.(before)) return 'done';
  Keyboard?.choose();
  return 'asked';
}
