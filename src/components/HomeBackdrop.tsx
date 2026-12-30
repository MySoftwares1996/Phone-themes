import { memo } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';

import { shadeOf, type Backdrop } from '../scenery';
import { Picture } from '../wallpaper/Picture';
import { Swap, useReady } from '../wallpaper/Swap';
import { placeOf } from '../wallpaper/wallpapers';

/**
 * What lies behind the home screen, filling its parent: a wallpaper, or a photo of one's own. `tall` for a small preview.
 * `soft`: another one comes up over it, instead of taking its place at once.
 */
export const HomeBackdrop = memo(function HomeBackdrop({ picture, photo, tall, soft }: Backdrop & { tall?: number; soft?: boolean }) {
  if (!soft) return <Ground picture={picture} photo={photo} tall={tall} />;
  return <Swap id={photo || picture.id} of={{ picture, photo }} parts={photo ? 1 : 2} draw={(one) => <Ground {...one} tall={tall} />} />;
});

const Ground = memo(function Ground({ picture, photo, tall }: Backdrop & { tall?: number }) {
  const { width, height } = useWindowDimensions();
  const ready = useReady();
  return (
    <>
      {photo ? <Image source={{ uri: photo }} onLoad={ready} resizeMode="cover" fadeDuration={0} style={StyleSheet.absoluteFill} /> : <Picture of={picture} place={placeOf(picture, width, tall ?? height)} />}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${shadeOf({ picture, photo })})` }]} />
    </>
  );
});
