import { Platform, PlatformColor, type OpaqueColorValue } from 'react-native';

import { useLauncherSettings, type Design } from '../settings/LauncherSettings';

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

/** Role → [Android 14 name, Android 12 palette name, fixed fallback]. */
const SPEC: Record<Role, [string, string, string]> = {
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

const dynamic = Platform.OS === 'android' && typeof Platform.Version === 'number' && Platform.Version >= 31;

function build(): Record<Role, ColorValue> {
  const out = {} as Record<Role, ColorValue>;
  for (const role of Object.keys(SPEC) as Role[]) {
    const [m3, palette, hex] = SPEC[role];
    out[role] = dynamic ? PlatformColor(`@android:color/${m3}`, `@android:color/${palette}`) : hex;
  }
  return out;
}

/** The phone's Material You colours. */
export const md = build();

/** The fixed fallback colours as hex strings, for places that need a real string (gradients, alpha). */
export const mdHex = Object.fromEntries((Object.keys(SPEC) as Role[]).map((r) => [r, SPEC[r][2]])) as Record<Role, string>;

/** Shapes: Pixel's rounded corners. */
export const shape = { small: 12, medium: 16, large: 24, extraLarge: 28, full: 999 };

/** True while the Pixel design is chosen (Settings › Wallpaper & style › Design). */
export function usePixel(): boolean {
  return useLauncherSettings().settings.design === 'pixel';
}

export function useDesign(): Design {
  return useLauncherSettings().settings.design;
}
