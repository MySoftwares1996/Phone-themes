import { Image, StyleSheet, View } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import { useAppIcon } from '../components/InstalledAppIcon';
import { Text } from '../design/systemFont';
import { space } from '../design/tokens';
import { CORNER } from '../settings/homeOptions';
import { local } from './parts';

/** The sending app's icon; an empty place of the same size while it is read, or for an app with none. */
export function AppBadge({ packageName, size }: { packageName: string; size?: number }) {
  const icon = useAppIcon(packageName, CORNER.rounded);
  const box = size ? { width: size, height: size } : styles.icon;
  return icon ? <Image source={{ uri: icon }} style={box} /> : <View style={box} />;
}

/** One notification: who and when, what it says; open shows all of it. */
export function Entry({ packageName, head, title, text, open, onPress }: {
  packageName: string;
  head: string;
  title: string;
  text: string;
  open?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.row}>
      <AppBadge packageName={packageName} />
      <View style={styles.words}>
        <Text style={local.text} numberOfLines={1}>{head}</Text>
        {title ? <Text style={[local.text, styles.title]} numberOfLines={open ? undefined : 1}>{title}</Text> : null}
        {text ? <Text style={local.text} numberOfLines={open ? undefined : 3} selectable={open}>{text}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', gap: space.md, paddingVertical: space.md },
  icon: { width: 36, height: 36 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontWeight: '700' },
});
