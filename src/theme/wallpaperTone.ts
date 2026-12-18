import { useEffect, useState } from 'react';

import { LauncherKit } from '../../modules/launcher-kit';
import { useLightScheme } from '../pixel/scheme';

/** Relative brightness 0 (black) to 1 (white) of a #RRGGBB colour. */
export function brightnessOf(hex: string): number {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  if (Number.isNaN(n)) return 0;
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** The brightness of the top strip of photos already measured (by file), so each is read once. */
const measured = new Map<string, number>();

/**
 * Whether text over the top of the wallpaper should be dark ('dark') or white ('light').
 * - A gradient wallpaper: from its first (top) colour.
 * - A photo: measured natively where the build can (`getImageBrightnessAsync`). Until then, or if it fails, it
 *   follows the phone's light or dark theme, which is only a guess about the photo.
 * `choice`: the person's own pick ("Light" / "Dark") wins over all of this.
 */
export function useWallpaperTone(
  choice: 'auto' | 'light' | 'dark',
  photo: string | null,
  colors: readonly string[],
): { tone: 'light' | 'dark'; measured: boolean } {
  const lightScheme = useLightScheme();
  const [read, setRead] = useState<{ uri: string; v: number } | null>(null);
  useEffect(() => {
    if (choice !== 'auto' || !photo || measured.has(photo)) return;
    const measure = LauncherKit?.getImageBrightnessAsync;
    if (!measure) return;
    let live = true;
    measure
      .call(LauncherKit, photo)
      .then((v) => {
        if (typeof v !== 'number' || v < 0) return;
        measured.set(photo, v);
        if (live) setRead({ uri: photo, v });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [choice, photo]);
  const lum = photo ? (measured.get(photo) ?? (read?.uri === photo ? read.v : null)) : null;
  if (choice === 'light') return { tone: 'light', measured: true };
  if (choice === 'dark') return { tone: 'dark', measured: true };
  if (!photo) return { tone: brightnessOf(colors[0] ?? '#000000') > 0.6 ? 'dark' : 'light', measured: true };
  if (lum != null) return { tone: lum > 0.6 ? 'dark' : 'light', measured: true };
  return { tone: lightScheme ? 'dark' : 'light', measured: false };
}
