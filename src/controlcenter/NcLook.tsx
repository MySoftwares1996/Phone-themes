import { themed } from '../pixel/md';
import { LauncherKit } from '../../modules/launcher-kit';
import { DEFAULT_LOCK, normalizeLock, type LockConfig } from '../lockscreen/config';
import { Text } from '../design/systemFont';
import { noted } from '../support/errorLog';

/** How the owner has set up the Notification Center. */
export type NcLook = {
  /** A large clock over the list; 0 for none. */
  clock: number;
  /** One app's notifications in a stack, or every one on its own. */
  stack: boolean;
  /** Apps whose words are left out here. */
  hidden: string[];
  /** The large clock's glass, font and colour, chosen like the lock screen's. 'compact' is the plain figures. */
  face: NcFace;
};

/** Saves from before this take the rounded glass clock once; a choice made afterwards stays. */
const FACE_VERSION = 2;

export type NcFace = Pick<LockConfig, 'style' | 'font' | 'color' | 'finish' | 'clarity' | 'weight'>;

/** A saved face made whole, by the lock screen's own rules; nothing saved is the iPhone's rounded lilac figures. */
function faceOf(saved: unknown): NcFace {
  const { style, font, color, finish, clarity, weight } = normalizeLock({ ...DEFAULT_LOCK, style: 'rounded', color: 'lilac', ...(saved && typeof saved === 'object' ? saved : {}) });
  return { style, font, color, finish, clarity, weight };
}

export const CLOCK = { min: 36, max: 110, usual: 64 };
export const DEFAULT_NC: NcLook = { clock: 0, stack: true, hidden: [], face: faceOf(null) };

export function loadNc(): NcLook {
  try {
    const s = (JSON.parse(LauncherKit?.getSetting('ncLook') || '{}') ?? {}) as Partial<NcLook>;
    return {
      clock: typeof s.clock === 'number' && s.clock > 0 ? Math.min(CLOCK.max, Math.max(CLOCK.min, s.clock)) : 0,
      stack: s.stack !== false,
      hidden: Array.isArray(s.hidden) ? s.hidden.filter((p): p is string => typeof p === 'string') : [],
      face: faceOf((s as { faceVersion?: number }).faceVersion === FACE_VERSION ? s.face : null),
    };
  } catch (e) {
    noted('NotificationCenter')(e);
    return DEFAULT_NC;
  }
}

export const saveNc = (look: NcLook) => LauncherKit?.setSetting('ncLook', JSON.stringify({ ...look, faceVersion: FACE_VERSION }));

export function ClockFace({ now, size }: { now: number; size: number }) {
  const time = new Date(now).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]\.?M\.?$/i, '');
  return (
    <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[styles.clock, { fontSize: size, lineHeight: Math.round(size * 1.15) }]}>
      {time}
    </Text>
  );
}

const styles = themed(() => ({
  clock: { color: '#D9D6F5', fontWeight: '800', textAlign: 'center' },
}));
