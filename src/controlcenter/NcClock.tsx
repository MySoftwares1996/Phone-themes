import { useId, useMemo, useState } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import { ColourPicks, FinishPicks, FontPicks, GlassLine, ThicknessLine } from '../lockscreen/clockParts';
import { DEFAULT_LOCK, fromWallpaper, type LockConfig } from '../lockscreen/config';
import { focusPicture, useFocus } from '../focus';
import { WallpaperInk } from '../lockscreen/ink';
import { LockClock } from '../lockscreen/LockClock';
import { GLASS_HERE, GlassOver } from '../lockscreen/LiquidGlass';
import { wallpaperOf } from '../lockscreen/LockWallpaper';
import { HoldPopup } from './HoldPopup';
import { columnOf } from './lying';
import type { NcFace } from './NcLook';

/** The Notification Center's large clock. A tap on it opens its glass, font and colour. */
export function NcClock({ now, size, face, onChange }: { now: number; size: number; face: NcFace; onChange: (face: NcFace) => void }) {
  const [open, setOpen] = useState(false);
  const { width } = useWindowDimensions();
  const ground = `clock-ground${useId()}`;
  const liquid = GLASS_HERE && face.finish === 'glass';
  const lock: LockConfig = { ...DEFAULT_LOCK, ...face, clockSize: size };
  const set = (patch: Partial<LockConfig>) => {
    const { style, font, color, spread, finish, clarity, weight } = { ...lock, ...patch };
    onChange({ style, font, color, spread, finish, clarity, weight });
  };
  // The page lies over the home screen.
  const minute = Math.floor(now / 60_000);
  const focus = useFocus();
  const behind = useMemo(() => {
    const picture = focusPicture(focus);
    return picture ? { picture, photo: '' } : wallpaperOf({ wallpaper: 'same', photo: '' }, new Date(minute * 60_000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minute, focus?.mode]);
  return (
    <WallpaperInk {...behind} reads={open || fromWallpaper(face.color)}>
      <Pressable accessibilityRole="button" accessibilityLabel="Clock style" onPress={() => setOpen(true)}>
        {/* The phone does not say what it blurs behind this window. The glass takes the wallpaper's colours from here; the
            picture itself is not shown. */}
        {liquid && (
          <View nativeID={ground} collapsable={false} pointerEvents="none" style={styles.ground}>
            {behind.photo ? (
              <Image source={{ uri: behind.photo }} resizeMethod="resize" fadeDuration={0} blurRadius={8} resizeMode="cover" style={StyleSheet.absoluteFill} />
            ) : (
              behind.picture && <Image source={behind.picture.small} fadeDuration={0} blurRadius={8} resizeMode="cover" style={StyleSheet.absoluteFill} />
            )}
            <View style={[StyleSheet.absoluteFill, styles.dusk]} />
          </View>
        )}
        <GlassOver id={liquid ? ground : ''}>
        <LockClock
          now={new Date(now)}
          format={(d) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]\.?M\.?$/i, '')}
          // There is room for one line here; narrow figures may be taller.
          look={{ ...face, style: 'big', size: Math.round(size * (face.font === 'tall' || face.font === 'sleek' ? 1.6 : 1)) }}
          maxWidth={columnOf(width) - 60}
        />
        </GlassOver>
      </Pressable>
      {open && (
        <HoldPopup title="Clock style" onClose={() => setOpen(false)}>
          <FontPicks lock={lock} set={set} />
          <FinishPicks lock={lock} set={set} />
          <ColourPicks lock={lock} set={set} />
          <GlassLine lock={lock} set={set} />
          <ThicknessLine lock={lock} set={set} />
        </HoldPopup>
      )}
    </WallpaperInk>
  );
}

const styles = StyleSheet.create({
  ground: { position: 'absolute', left: -60, right: -60, top: -60, bottom: -60, opacity: 0 },
  dusk: { backgroundColor: 'rgba(38,24,36,0.3)' },
});
