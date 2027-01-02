import { useEffect, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import Svg, { Image } from 'react-native-svg';

import { readKept, setKept, useKept } from '../settings/kept';
import { noted } from '../support/errorLog';
import type { Backdrop } from '../scenery';
import { pixelsOf, type Pixels } from './smallPng';

/**
 * The colours of one's own photo, as the app's own pictures have theirs: its top, its middle and its foot. The status bar's
 * strip, the recent apps and the glass of the sheets take them, so that they match the photo and not the picture hung before.
 */
const KEPT = 'photoStripes';
const MOST = 30;
type Stripes = Record<string, readonly string[]>;

function stripesIn(text: string): Stripes {
  try {
    const all: unknown = JSON.parse(text || '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? (all as Stripes) : {};
  } catch {
    return {};
  }
}

const hex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');

/** The mean colour of the rows from `from` up to `to` (shares of the height); null where nothing of it can be seen. */
function meanOf({ width, height, data }: Pixels, from: number, to: number): string | null {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = Math.floor(from * height); y < Math.max(Math.floor(from * height) + 1, Math.ceil(to * height)); y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3]! < 200) continue;
      r += data[i]!;
      g += data[i + 1]!;
      b += data[i + 2]!;
      n++;
    }
  }
  return n ? `#${hex(r / n)}${hex(g / n)}${hex(b / n)}` : null;
}

/** Top, middle and foot, as a wallpaper's `colors` are; undefined until the picture is there. */
export function stripesOfPixels(p: Pixels): string[] | undefined {
  const top = meanOf(p, 0, 0.12);
  const middle = meanOf(p, 0.4, 0.6);
  const foot = meanOf(p, 0.85, 1);
  return top && middle && foot ? [top, middle, foot] : undefined;
}

export const photoStripesNow = (photo: string) => (photo ? (stripesIn(readKept(KEPT))[photo] ?? null) : null);

/** The photo's colours, once read (null before, or for no photo). */
export function usePhotoStripes(photo: string): readonly string[] | null {
  const kept = useKept(KEPT);
  return photo ? (stripesIn(kept)[photo] ?? null) : null;
}

/** The colours of what hangs there: the picture's own, or the photo's once they are read (until then the fallback). */
export function coloursOf({ picture, photo }: Backdrop, stripes: readonly string[] | null, fallback: readonly string[]): readonly string[] {
  if (!photo) return picture.colors;
  return stripes ?? fallback;
}

/** So many dots across are enough, and so often it is tried again while the photo is still being read. */
const DOTS = 16;
const TRIES = 8;

/** Reads the photo's colours once: it is drawn very small and hardly to be seen, and that picture is asked for. */
export function PhotoStripesReader({ photo }: { photo: string }) {
  const svg = useRef<Svg>(null);
  const [tries, setTries] = useState(0);
  const known = usePhotoStripes(photo);
  useEffect(() => {
    if (!photo || known) return;
    let here = true;
    const timer = setTimeout(() => {
      try {
        svg.current?.toDataURL(
          (file) => {
            if (!here) return;
            const pixels = pixelsOf(file);
            const stripes = pixels ? stripesOfPixels(pixels) : undefined;
            if (!stripes) {
              if (tries < TRIES) setTries(tries + 1);
              return;
            }
            const all = Object.entries(stripesIn(readKept(KEPT))).filter(([name]) => name !== photo);
            setKept(KEPT, JSON.stringify(Object.fromEntries([...all.slice(1 - MOST), [photo, stripes]])));
          },
          { width: DOTS, height: DOTS },
        );
      } catch (e) {
        noted('photo colours')(e);
      }
    }, 300 + tries * 300);
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, [photo, tries, known]);
  if (!photo || known) return null;
  const side = DOTS / PixelRatio.get();
  return (
    <View pointerEvents="none" style={styles.reader} importantForAccessibility="no-hide-descendants">
      <Svg ref={svg} width={side} height={side}>
        <Image href={{ uri: photo }} width={side} height={side} preserveAspectRatio="xMidYMid slice" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  // Android draws nothing of what is wholly clear.
  reader: { position: 'absolute', left: 0, top: 0, opacity: 0.02 },
});
