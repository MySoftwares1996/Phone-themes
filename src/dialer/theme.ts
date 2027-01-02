import {createContext, useContext} from 'react';
import {useColorScheme} from 'react-native';
import {usePhoneDark} from '../pixel/scheme';
import {usePrefs} from './prefs';

/**
 * The Phone app's colours are those of the newest iPhone: a white (by night black) page, grey fills, and that phone's own
 * blue, green and red.
 */

/** A soft colour glow of the aurora background: [x, y, size, colour, opacity] on a 420 × 920 phone frame. */
export type Blob = [number, number, number, string, number?];

export interface Palette {
  dark: boolean;
  /** A page of its own (calls, contacts, keypad). */
  bg: string;
  /** A page that lies under cards (settings, a contact's fields). */
  grouped: string;
  text: string;
  sub: string;
  faint: string;
  primary: string;
  onPrimary: string;
  /** The accent at low strength, for tinted buttons and chips. */
  tint: string;
  line: string;
  /** Grey fill: search fields, grey buttons, a row under the finger. */
  fill: string;
  fillStrong: string;
  /** A card with rows in it. */
  card: string;
  /** What slides over the swipe buttons: as opaque as the page. */
  solid: string;
  /** The round button at the end of a row, and a key of the keypad. */
  round: string;
  key: string;
  keyDown: string;
  glassTop: string;
  glassBottom: string;
  /** Floating glass: its colour over the blur, its colour where nothing is blurred, and its rim with the shadow under it. */
  glass: string;
  glassPlain: string;
  lift: string;
  /** Panels (sheets, menus, alerts) over the dimmed app. */
  sheet: string;
  /** A card inside such a panel. */
  sheetCard: string;
  scrim: string;
  aurora: Blob[];
  green: string;
  greenDeep: string;
  red: string;
  redDeep: string;
  missed: string;
  star: string;
  orange: string;
  purple: string;
  teal: string;
  pink: string;
  indigo: string;
  gray: string;
}

export const LIGHT: Palette = {
  dark: false,
  bg: '#FFFFFF',
  grouped: '#F2F2F7',
  text: '#000000',
  sub: '#7C7C82',
  faint: '#B9B9BF',
  primary: '#0088FF',
  onPrimary: '#FFFFFF',
  tint: 'rgba(0,136,255,0.13)',
  line: 'rgba(60,60,67,0.15)',
  fill: '#EEEEF1',
  fillStrong: '#E0E0E5',
  card: '#FFFFFF',
  solid: '#FFFFFF',
  round: '#F2F2F5',
  key: '#EBEBEE',
  keyDown: '#CFCFD5',
  glassTop: '#FFFFFF',
  glassBottom: '#FFFFFF',
  glass: 'rgba(255,255,255,0.44)',
  glassPlain: 'rgba(253,253,254,0.97)',
  lift: 'inset 0px 0px 0px 0.7px rgba(255,255,255,0.95), 0px 0px 1.5px rgba(0,0,0,0.14), 0px 6px 22px rgba(0,0,0,0.11)',
  sheet: '#F6F6FA',
  sheetCard: '#FFFFFF',
  scrim: 'rgba(0,0,0,0.26)',
  aurora: [],
  green: '#34C759',
  greenDeep: '#2DB84F',
  red: '#FF383C',
  redDeep: '#F02D31',
  missed: '#FF383C',
  star: '#FFC400',
  orange: '#FF8D28',
  purple: '#CB30E0',
  teal: '#00C3D0',
  pink: '#FF2D55',
  indigo: '#6155F5',
  gray: '#8E8E93',
};

