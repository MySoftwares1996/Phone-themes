import { themed } from '../pixel/md';
import { LauncherKit } from '../../modules/launcher-kit';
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
};

export const CLOCK = { min: 36, max: 110, usual: 64 };
export const DEFAULT_NC: NcLook = { clock: 0, stack: true, hidden: [] };

export function loadNc(): NcLook {
  try {
    const s = (JSON.parse(LauncherKit?.getSetting('ncLook') || '{}') ?? {}) as Partial<NcLook>;
    return {
      clock: typeof s.clock === 'number' && s.clock > 0 ? Math.min(CLOCK.max, Math.max(CLOCK.min, s.clock)) : 0,
      stack: s.stack !== false,
      hidden: Array.isArray(s.hidden) ? s.hidden.filter((p): p is string => typeof p === 'string') : [],
    };
  } catch (e) {
    noted('NotificationCenter')(e);
    return DEFAULT_NC;
  }
}

export const saveNc = (look: NcLook) => LauncherKit?.setSetting('ncLook', JSON.stringify(look));

export function ClockFace({ now, size }: { now: number; size: number }) {
  const time = new Date(now).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]\.?M\.?$/i, '');
  return (
    <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[styles.clock, { fontSize: size, lineHeight: Math.round(size * 1.15) }]}>
      {time}
    </Text>
  );
}

const styles = themed(() => ({
  clock: { color: '#FFFFFF', fontWeight: '800', textAlign: 'center' },
}));
