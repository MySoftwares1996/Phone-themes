import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOwnBar } from '../design/SafeArea';
import { backdropOf, shadeOf } from '../scenery';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { usePhotoStripes } from '../wallpaper/photoColours';
import { useWallpaperBehind } from './WallpaperStrip';

/** A colour made darker as the home screen's shade makes the photo under it. */
function shaded(colour: string, shade: number) {
  const n = parseInt(colour.slice(1), 16);
  const part = (at: number) => Math.round(((n >> at) & 255) * (1 - shade));
  return `rgb(${part(16)},${part(8)},${part(0)})`;
}

/**
 * The strip where the clock and battery are, for the top of a light sheet. Behind Android's own bar it is dark: asking
 * Android for dark icons did not work reliably on the owner's phone, so they stay white. The launcher's own bar is clear
 * glass, over the home screen as it is. With a photo of one's own, it has the colour of the photo's top (not that of the
 * picture hung before). With "Behind the bar: Wallpaper" it is see-through, onto the wallpaper the drawer lays over the screen's top.
 */
export function StatusBarBand() {
  const { settings } = useLauncherSettings();
  const { top } = useSafeAreaInsets();
  const own = useOwnBar();
  const wallpaper = useWallpaperBehind();
  const ground = backdropOf(settings, new Date());
  const stripes = usePhotoStripes(ground.photo);
  const colour = ground.photo ? (stripes ? shaded(stripes[0]!, shadeOf(ground)) : '#141824') : ground.picture.colors[0];
  return (
    // With the wallpaper behind the bar the strip is see-through: the drawer lays the wallpaper there, standing still.
    <View pointerEvents="none" style={{ height: top, backgroundColor: own || wallpaper ? 'transparent' : colour }} />
  );
}
