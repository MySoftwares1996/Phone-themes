import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Image, StyleSheet, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { reduceMotion } from '../design/motionPrefs';
import { backdropOf } from '../scenery';
import { readHomeOptions } from '../settings/homeOptions';
import { readThemeId } from '../settings/themes';
import { noted } from '../support/errorLog';
import { Layer, useDrift, type Place } from '../wallpaper/Picture';
import { pictureOf, placeOf, type Wallpaper } from '../wallpaper/wallpapers';
import type { LockConfig } from './config';

/** What hangs behind the clock: one of the app's own wallpapers, or a photo. */
export type Hanging = { picture: Wallpaper | null; photo: string };

export function wallpaperOf(config: Pick<LockConfig, 'wallpaper' | 'photo'>, now: Date = new Date()): Hanging {
  if (config.wallpaper === 'photo' && config.photo) return { picture: null, photo: config.photo };
  if (config.wallpaper !== 'same') return { picture: pictureOf(config.wallpaper, now), photo: '' };
  let home: Record<string, unknown> = {};
  try {
    home = JSON.parse(LauncherKit?.getSetting('launcherSettings') || '{}');
  } catch (e) {
    noted('LockScreen')(e);
  }
  const { picture, photo } = backdropOf({ ...readHomeOptions(home), theme: readThemeId(home.theme) }, now);
  return photo ? { picture: null, photo } : { picture, photo: '' };
}

type Moves = React.ComponentProps<typeof Animated.View>['style'];
export type Hang = { place: Place; back: Moves; front: Moves };

/** How long the picture takes to settle as the phone wakes. */
const BLOOM_MS = 1100;

/**
 * Where the wallpaper hangs and how it moves. Its front meets the clock's foot, wherever the clock is: with another
 * clock, or one that made room for notifications, the picture glides after it. It drifts slowly (`moving`), and opens
 * up a little as the phone wakes.
 */
export function useHang(picture: Wallpaper | null, size: { width: number; height: number }, clock: { top: number; foot: number } | null, { moving, still }: { moving: boolean; still: boolean }): Hang | null {
  const place = picture && placeOf(picture, size.width, size.height, clock);
  const [top] = useState(() => new Animated.Value(place?.top ?? 0));
  const last = useRef({ id: '', top: place?.top ?? 0, since: 0 });
  const id = picture?.id ?? '';
  const to = place?.top ?? 0;
  useEffect(() => {
    const was = last.current;
    const now = Date.now();
    // Another picture, or the first moments, while the page is still being laid out: there at once.
    const atOnce = still || was.id !== id || now - was.since < 400;
    last.current = { id, top: to, since: was.id === id ? was.since : now };
    if (was.id === id && was.top === to) return;
    if (atOnce) top.setValue(to);
    else Animated.spring(top, { toValue: to, stiffness: 150, damping: 26, mass: 1, useNativeDriver: true }).start();
  }, [id, to, still, top]);

  const [bloom] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (still) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') bloom.setValue(0);
      else if (state === 'active') {
        if (reduceMotion()) bloom.setValue(1);
        else Animated.timing(bloom, { toValue: 1, duration: BLOOM_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      }
    });
    return () => sub.remove();
  }, [still, bloom]);

  const drift = useDrift(moving);
  const [moves] = useState(() => {
    const from = (value: number, rest: number) => bloom.interpolate({ inputRange: [0, 1], outputRange: [value, rest] });
    return {
      back: { transform: [{ translateY: top }, ...drift.back, { scale: from(1.07, 1) }] },
      front: { transform: [{ translateY: top }, ...drift.front, { translateY: from(20, 0) }, { scale: from(1.03, 1) }] },
    };
  });
  if (!place) return null;
  const box = { position: 'absolute' as const, left: place.left, top: 0, width: place.width, height: place.height };
  return { place, back: [box, moves.back], front: [box, moves.front] };
}

/** One layer, hung there. */
export function HungLayer({ of, hang, layer, dim }: { of: Wallpaper; hang: Hang; layer: 'back' | 'front'; dim?: number }) {
  return (
    <Animated.View pointerEvents="none" style={hang[layer]}>
      <Layer of={of} layer={layer} width={hang.place.width} dim={dim} />
    </Animated.View>
  );
}

/** Behind the whole page: the wallpaper, whole. */
export function LockBackdrop({ picture, photo, hang }: Hanging & { hang: Hang | null }) {
  if (picture && hang) {
    return (
      <>
        <LinearGradient colors={picture.colors} style={StyleSheet.absoluteFill} />
        <HungLayer of={picture} hang={hang} layer="back" />
        <HungLayer of={picture} hang={hang} layer="front" />
      </>
    );
  }
  return photo ? <Image source={{ uri: photo }} fadeDuration={0} style={styles.cover} resizeMode="cover" /> : <View style={[StyleSheet.absoluteFill, styles.plain]} />;
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  plain: { backgroundColor: '#101218' },
});
