import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOwnBar } from '../design/SafeArea';
import { backdropOf } from '../scenery';
import { useLauncherSettings } from '../settings/LauncherSettings';

/**
 * The strip where the clock and battery are, for the top of a light sheet. Behind Android's own bar it is dark: asking
 * Android for dark icons did not work reliably on the owner's phone, so they stay white. The launcher's own bar is clear
 * glass, over the home screen as it is.
 */
export function StatusBarBand() {
  const { settings } = useLauncherSettings();
  const { top } = useSafeAreaInsets();
  const own = useOwnBar();
  return <View pointerEvents="none" style={{ height: top, backgroundColor: own ? 'transparent' : backdropOf(settings, new Date()).picture.colors[0] }} />;
}
