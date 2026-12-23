import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HOME_BACKGROUND } from '../theme/themes';

/**
 * A dark strip where the phone draws its clock and battery, for the top of a light sheet. The icons stay white
 * everywhere in the launcher: asking Android for dark ones did not work reliably on the owner's phone.
 */
export function StatusBarBand() {
  const { top } = useSafeAreaInsets();
  return <View pointerEvents="none" style={{ height: top, backgroundColor: HOME_BACKGROUND[0] }} />;
}
