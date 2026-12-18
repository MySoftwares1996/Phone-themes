import { Platform, PlatformColor, StyleSheet, type ImageStyle, type OpaqueColorValue, type TextStyle, type ViewStyle } from 'react-native';

import { useLauncherSettings, type Design } from '../settings/LauncherSettings';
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
  | 'surfaceContainerHighest'
  | 'onSurface'
  | 'onSurfaceVariant'
  | 'outline'
  | 'primary'
  | 'onPrimary'
  | 'primaryContainer'
  | 'onPrimaryContainer'
  | 'secondaryContainer'
  | 'onSecondaryContainer'
  | 'tertiaryContainer'
  | 'onTertiaryContainer';

/** Role → [Android 14 name, Android 12 palette name, fixed fallback], for the dark and the light scheme. */
const DARK: Record<Role, [string, string, string]> = {
  surface: ['system_surface_dark', 'system_neutral1_900', '#111318'],
  surfaceContainer: ['system_surface_container_dark', 'system_neutral1_800', '#1D2024'],
  surfaceContainerHigh: ['system_surface_container_high_dark', 'system_neutral1_800', '#282A2F'],
  surfaceContainerHighest: ['system_surface_container_highest_dark', 'system_neutral1_700', '#33353A'],
  onSurface: ['system_on_surface_dark', 'system_neutral1_100', '#E2E2E9'],
  onSurfaceVariant: ['system_on_surface_variant_dark', 'system_neutral2_200', '#C4C6D0'],
  outline: ['system_outline_dark', 'system_neutral2_400', '#8E9099'],
  primary: ['system_primary_dark', 'system_accent1_200', '#A8C8FF'],
  onPrimary: ['system_on_primary_dark', 'system_accent1_800', '#07305F'],
  primaryContainer: ['system_primary_container_dark', 'system_accent1_700', '#254777'],
  onPrimaryContainer: ['system_on_primary_container_dark', 'system_accent1_100', '#D5E3FF'],
  secondaryContainer: ['system_secondary_container_dark', 'system_accent2_700', '#3D4758'],
  onSecondaryContainer: ['system_on_secondary_container_dark', 'system_accent2_100', '#D9E3F8'],
  tertiaryContainer: ['system_tertiary_container_dark', 'system_accent3_700', '#573E5C'],
  onTertiaryContainer: ['system_on_tertiary_container_dark', 'system_accent3_100', '#FAD8FD'],
};
const LIGHT: Record<Role, [string, string, string]> = {
  surface: ['system_surface_light', 'system_neutral1_10', '#F9F9FF'],
  surfaceContainer: ['system_surface_container_light', 'system_neutral1_50', '#EDEDF4'],
  surfaceContainerHigh: ['system_surface_container_high_light', 'system_neutral2_50', '#E7E8EE'],
  surfaceContainerHighest: ['system_surface_container_highest_light', 'system_neutral2_100', '#E2E2E9'],
  onSurface: ['system_on_surface_light', 'system_neutral1_900', '#191C20'],
  onSurfaceVariant: ['system_on_surface_variant_light', 'system_neutral2_700', '#44474E'],
  outline: ['system_outline_light', 'system_neutral2_500', '#74777F'],
  primary: ['system_primary_light', 'system_accent1_600', '#415F91'],
  onPrimary: ['system_on_primary_light', 'system_accent1_0', '#FFFFFF'],
  primaryContainer: ['system_primary_container_light', 'system_accent1_100', '#D6E3FF'],
  onPrimaryContainer: ['system_on_primary_container_light', 'system_accent1_900', '#001B3E'],
  secondaryContainer: ['system_secondary_container_light', 'system_accent2_100', '#DAE2F9'],
  onSecondaryContainer: ['system_on_secondary_container_light', 'system_accent2_900', '#131C2B'],
  tertiaryContainer: ['system_tertiary_container_light', 'system_accent3_100', '#FDD7FA'],
  onTertiaryContainer: ['system_on_tertiary_container_light', 'system_accent3_900', '#2A122C'],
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
 * The phone's Material You colours in the current scheme (light or dark, Settings › Design › Colours). Read them
 * while drawing (a component that uses them redraws on a change through usePixel or useLightScheme).
 */
export const md = Object.defineProperties(
  {} as Record<Role, ColorValue>,
  Object.fromEntries(ROLES.map((r) => [r, { enumerable: true, get: () => (isLightScheme() ? mdLight[r] : mdDark[r]) }])),
);

/** The fixed fallback colours as hex strings, for places that need a real string (gradients, alpha). */
export const mdHex = Object.fromEntries(ROLES.map((r) => [r, DARK[r][2]])) as Record<Role, string>;

/**
 * Text and line colours for screens drawn on Pixel surfaces: near-black in the light scheme, white otherwise
 * (and always white in the iPhone design). Plain strings, so they work everywhere a colour string is needed.
 */
export const ink = {
  get text() {
    return isLightScheme() ? '#1B1B1F' : '#FFFFFF';
  },
  get muted() {
    return isLightScheme() ? 'rgba(27,27,31,0.66)' : 'rgba(255,255,255,0.68)';
  },
  /** Text on a fill of the full ink (a lit chip): dark on white, white on near-black. */
  get inverse() {
    return isLightScheme() ? '#FFFFFF' : '#0B1B2B';
  },
  /** A solid card or sheet behind ink text. */
  get card() {
    return isLightScheme() ? '#FFFFFF' : '#1C1C1E';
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

/** Shapes: Pixel's rounded corners. */
export const shape = { small: 12, medium: 16, large: 24, extraLarge: 28, full: 999 };

/** True while the Pixel design is chosen (Settings › Wallpaper & style › Design). */
export function usePixel(): boolean {
  useLightScheme(); // redraw with the other colours when the scheme changes
  return useLauncherSettings().settings.design === 'pixel';
}

export function useDesign(): Design {
  return useLauncherSettings().settings.design;
}
