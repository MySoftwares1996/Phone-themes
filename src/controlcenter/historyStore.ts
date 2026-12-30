import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';
import { decorate, readCcSettings, readOverrides, setOverride, type CcSettings, type HistoryItem, type Override, type Overrides } from './logic';
import { controlCenter, readSaved, writeSaved } from './native';

/** The saved notifications, once for every page of Settings that shows them: a change on one is there on the others. */
type Known = {
  items: HistoryItem[];
  overrides: Overrides;
  settings: CcSettings;
  /** When they were last read; what "today" is counted from. */
  now: number;
  access: boolean;
  /** The last change did not go through: said, not only logged. */
  stuck: boolean;
};

const read = (): Known => ({
  items: [],
  overrides: readOverrides(readSaved('overrides')),
  settings: readCcSettings(readSaved('settings')),
  now: Date.now(),
  access: !!LauncherKit?.hasNotificationAccess(),
  stuck: false,
});
let known: Known | null = null;
const listeners = new Set<() => void>();
const get = () => (known ??= read());
function put(patch: Partial<Known>) {
  // With no page open there is nothing to keep it for: it would be old by the next time.
  if (!listeners.size) return;
  known = { ...get(), ...patch };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
    // The last page has closed: read afresh the next time, and nothing private is held on to.
    if (!listeners.size) known = null;
  };
};

export function loadHistory() {
  put({ now: Date.now(), access: !!LauncherKit?.hasNotificationAccess() });
  controlCenter?.getHistoryAsync().then((items) => listeners.size && put({ items })).catch(noted('history'));
}

export function changeHistory(action: string, id = 0, on = false) {
  put({ stuck: false });
  return controlCenter?.changeHistoryAsync(action, id, on).then(loadHistory).catch((e: unknown) => {
    noted('history')(e);
    put({ stuck: true });
  });
}

/** What the person corrects by hand: another kind, another priority. */
export function correctHistory(id: number, patch: Override) {
  const overrides = setOverride(readOverrides(readSaved('overrides')), id, patch);
  writeSaved('overrides', overrides);
  put({ overrides });
}

export function saveHistorySettings(patch: Partial<CcSettings>) {
  const settings = { ...readCcSettings(readSaved('settings')), ...patch };
  writeSaved('settings', settings);
  put({ settings });
}

export function useHistory() {
  const state = useSyncExternalStore(subscribe, get);
  const items = useMemo(() => decorate(state.items, state.overrides), [state.items, state.overrides]);
  return { ...state, items };
}

/** For the page the others open from: reads now, after a new notification and on coming back from Android's settings. */
export function useHistoryLoading() {
  useEffect(() => {
    const first = setTimeout(loadHistory, 0);
    let later: ReturnType<typeof setTimeout> | undefined;
    // A new one is saved a moment after it is posted.
    const posted = LauncherKit?.addListener('onNotificationsChanged', () => {
      clearTimeout(later);
      later = setTimeout(loadHistory, 500);
    });
    const front = AppState.addEventListener('change', (s) => s === 'active' && loadHistory());
    return () => {
      clearTimeout(first);
      clearTimeout(later);
      posted?.remove();
      front.remove();
    };
  }, []);
}
