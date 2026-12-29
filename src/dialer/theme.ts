import {createContext, useContext} from 'react';
import {useColorScheme} from 'react-native';
import {usePhoneDark} from '../pixel/scheme';
import {usePrefs} from './prefs';

/** A soft colour glow of the aurora background: [x, y, size, colour, opacity] on a 420 × 920 phone frame. */
export type Blob = [number, number, number, string, number?];

export interface Palette {
  dark: boolean;
  bg: string;
  text: string;
  sub: string;
  faint: string;
  primary: string;
  onPrimary: string;
  /** The accent at low strength, for tinted buttons and chips. */
  tint: string;
  line: string;
  /** iOS grey fill (search field, grey buttons, switches when off). */
  fill: string;
  fillStrong: string;
  /** Translucent card over the aurora, used where real blur would cost too much (long lists). */
  card: string;
  /** Opaque card colour for rows that slide (swipe actions sit underneath). */
  solid: string;
  glassTop: string;
  glassBottom: string;
  rim: string;
  rimSoft: string;
  /** Colour laid over real blur. */
  blurTint: string;
  /** Panels (sheets, menus, alerts) floating over the blurred app. */
  sheet: string;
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

const shared = {
  green: '#34C759',
  greenDeep: '#1FA347',
  red: '#FF3B30',
  redDeep: '#D92D22',
  missed: '#FF3B30',
  star: '#FFB800',
  orange: '#FF9500',
  purple: '#AF52DE',
  teal: '#30B0C7',
  pink: '#FF2D55',
  indigo: '#5856D6',
  gray: '#8E8E93',
};

export const LIGHT: Palette = {
  ...shared,
  dark: false,
  bg: '#FFFFFF',
  text: '#0B0B12',
  sub: '#6A6D7A',
  faint: '#A4A8B8',
  primary: '#0A7CFF',
  onPrimary: '#FFFFFF',
  tint: 'rgba(10,124,255,0.12)',
  line: 'rgba(20,25,45,0.08)',
  fill: '#EEF0F5',
  fillStrong: '#E1E4EB',
  card: '#F4F5F9',
  solid: '#F4F5F9',
  glassTop: '#F4F5F9',
  glassBottom: '#F4F5F9',
  rim: 'rgba(20,25,45,0.07)',
  rimSoft: 'rgba(20,25,45,0.07)',
  blurTint: 'rgba(255,255,255,0.88)',
  sheet: '#FFFFFF',
  scrim: 'rgba(12,16,34,0.34)',
  aurora: [],
};

export const DARK: Palette = {
  ...shared,
  dark: true,
  bg: '#0A0A0F',
  text: '#FFFFFF',
  sub: '#9A9CAB',
  faint: '#5E6172',
  primary: '#3D9BFF',
  onPrimary: '#FFFFFF',
  tint: 'rgba(61,155,255,0.18)',
  line: 'rgba(255,255,255,0.09)',
  fill: '#23242C',
  fillStrong: '#2D2E38',
  card: '#17181F',
  solid: '#17181F',
  glassTop: '#1A1B23',
  glassBottom: '#1A1B23',
  rim: 'rgba(255,255,255,0.08)',
  rimSoft: 'rgba(255,255,255,0.08)',
  blurTint: 'rgba(10,10,15,0.88)',
  sheet: '#1C1D26',
  scrim: 'rgba(0,0,0,0.55)',
  aurora: [],
};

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

/** Mesh-gradient palettes for contact posters and avatars. */
export const MESH: Record<string, string[]> = {
  rose: ['#FF9A8B', '#FF6A88', '#FF99AC', '#FFC3A0', '#F76B8A'],
  ocean: ['#5EE7DF', '#4F7CFF', '#B490CA', '#7F7FD5', '#2B32B2'],
  sun: ['#FDEB71', '#F8D800', '#FF9F43', '#FF6B6B', '#EE5A24'],
  mint: ['#A8FF78', '#43E97B', '#38F9D7', '#26C6DA', '#0F9B8E'],
  grape: ['#E0C3FC', '#8EC5FC', '#C471F5', '#7F53AC', '#4A2C82'],
  night: ['#6A5AF9', '#2E2A8F', '#0F0C29', '#FF6CAB', '#7366FF'],
  slate: ['#C9D6FF', '#A1A7B3', '#8E9EAB', '#6B7A8F', '#4B5563'],
};
const NAMED = ['rose', 'ocean', 'sun', 'mint', 'grape', 'night'];

/** The same person always gets the same colours. Unknown numbers are slate. */
export function meshFor(seed: string | null | undefined): string[] {
  const s = (seed ?? '').trim();
  if (!s || !/[^\d\s+()-]/.test(s)) return MESH.slate;
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return MESH[NAMED[Math.abs(h) % NAMED.length]];
}
