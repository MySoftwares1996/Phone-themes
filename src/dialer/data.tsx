import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {AppState} from 'react-native';
import {Native, front, onFront, onNativeRaw, quiet} from './native';
import type {CallEntry} from './logic/recents';
import type {ContactEntry} from './logic/contacts';
import {ContactIndex} from './logic/contacts';

interface DataCtx {
  recents: CallEntry[];
  contacts: ContactEntry[];
  index: ContactIndex;
  reload: (wait?: number) => void;
  /** False until the first load of the call log and contacts has finished (so screens don't flash "No Recents"). */
  ready: boolean;
}

const Ctx = createContext<DataCtx>({recents: [], contacts: [], index: new ContactIndex([]), reload: () => {}, ready: false});
export const useData = () => useContext(Ctx);

// Kept while the app lives: opening the phone screen again shows the last lists at once, not a blank page.
let last: {recents: CallEntry[]; contacts: ContactEntry[]} | null = null;

/** The same rows with the same values, whatever the length: two lists are the same far sooner than two long texts. */
function sameRows<T extends object>(a: T[], b: T[]): boolean {
  return a.length === b.length && a.every((row, i) => (Object.keys(row) as (keyof T)[]).every(k => row[k] === b[i][k]));
}

/** Whom a number belongs to, for the pages of a call: they come up by themselves, without these lists. */
export function usePerson(number: string | null): ContactEntry | null {
  const [who, setWho] = useState<ContactEntry | null>(() => (number && last ? new ContactIndex(last.contacts).find(number) : null));
  useEffect(() => {
    if (!number) return setWho(null);
    let here = true;
    const look = (list: ContactEntry[]) => here && setWho(new ContactIndex(list).find(number));
    if (last) look(last.contacts);
    else Native.contacts().then(look).catch(quiet);
    return () => {
      here = false;
    };
  }, [number]);
  return who;
}

let shownNow = 0;
let ahead: {off: () => void; timer: ReturnType<typeof setTimeout> | null} | null = null;

async function readAhead() {
  const [r, c] = await Promise.allSettled([Native.recents(), Native.contacts()]);
  // Its own page is there by now, and reads for itself. Not both read: it asks again itself, and says why there is nothing.
  if (shownNow || r.status !== 'fulfilled' || c.status !== 'fulfilled') return;
  last = {recents: r.value, contacts: c.value};
}

/**
 * Before the phone app is opened for the first time: its lists are read while the home screen rests, and again after a change. It opened
 * with an empty page for half a second, and the pictures came after it (the owner's film of 1 January).
 */
export function readDataAhead() {
  if (ahead || shownNow || last) return;
  const later = {off: () => {}, timer: null as ReturnType<typeof setTimeout> | null};
  ahead = later;
  later.off = onNativeRaw('dataChanged', () => {
    if (shownNow) return;
    if (later.timer) clearTimeout(later.timer);
    later.timer = setTimeout(() => {
      later.timer = null;
      if (!shownNow) void readAhead();
    }, 2500);
  });
  Native.watchData().catch(quiet);
  void readAhead();
}

/** Loads the call log + contacts, and reloads when the app resumes or either changes. */
export function DataProvider({children}: {children: React.ReactNode}) {
  const [recents, setRecents] = useState<CallEntry[]>(last?.recents ?? []);
  const [contacts, setContacts] = useState<ContactEntry[]>(last?.contacts ?? []);
  const [ready, setReady] = useState(last != null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // What is on screen now: the same answer again (most returns to the app) redraws and re-sorts nothing.
  const shown = useRef({recents, contacts});

  const reads = useRef(0);

  const load = useCallback(async () => {
    const read = ++reads.current;
    const now = shown.current;
    // Each list on its own: a failure in one (e.g. a missing permission) must not blank the other, and the calls are shown as soon as
    // they are read, not only after hundreds of people too.
    await Promise.allSettled([
      Native.recents().then(r => {
        if (read === reads.current && !sameRows(now.recents, r)) setRecents((now.recents = r));
      }),
      Native.contacts().then(c => {
        if (read === reads.current && !sameRows(now.contacts, c)) setContacts((now.contacts = c));
      }),
    ]);
    if (read !== reads.current) return; // a newer read is on its way
    setReady(true);
    last = {...now};
  }, []);

  // Debounce bursts of change notifications; after a call ends give the system a moment to log it.
  const reload = useCallback((wait = 400) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      load();
    }, wait);
  }, [load]);

  useEffect(() => {
    shownNow++;
    load();
    Native.watchData().catch(quiet);
    // Out of sight it waits for the last of them: a sync of a few hundred contacts had the whole address book read
    // again and again behind the home screen.
    const off = onNativeRaw('dataChanged', () => reload(front() ? 400 : 2500));
    // Coming back to the phone app, perhaps from Android's Settings with a permission given. The home screen shares
    // this JavaScript: every Home press read the whole address book again, just as the home screen came up.
    const sub = AppState.addEventListener('change', s => s === 'active' && front() && reload());
    // Something changed meanwhile and is not read yet: at once then, so that a missed call is in the list as it opens.
    const shownAgain = onFront(screen => screen && reload(timer.current ? 0 : 400));
    return () => {
      shownNow--;
      off();
      sub.remove();
      shownAgain();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load, reload]);

  const index = useMemo(() => new ContactIndex(contacts), [contacts]);
  const value = useMemo(() => ({recents, contacts, index, reload, ready}), [recents, contacts, index, reload, ready]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
