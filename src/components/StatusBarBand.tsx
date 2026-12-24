import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLauncherSettings } from '../settings/LauncherSettings';
import { THEMES } from '../settings/themes';

/**
 * A dark strip where the phone draws its clock and battery, for the top of a light sheet. The icons stay white
 * everywhere in the launcher: asking Android for dark ones did not work reliably on the owner's phone.
 */
export function StatusBarBand() {
  const { theme } = useLauncherSettings().settings;
  const { top } = useSafeAreaInsets();
  return <View pointerEvents="none" style={{ height: top, backgroundColor: THEMES[theme].home[0] }} />;
}
