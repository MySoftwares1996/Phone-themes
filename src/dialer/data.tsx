import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {AppState} from 'react-native';
import {Native, onNativeRaw, quiet} from './native';
import type {CallEntry} from './logic/recents';
import type {ContactEntry} from './logic/contacts';
import {ContactIndex} from './logic/contacts';

interface DataCtx {
  recents: CallEntry[];
  contacts: ContactEntry[];
  index: ContactIndex;
  reload: () => void;
  /** False until the first load of the call log and contacts has finished (so screens don't flash "No Recents"). */
  ready: boolean;
}

const Ctx = createContext<DataCtx>({recents: [], contacts: [], index: new ContactIndex([]), reload: () => {}, ready: false});
export const useData = () => useContext(Ctx);

/** Loads the call log + contacts, and reloads when the app resumes or either changes. */
export function DataProvider({children}: {children: React.ReactNode}) {
  const [recents, setRecents] = useState<CallEntry[]>([]);
  const [contacts, setContacts] = useState<ContactEntry[]>([]);
  const [ready, setReady] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // What is on screen now: the same answer again (most returns to the app) redraws and re-sorts nothing.
  const shown = useRef({recents: '', contacts: ''});

  const load = useCallback(async () => {
    // Each list on its own: a failure in one (e.g. a missing permission) must not blank the other.
    const [r, c] = await Promise.allSettled([Native.recents(), Native.contacts()]);
    const fresh = (key: keyof typeof shown.current, value: unknown) => {
      const text = JSON.stringify(value);
      if (text === shown.current[key]) return false;
      shown.current[key] = text;
      return true;
    };
    if (r.status === 'fulfilled' && fresh('recents', r.value)) setRecents(r.value);
    if (c.status === 'fulfilled' && fresh('contacts', c.value)) setContacts(c.value);
    setReady(true);
  }, []);

  // Debounce bursts of change notifications; after a call ends give the system a moment to log it.
  const reload = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(load, 400);
  }, [load]);

  useEffect(() => {
    load();
    Native.watchData().catch(quiet);
    const off = onNativeRaw('dataChanged', reload);
    const sub = AppState.addEventListener('change', s => s === 'active' && reload());
    return () => {
      off();
      sub.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load, reload]);

  const index = useMemo(() => new ContactIndex(contacts), [contacts]);
  const value = useMemo(() => ({recents, contacts, index, reload, ready}), [recents, contacts, index, reload, ready]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
