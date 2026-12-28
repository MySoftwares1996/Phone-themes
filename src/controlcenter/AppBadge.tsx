import { Image, View } from 'react-native';

import { useAppIcon } from '../components/InstalledAppIcon';
import { CORNER } from '../settings/homeOptions';

/** The sending app's icon; an empty place of the same size while it is read, or for an app with none. */
export function AppBadge({ packageName, size = 36 }: { packageName: string; size?: number }) {
  const icon = useAppIcon(packageName, CORNER.rounded);
  const box = { width: size, height: size };
  return icon ? <Image source={{ uri: icon }} style={box} /> : <View style={box} />;
}
