import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { backdropOf } from '../scenery';
import { useKept } from '../settings/kept';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { HomeBackdrop } from './HomeBackdrop';

/** What stands behind the clock and battery on the App drawer and the Settings pages (owner's wish, 2 Jan). */
export const BEHIND_KEY = 'barBehind';
export type Behind = 'wallpaper' | 'colour';
export const BEHIND_CHOICES: readonly Behind[] = ['wallpaper', 'colour'];
export const BEHIND_NAMES: Record<Behind, string> = { wallpaper: 'Wallpaper', colour: 'Colour' };

export const behindOf = (kept: string): Behind => (kept === 'colour' ? 'colour' : 'wallpaper');

/** Whether the wallpaper itself stands behind the status bar on the theme's own pages (the first choice, as it is new). */
export function useWallpaperBehind() {
  return behindOf(useKept(BEHIND_KEY)) === 'wallpaper';
}

/**
 * The top of the wallpaper, as it is on the home screen, in the height of the status bar: so the bar is see-through onto
 * the wallpaper itself and nothing has to match a colour, also right after the wallpaper has changed. Its parent fills the
 * screen and stands still: the wallpaper's top belongs at the screen's top, whatever slides under it.
 */
export function WallpaperStrip() {
  const { settings } = useLauncherSettings();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const ground = backdropOf(settings, new Date());
  if (!insets.top) return null;
  return (
    <View pointerEvents="none" style={[styles.strip, { height: insets.top }]}>
      <View style={[styles.whole, { height }]}>
        <HomeBackdrop picture={ground.picture} photo={ground.photo} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden', zIndex: 5 },
  whole: { position: 'absolute', top: 0, left: 0, right: 0 },
});
