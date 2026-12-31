import { useState, type ComponentType } from 'react';

/**
 * Screens that are not the first thing to be seen: their code is loaded as they are first shown, or a while after the start
 * (`loadTheRest`), whichever comes first. All of it at the start stood between a tap on Home, a restart or a call and its screen.
 */
const waiting: (() => unknown)[] = [];

/** `shown`: once it was true the screen stays, so that it can go the way it came. */
export function later<P extends object>(load: () => ComponentType<P>) {
  let Screen: ComponentType<P> | undefined;
  const get = () => (Screen ??= load());
  waiting.push(get);
  return function Later({ shown = true, ...props }: P & { shown?: boolean }) {
    const [was, setWas] = useState(shown);
    if (shown && !was) setWas(true);
    if (!shown && !was) return null;
    const Now = get();
    return <Now {...(props as unknown as P)} />;
  };
}

/** The home screen has come to rest by then. */
const FIRST_MS = 1500;
/** Between two of them, so that a finger is never kept waiting for more than one. */
const NEXT_MS = 200;

/** Loads what is still waiting, one by one, so that the first opening of each is as quick as the next. Gives back how to call it off. */
export function loadTheRest(also: (() => unknown)[] = []) {
  const all = [...waiting, ...also];
  let timer: ReturnType<typeof setTimeout>;
  const next = () => {
    const load = all.shift();
    if (!load) return;
    try {
      load();
    } catch {
      // It will say so itself as it is shown, where its guard hears of it.
    }
    timer = setTimeout(next, NEXT_MS);
  };
  timer = setTimeout(next, FIRST_MS);
  return () => clearTimeout(timer);
}
