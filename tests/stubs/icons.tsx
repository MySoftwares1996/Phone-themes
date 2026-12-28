import { Text } from 'react-native';

/** Icon glyphs need the font loader (and a native module): tests only need something to draw. */
export default function Icon({ name }: { name?: string }) {
  return <Text>{name}</Text>;
}
export const Ionicons = Icon;
