import { Platform, PlatformColor, StyleSheet, type ImageStyle, type OpaqueColorValue, type TextStyle, type ViewStyle } from 'react-native';

import { isLightScheme, useLightScheme } from './scheme';

export { useLightScheme };

type ColorValue = string | OpaqueColorValue;

/**
 * Material You (Pixel) colour roles, dark scheme.
 *
 * On Android 12+ every role is the phone's own dynamic colour, taken from the wallpaper: the Android 14 role
 * names first (system_primary_dark, …), then the Android 12 tonal palette as a fallback. Older phones and the
 * web get a fixed blue palette. These are ColorValues, not strings: use them as a colour, never do maths on them.
 */
type Role =
  | 'surface'
  | 'surfaceContainer'
  | 'surfaceContainerHigh'
  | 'primary'
  | 'onPrimary'
  | 'primaryContainer'
  | 'secondaryContainer'
  | 'onSecondaryContainer';

/** Role → [Android 14 name, Android 12 palette name, fixed fallback], for the dark and the light scheme. */
const DARK: Record<Role, [string, string, string]> = {
  surface: ['system_surface_dark', 'system_neutral1_900', '#111318'],
  surfaceContainer: ['system_surface_container_dark', 'system_neutral1_800', '#1D2024'],
  surfaceContainerHigh: ['system_surface_container_high_dark', 'system_neutral1_800', '#282A2F'],
  primary: ['system_primary_dark', 'system_accent1_200', '#A8C8FF'],
  onPrimary: ['system_on_primary_dark', 'system_accent1_800', '#07305F'],
  primaryContainer: ['system_primary_container_dark', 'system_accent1_700', '#254777'],
  secondaryContainer: ['system_secondary_container_dark', 'system_accent2_700', '#3D4758'],
  onSecondaryContainer: ['system_on_secondary_container_dark', 'system_accent2_100', '#D9E3F8'],
};
const LIGHT: Record<Role, [string, string, string]> = {
  surface: ['system_surface_light', 'system_neutral1_10', '#F9F9FF'],
  surfaceContainer: ['system_surface_container_light', 'system_neutral1_50', '#EDEDF4'],
  surfaceContainerHigh: ['system_surface_container_high_light', 'system_neutral2_50', '#E7E8EE'],
  primary: ['system_primary_light', 'system_accent1_600', '#415F91'],
  onPrimary: ['system_on_primary_light', 'system_accent1_0', '#FFFFFF'],
  primaryContainer: ['system_primary_container_light', 'system_accent1_100', '#D6E3FF'],
  secondaryContainer: ['system_secondary_container_light', 'system_accent2_100', '#DAE2F9'],
  onSecondaryContainer: ['system_on_secondary_container_light', 'system_accent2_900', '#131C2B'],
};

const dynamic = Platform.OS === 'android' && typeof Platform.Version === 'number' && Platform.Version >= 31;
const ROLES = Object.keys(DARK) as Role[];

function build(spec: Record<Role, [string, string, string]>): Record<Role, ColorValue> {
  const out = {} as Record<Role, ColorValue>;
  for (const role of ROLES) {
    const [m3, palette, hex] = spec[role];
    out[role] = dynamic ? PlatformColor(`@android:color/${m3}`, `@android:color/${palette}`) : hex;
  }
  return out;
}

/** The dark colours, whatever the phone's theme: for things that sit on the wallpaper (widgets, icons). */
export const mdDark = build(DARK);
const mdLight = build(LIGHT);

/**
 * The phone's Material You colours in the current scheme (light or dark, as the phone's own theme). Read them
 * while drawing (a component that uses them redraws on a change through useLightScheme).
 */
export const md = Object.defineProperties(
  {} as Record<Role, ColorValue>,
  Object.fromEntries(ROLES.map((r) => [r, { enumerable: true, get: () => (isLightScheme() ? mdLight[r] : mdDark[r]) }])),
);

/**
 * Text and line colours for screens drawn on Pixel surfaces: near-black in the light scheme, white otherwise.
 * Plain strings, so they work everywhere a colour string is needed.
 */
export const ink = {
  get text() {
    return isLightScheme() ? '#1B1B1F' : '#FFFFFF';
  },
  get muted() {
    return isLightScheme() ? 'rgba(27,27,31,0.66)' : 'rgba(255,255,255,0.68)';
  },
  /** One of two colours, by scheme. */
  pick(light: string, dark: string) {
    return isLightScheme() ? light : dark;
  },
  /** The ink at the given strength (for faint fills and lines). */
  a(alpha: number) {
    return isLightScheme() ? `rgba(27,27,31,${alpha})` : `rgba(255,255,255,${alpha})`;
  },
};

/**
 * A StyleSheet that follows the scheme: `make` runs once for light and once for dark (on first use), and each
 * style is read from the one in use. Write colours in it with `ink` and `md`.
 */
type AnyStyle = ViewStyle | TextStyle | ImageStyle;

export function themed<T extends { [K in keyof T]: AnyStyle }>(make: () => T & { [key: string]: AnyStyle }): T {
  const cache: { light?: T; dark?: T } = {};
  return new Proxy({} as T, {
    get(_, key) {
      const which = isLightScheme() ? 'light' : 'dark';
      const sheet = (cache[which] ??= StyleSheet.create(make()) as T);
      return sheet[key as keyof T];
    },
  });
}
