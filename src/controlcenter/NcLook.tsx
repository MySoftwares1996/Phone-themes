import { LauncherKit } from '../../modules/launcher-kit';
import { CLEAR_STYLES, type ClearStyle } from './ClearButton';
import { DEFAULT_LOCK, inLiquidGlass, normalizeLock, type LockConfig } from '../lockscreen/config';
import { noted } from '../support/errorLog';

/** How the owner has set up the Notification Center. */
export type NcLook = {
  /** A large clock over the list; 0 for none. */
  clock: number;
  /** One app's notifications in a stack, or every one on its own. */
  stack: boolean;
  /** Apps whose words are left out here. */
  hidden: string[];
  /** The large clock's look, chosen like the lock screen's. */
  face: NcFace;
  /** The button that clears them all. */
  clear: ClearStyle;
};

/** Version 2 had the lock screen's clocks of then. Saves from before that take the glass clock once; 4 since glass is Liquid Glass. */
const FACE_VERSION = 4;

export type NcFace = Pick<LockConfig, 'style' | 'font' | 'color' | 'spread' | 'finish' | 'clarity' | 'weight'>;

/** A saved face made whole, by the lock screen's own rules; nothing saved is the iPhone's Liquid Glass. */
function faceOf(saved: unknown, version = FACE_VERSION): NcFace {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<NcFace>;
  const { style, font, color, spread, finish, clarity, weight } = normalizeLock({ ...DEFAULT_LOCK, version: version === 2 ? 5 : DEFAULT_LOCK.version, ...s });
  const face = { style, font, color, spread, finish, clarity, weight };
  if (version >= 4) return face;
  // Lilac was what this clock began with. Glass has the colour of what lies behind it.
  return inLiquidGlass({ ...face, color: s.color && s.color !== 'lilac' ? color : finish === 'glass' ? 'wallpaper' : 'lilac' });
}

export const CLOCK = { min: 36, max: 110, usual: 64 };
export const DEFAULT_NC: NcLook = { clock: 0, stack: true, hidden: [], face: faceOf(null), clear: 'foot' };

export function loadNc(): NcLook {
  try {
    const s = (JSON.parse(LauncherKit?.getSetting('ncLook') || '{}') ?? {}) as Partial<NcLook>;
    const version = Number((s as { faceVersion?: number }).faceVersion) || 0;
    return {
      clock: typeof s.clock === 'number' && s.clock > 0 ? Math.min(CLOCK.max, Math.max(CLOCK.min, s.clock)) : 0,
      stack: s.stack !== false,
      hidden: Array.isArray(s.hidden) ? s.hidden.filter((p): p is string => typeof p === 'string') : [],
      face: faceOf(version >= 2 ? s.face : null, version),
      clear: CLEAR_STYLES.some((c) => c.id === s.clear) ? s.clear! : 'foot',
    };
  } catch (e) {
    noted('NotificationCenter')(e);
    return DEFAULT_NC;
  }
}

export const saveNc = (look: NcLook) => LauncherKit?.setSetting('ncLook', JSON.stringify({ ...look, faceVersion: FACE_VERSION }));
