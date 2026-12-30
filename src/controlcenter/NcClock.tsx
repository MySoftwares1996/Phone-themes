import { useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import { FontPicks, GlassLine, stretched, StylePicks, Swatches, ThicknessLine } from '../lockscreen/clockParts';
import { DEFAULT_LOCK, type LockConfig } from '../lockscreen/config';
import { LockClock } from '../lockscreen/LockClock';
import { HoldPopup } from './HoldPopup';
import { columnOf } from './lying';
import { ClockFace, type NcFace } from './NcLook';

/** The Notification Center's large clock. A tap on it opens its glass, font and colour. */
export function NcClock({ now, size, face, onChange }: { now: number; size: number; face: NcFace; onChange: (face: NcFace) => void }) {
  const [open, setOpen] = useState(false);
  const { width } = useWindowDimensions();
  const lock: LockConfig = { ...DEFAULT_LOCK, ...face, clockSize: size };
  const set = (patch: Partial<LockConfig>) => {
    const { style, font, color, finish, clarity, weight } = { ...lock, ...patch };
    onChange({ style, font, color, finish, clarity, weight });
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Clock style" onPress={() => setOpen(true)}>
        {face.style === 'compact' ? (
          <ClockFace now={now} size={size} />
        ) : (
          <LockClock
            now={new Date(now)}
            format={(d) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]\.?M\.?$/i, '')}
            look={{ ...face, size }}
            maxWidth={columnOf(width) - 60}
            maxHeight={Math.round(size * 1.75)}
          />
        )}
      </Pressable>
      {open && (
        <HoldPopup title="Clock style" onClose={() => setOpen(false)}>
          {/* Not "Side", which needs two tall lines. */}
          <StylePicks lock={lock} set={set} without="side" />
          {stretched(lock) && <FontPicks lock={lock} set={set} />}
          {face.style !== 'compact' && <Swatches lock={lock} set={set} />}
          <GlassLine lock={lock} set={set} />
          {stretched(lock) && <ThicknessLine lock={lock} set={set} />}
        </HoldPopup>
      )}
    </>
  );
}