export const DARK: Palette = {
  dark: true,
  bg: '#000000',
  grouped: '#000000',
  text: '#FFFFFF',
  sub: '#98989F',
  faint: '#5C5C62',
  primary: '#0A94FF',
  onPrimary: '#FFFFFF',
  tint: 'rgba(10,148,255,0.2)',
  line: 'rgba(120,120,128,0.3)',
  fill: '#1F1F22',
  fillStrong: '#39393D',
  card: '#1C1C1E',
  solid: '#000000',
  round: '#1E1E21',
  key: '#333336',
  keyDown: '#6C6C71',
  glassTop: '#1C1C1E',
  glassBottom: '#1C1C1E',
  glass: 'rgba(34,34,37,0.42)',
  glassPlain: 'rgba(36,36,39,0.97)',
  lift: 'inset 0px 0px 0px 0.7px rgba(255,255,255,0.13), inset 0px 1px 1px rgba(255,255,255,0.16), 0px 8px 26px rgba(0,0,0,0.55)',
  sheet: '#1B1B1D',
  sheetCard: '#2A2A2D',
  scrim: 'rgba(0,0,0,0.5)',
  aurora: [],
  green: '#30D158',
  greenDeep: '#29BE4E',
  red: '#FF4245',
  redDeep: '#F0363A',
  missed: '#FF4245',
  star: '#FFD600',
  orange: '#FF9230',
  purple: '#DB34F2',
  teal: '#00D2E0',
  pink: '#FF375F',
  indigo: '#6D7CFF',
  gray: '#8E8E93',
};

/**
 * A person's own page: white words and clear glass cards over the person's picture (or colours), the same by day and by night.
 * What opens over it (menus, questions) is dark.
 */
export const POSTER: Palette = {
  ...DARK,
  sub: 'rgba(255,255,255,0.7)',
  faint: 'rgba(255,255,255,0.45)',
  primary: '#FFFFFF',
  onPrimary: '#000000',
  tint: 'rgba(255,255,255,0.2)',
  line: 'rgba(255,255,255,0.16)',
  fill: 'rgba(255,255,255,0.14)',
  fillStrong: 'rgba(255,255,255,0.24)',
  card: 'rgba(255,255,255,0.15)',
  round: 'rgba(255,255,255,0.16)',
  glassTop: 'rgba(255,255,255,0.15)',
  glassBottom: 'rgba(255,255,255,0.15)',
  glassPlain: 'rgba(255,255,255,0.18)',
  lift: 'inset 0px 0px 0px 0.8px rgba(255,255,255,0.26), inset 0px 1px 1.5px rgba(255,255,255,0.28), 0px 6px 20px rgba(0,0,0,0.14)',
};

/** A call: the same clear glass over the sky, and the phone's own blue for what is chosen in a menu. */
export const CALL: Palette = {...POSTER, primary: DARK.primary, onPrimary: DARK.onPrimary, tint: DARK.tint};

/** Forces one palette for a subtree (the call screen is always dark). */
export const ForcedTheme = createContext<Palette | null>(null);

export function useTheme(): Palette {
  const forced = useContext(ForcedTheme);
  const scheme = useColorScheme();
  const phoneDark = usePhoneDark();
  const {get} = usePrefs();
  if (forced) return forced;
  const mode = get('theme_mode');
  if (mode === 1) return DARK;
  if (mode === 2) return LIGHT;
  return (phoneDark ?? scheme === 'dark') ? DARK : LIGHT;
}

/** The colours a person without a picture gets: light above, deep below, and two soft lights for a whole page of it. */
export const MESH: Record<string, string[]> = {
  peach: ['#FFD0B0', '#F6AE84', '#F7B48C', '#FFC9A3', '#E58A57'],
  rose: ['#FFC2CF', '#F495AB', '#F7A1B5', '#FFB3C4', '#DB5F80'],
  lilac: ['#DCCBFF', '#B69AF0', '#C0A6F5', '#CDB6FF', '#8561D6'],
  sky: ['#B9DDFF', '#7FB8F5', '#8CC2F8', '#A5D2FF', '#3F7FD1'],
  lagoon: ['#AEEBE4', '#6CCBC4', '#7AD4CC', '#97E3DB', '#2E9C98'],
  leaf: ['#CBEBB0', '#98CE78', '#A5D688', '#B9E49B', '#5FA043'],
  sand: ['#F7E0A3', '#E5BD62', '#EAC672', '#F3D58B', '#BD8C2A'],
  slate: ['#C3C8D3', '#9AA1B1', '#A5ABBA', '#B3B9C6', '#6E7689'],
};
const NAMED = ['peach', 'rose', 'lilac', 'sky', 'lagoon', 'leaf', 'sand'];

/** The same person always gets the same colours. Unknown numbers are slate. */
export function meshFor(seed: string | null | undefined): string[] {
  const s = (seed ?? '').trim();
  if (!s || !/[^\d\s+()-]/.test(s)) return MESH.slate;
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return MESH[NAMED[Math.abs(h) % NAMED.length]];
}
