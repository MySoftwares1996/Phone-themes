import { LauncherKit } from '../../modules/launcher-kit';
import { CLEAR_STYLES, type ClearStyle } from './ClearButton';
import { noted } from '../support/errorLog';

/** How the owner has set up the Notification Center. */
export type NcLook = {
  /** One app's notifications in a stack, or every one on its own. */
  stack: boolean;
  /** Apps whose words are left out here. */
  hidden: string[];
  /** The button that clears them all. */
  clear: ClearStyle;
};

export const DEFAULT_NC: NcLook = { stack: true, hidden: [], clear: 'foot' };

/** Saves from before 1 January 2027 also hold a large clock, which is no longer there: it is passed over. */
export function loadNc(): NcLook {
  try {
    const s = (JSON.parse(LauncherKit?.getSetting('ncLook') || '{}') ?? {}) as Partial<NcLook>;
    return {
      stack: s.stack !== false,
      hidden: Array.isArray(s.hidden) ? s.hidden.filter((p): p is string => typeof p === 'string') : [],
      clear: CLEAR_STYLES.some((c) => c.id === s.clear) ? s.clear! : 'foot',
    };
  } catch (e) {
    noted('NotificationCenter')(e);
    return DEFAULT_NC;
  }
}

export const saveNc = (look: NcLook) => LauncherKit?.setSetting('ncLook', JSON.stringify(look));
