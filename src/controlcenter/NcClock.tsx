import { useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import { ColourPicks, FinishPicks, FontPicks, GlassLine, ThicknessLine } from '../lockscreen/clockParts';
import { DEFAULT_LOCK, fromWallpaper, type LockConfig } from '../lockscreen/config';
import { focusPicture, useFocus } from '../focus';
import { WallpaperInk } from '../lockscreen/ink';
import { LockClock } from '../lockscreen/LockClock';
import { wallpaperOf } from '../lockscreen/LockWallpaper';
import { HoldPopup } from './HoldPopup';
import { columnOf } from './lying';
import type { NcFace } from './NcLook';

/** The Notification Center's large clock. A tap on it opens its glass, font and colour. */
export function NcClock({ now, size, face, onChange }: { now: number; size: number; face: NcFace; onChange: (face: NcFace) => void }) {
  const [open, setOpen] = useState(false);
  const { width } = useWindowDimensions();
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
        <LockClock
          now={new Date(now)}
          format={(d) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]\.?M\.?$/i, '')}
          // There is room for one line here; narrow figures may be taller.
          look={{ ...face, style: 'big', size: Math.round(size * (face.font === 'tall' ? 1.6 : 1)) }}
          maxWidth={columnOf(width) - 60}
        />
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
