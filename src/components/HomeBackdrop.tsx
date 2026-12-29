import { memo } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';

import { shadeOf, type Backdrop } from '../scenery';
import { Picture } from '../wallpaper/Picture';
import { placeOf } from '../wallpaper/wallpapers';

/** What lies behind the home screen, filling its parent: a wallpaper, or a photo of one's own. `tall` for a small preview. */
export const HomeBackdrop = memo(function HomeBackdrop({ picture, photo, tall }: Backdrop & { tall?: number }) {
  const { width, height } = useWindowDimensions();
  return (
    <>
      {photo ? <Image source={{ uri: photo }} resizeMode="cover" fadeDuration={0} style={StyleSheet.absoluteFill} /> : <Picture of={picture} place={placeOf(picture, width, tall ?? height)} />}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${shadeOf({ picture, photo })})` }]} />
    </>
  );
});
