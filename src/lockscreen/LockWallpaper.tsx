import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Image, StyleSheet, View, useWindowDimensions } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { reduceMotion } from '../design/motionPrefs';
import { backdropOf, turnsWait } from '../scenery';
import { readHomeOptions } from '../settings/homeOptions';
import { readThemeId } from '../settings/themes';
import { noted } from '../support/errorLog';
import { Layer, Picture, useDrift, type Place } from '../wallpaper/Picture';
import { Swap, useReady } from '../wallpaper/Swap';
import { isPhoto, NO_TURNS, otherTurnOf, turnOf, type Turns } from '../wallpaper/turns';
import { pictureOf, placeOf, type Wallpaper } from '../wallpaper/wallpapers';
import type { LockConfig } from './config';

/** What hangs behind the clock: one of the app's own wallpapers, or a photo. */
export type Hanging = { picture: Wallpaper | null; photo: string };

/** `since`: when this lock screen came up. Turns that wait for the next lock (see `turnsWait`) are taken as of then. */
export function wallpaperOf(config: Pick<LockConfig, 'wallpaper' | 'photo'> & { several?: Turns; apart?: boolean }, now: Date = new Date(), since?: Date): Hanging {
  if (config.wallpaper === 'photo' && config.photo) return { picture: null, photo: config.photo };
  const several = config.wallpaper === 'several';
  if (!several && config.wallpaper !== 'same') return { picture: pictureOf(config.wallpaper, now), photo: '' };
  let saved: Record<string, unknown> = {};
  try {
    saved = JSON.parse(LauncherKit?.getSetting('launcherSettings') || '{}');
  } catch (e) {
    noted('LockScreen')(e);
  }
  const home = { ...readHomeOptions(saved), theme: readThemeId(saved.theme) };
  const at = since && turnsWait(home.phoneWallpaper) ? since : now;
  const apart = !!config.apart && home.wallpaper === 'several';
  const turns = several ? (config.several ?? NO_TURNS) : apart ? home.several : null;
  if (turns) {
    const up = apart ? otherTurnOf(turns, at, turnOf(home.several, at)) : turnOf(turns, at);
    return isPhoto(up) ? { picture: null, photo: up } : { picture: pictureOf(up, at), photo: '' };
  }
  const { picture, photo } = backdropOf(home, at);
  return photo ? { picture: null, photo } : { picture, photo: '' };
}

type Moves = React.ComponentProps<typeof Animated.View>['style'];
/** `meets`: its front may lie over the clock (see `placeOf`). */
export type Hang = { place: Place; meets: boolean; back: Moves; front: Moves };

/** How it glides after the clock. */
const HANGS = { stiffness: 150, damping: 26, mass: 1, useNativeDriver: true } as const;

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
  // Its size against the one it has now: a picture that is to be larger grows to that.
  const [grows] = useState(() => new Animated.Value(1));
  const last = useRef({ id: '', top: place?.top ?? 0, width: 0, height: 0, since: 0 });
  const id = picture?.id ?? '';
  const to = place?.top ?? 0;
  const width = place?.width ?? 0;
  const height = place?.height ?? 0;
  useLayoutEffect(() => {
    const was = last.current;
    const now = Date.now();
    // Another picture, or the first moments, while the page is still being laid out: there at once.
    const atOnce = still || was.id !== id || now - was.since < 400;
    last.current = { id, top: to, width, height, since: was.id === id ? was.since : now };
    if (was.id === id && was.top === to && was.width === width) return;
    if (atOnce || !was.width) {
      top.setValue(to);
      grows.setValue(1);
      return;
    }
    if (was.width !== width) {
      // Drawn at its new size already: shown at the old one, in the old place, and from there to the new.
      grows.setValue(was.width / width);
      top.setValue(was.top - (height - was.height) / 2);
      Animated.spring(grows, { toValue: 1, ...HANGS }).start();
    }
    Animated.spring(top, { toValue: to, ...HANGS }).start();
  }, [id, to, width, height, still, top, grows]);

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
      back: { transform: [{ translateY: top }, { scale: grows }, ...drift.back, { scale: from(1.07, 1) }] },
      front: { transform: [{ translateY: top }, { scale: grows }, ...drift.front, { translateY: from(20, 0) }, { scale: from(1.03, 1) }] },
    };
  });
  if (!place) return null;
  const box = { position: 'absolute' as const, left: place.left, top: 0, width: place.width, height: place.height };
  return { place, meets: place.meets, back: [box, moves.back], front: [box, moves.front] };
}

/** One layer, hung there. */
export function HungLayer({ of, hang, layer, dim }: { of: Wallpaper; hang: Hang; layer: 'back' | 'front' | 'edge'; dim?: number }) {
  return (
    <Animated.View pointerEvents="none" style={layer === 'back' ? hang.back : hang.front}>
      <Layer of={of} layer={layer} width={hang.place.width} dim={dim} />
    </Animated.View>
  );
}

/** The edge of the wallpaper's front once more, over the clock's foot, darkened in its own shape. Only where it reaches the clock. */
export function LockFront({ picture, hang, dim, soft }: { picture: Wallpaper | null; hang: Hang; dim: number; soft: boolean }) {
  const draw = (of: Wallpaper | null) => !!of && hang.meets && <HungLayer of={of} hang={hang} layer="edge" dim={dim} />;
  return soft ? <Swap id={picture?.id ?? ''} of={picture} parts={1} through draw={draw} /> : draw(picture);
}

/** What tells one wallpaper from another, and how many pictures it is made of. */
const nameOfHanging = ({ picture, photo }: Hanging) => photo || (picture?.id ?? '');
const partsOf = ({ photo }: Hanging) => (photo ? 1 : 2);

/** Behind the whole page: the wallpaper, whole. `soft`: another one comes up over it, instead of taking its place at once. */
export function LockBackdrop({ soft, hang, ...of }: Hanging & { hang: Hang | null; soft: boolean }) {
  if (!soft) return <Whole {...of} hang={hang} />;
  return <Swap id={nameOfHanging(of)} of={of} parts={partsOf(of)} draw={(one) => <Whole {...one} hang={hang} />} />;
}

function Whole({ picture, photo, hang }: Hanging & { hang: Hang | null }) {
  const ready = useReady();
  const { width, height } = useWindowDimensions();
  if (picture && hang) {
    return (
      <>
        <LinearGradient colors={picture.colors} style={StyleSheet.absoluteFill} />
        <HungLayer of={picture} hang={hang} layer="back" />
        <HungLayer of={picture} hang={hang} layer="front" />
      </>
    );
  }
  // On its way out before a photo, which hangs nowhere.
  if (picture) return <Picture of={picture} place={placeOf(picture, width, height)} />;
  return photo ? <Image source={{ uri: photo }} onLoad={ready} fadeDuration={0} style={styles.cover} resizeMode="cover" /> : <View style={[StyleSheet.absoluteFill, styles.plain]} />;
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  plain: { backgroundColor: '#101218' },
});
