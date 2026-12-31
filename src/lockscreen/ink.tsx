import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import Svg, { Image } from 'react-native-svg';

import { readKept, setKept, useKept } from '../settings/kept';
import { noted } from '../support/errorLog';
import { pixelsOf } from '../wallpaper/smallPng';
import { huesOfPixels, manyTonesOf, tonesOf } from '../wallpaper/tones';
import { COLORS, type ClockColor } from './config';
import type { Hanging } from './LockWallpaper';

/** The colours the clock has while it goes by the wallpaper: its one, and its several. */
const Tones = createContext({ one: ['#FFFFFF'], many: manyTonesOf([]) });

/** The clock's colours, from top to bottom. */
export function useInk(color: ClockColor): string[] {
  const tones = useContext(Tones);
  if (color === 'wallpaper') return tones.one;
  if (color === 'wallpaperMany') return tones.many;
  return COLORS.find((c) => c.id === color)?.colors ?? ['#FFFFFF'];
}

/** The colours of photos, each read once and kept: { its place on the phone: its hues, none for a grey one }. */
const KEPT = 'photoColours';
const MOST = 60;
type Hues = Record<string, readonly number[]>;
function huesIn(text: string): Hues {
  try {
    const all: unknown = JSON.parse(text || '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? (all as Hues) : {};
  } catch {
    return {};
  }
}

/** So many dots across are enough, and so often it is tried again while the photo is still being read. */
const DOTS = 16;
const TRIES = 8;

/** Reads a photo's colour: it is drawn very small, and that is asked for as a file. Behind the page or hardly to be seen. */
function Reader({ photo }: { photo: string }) {
  const svg = useRef<Svg>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let here = true;
    const timer = setTimeout(() => {
      try {
        svg.current?.toDataURL(
          (file) => {
            if (!here) return;
            const pixels = pixelsOf(file);
            const hues = pixels ? huesOfPixels(pixels) : undefined;
            if (hues === undefined) {
              if (tries < TRIES) setTries(tries + 1);
              return;
            }
            const all = Object.entries(huesIn(readKept(KEPT))).filter(([name]) => name !== photo);
            setKept(KEPT, JSON.stringify(Object.fromEntries([...all.slice(1 - MOST), [photo, hues.map(Math.round)]])));
          },
          { width: DOTS, height: DOTS },
        );
      } catch (e) {
        noted('clock colour')(e);
      }
    }, 150 + tries * 250);
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, [photo, tries]);
  const side = DOTS / PixelRatio.get();
  return (
    <View pointerEvents="none" style={styles.reader} importantForAccessibility="no-hide-descendants">
      <Svg ref={svg} width={side} height={side}>
        <Image href={{ uri: photo }} width={side} height={side} preserveAspectRatio="xMidYMid slice" />
      </Svg>
    </View>
  );
}

/** What is inside takes its clock's colour from this wallpaper. `reads`: a photo not seen before is looked at. */
export function WallpaperInk({ picture, photo, reads, children }: Hanging & { reads: boolean; children: ReactNode }) {
  const kept = useKept(KEPT);
  const hues = useMemo(() => huesIn(kept), [kept]);
  const known = !photo || Object.hasOwn(hues, photo);
  // The app's own pictures say their colours; a photo is read once.
  const found = photo ? hues[photo] : picture?.hues;
  const tones = useMemo(() => ({ one: tonesOf(found?.[0] ?? null), many: manyTonesOf(found ?? []) }), [found]);
  return (
    <Tones.Provider value={tones}>
      {reads && !known && <Reader key={photo} photo={photo} />}
      {children}
    </Tones.Provider>
  );
}

const styles = StyleSheet.create({
  // Android draws nothing of what is wholly clear.
  reader: { position: 'absolute', left: 0, top: 0, opacity: 0.02 },
});
