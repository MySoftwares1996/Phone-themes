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

// Kept while the app lives: opening the phone screen again shows the last lists at once, not a blank page.
let last: {recents: CallEntry[]; contacts: ContactEntry[]; shown: {recents: string; contacts: string}} | null = null;

/** Loads the call log + contacts, and reloads when the app resumes or either changes. */
export function DataProvider({children}: {children: React.ReactNode}) {
  const [recents, setRecents] = useState<CallEntry[]>(last?.recents ?? []);
  const [contacts, setContacts] = useState<ContactEntry[]>(last?.contacts ?? []);
  const [ready, setReady] = useState(last != null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // What is on screen now: the same answer again (most returns to the app) redraws and re-sorts nothing.
  const shown = useRef({...(last?.shown ?? {recents: '', contacts: ''})});

  const reads = useRef(0);

  const load = useCallback(async () => {
    const read = ++reads.current;
    // Each list on its own: a failure in one (e.g. a missing permission) must not blank the other.
    const [r, c] = await Promise.allSettled([Native.recents(), Native.contacts()]);
    if (read !== reads.current) return; // a newer read is on its way
    const fresh = (key: keyof typeof shown.current, value: unknown) => {
      const text = JSON.stringify(value);
      if (text === shown.current[key]) return false;
      shown.current[key] = text;
      return true;
    };
    if (r.status === 'fulfilled' && fresh('recents', r.value)) setRecents(r.value);
    if (c.status === 'fulfilled' && fresh('contacts', c.value)) setContacts(c.value);
    setReady(true);
    last = {
      recents: r.status === 'fulfilled' ? r.value : (last?.recents ?? []),
      contacts: c.status === 'fulfilled' ? c.value : (last?.contacts ?? []),
      shown: {...shown.current},
    };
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
