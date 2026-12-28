import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { Small } from './Picture';
import { CHANGING, pictureOf, WALLPAPERS, wallpaperById, type Wallpaper } from './wallpapers';

type Size = { width: number; height: number };

const halves = (ids: string[]) => ids.map((id) => wallpaperById(id)!);
/** What the two changing choices are drawn from. */
const PARTS: Record<(typeof CHANGING)[number]['id'], Wallpaper[]> = {
  day: halves(['petals-dawn', 'glass-black']),
  shuffle: halves(['glass-burgundy', 'petals-ocean', 'petals-fern', 'petals-violet']),
};

/** A choice as a small phone screen: the picture itself, strips of several for one that changes, or the person's photo. */
export const Tile = memo(function Tile({ id, photo, width, height }: Size & { id: string; photo?: string }) {
  const one = wallpaperById(id);
  if (one) return <Small of={one} width={width} height={height} />;
  if (id === 'photo') {
    return (
      <View style={[{ width, height }, styles.empty]}>
        {photo ? <Image source={{ uri: photo }} resizeMethod="resize" fadeDuration={0} style={StyleSheet.absoluteFill} /> : <Ionicons name="images" size={26} color="#FFFFFF" />}
      </View>
    );
  }
  const changing = CHANGING.find((c) => c.id === id) ?? CHANGING[0];
  const parts = PARTS[changing.id];
  return (
    <View style={{ width, height, flexDirection: 'row', overflow: 'hidden' }}>
      {parts.map((w, i) => (
        // Each strip is cut from the picture's middle.
        <View key={i} style={{ width: width / parts.length, height, overflow: 'hidden' }}>
          <View style={{ marginLeft: -(width - width / parts.length) / 2 }}>
            <Small of={w} width={width} height={height} />
          </View>
        </View>
      ))}
      <View style={styles.sign}>
        <Ionicons name={changing.icon} size={18} color="#FFFFFF" />
      </View>
    </View>
  );
});

/** Every choice, in the order shown: the pictures by family, then those that change. */
export const FAMILIES = [
  { title: 'Glass', ids: WALLPAPERS.filter((w) => w.family === 'glass').map((w) => w.id) },
  { title: 'Petals', ids: WALLPAPERS.filter((w) => w.family === 'petals').map((w) => w.id) },
  { title: 'Always new', ids: CHANGING.map((c) => c.id as string) },
];

export const nameOf = (choice: string) =>
  choice === 'photo' ? 'Your photo' : (CHANGING.find((c) => c.id === choice)?.name ?? pictureOf(choice).name);

const styles = StyleSheet.create({
  empty: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#3A3F4C' },
  sign: { position: 'absolute', alignSelf: 'center', left: 0, right: 0, bottom: 10, alignItems: 'center' },
});
