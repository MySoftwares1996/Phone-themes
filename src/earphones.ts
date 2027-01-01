import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { controlCenter } from './controlcenter/native';
import { whenCalm } from './design/calm';
import { callCovers } from './dialer/calls';
import { noted } from './support/errorLog';

/** What was connected at the last look. */
export type Look = { name: string | null; at: number };
export type Earphones = { name: string; battery: number | null };

/** A look further back than this does not tell when something was connected. */
const LONG_AGO = 10 * 60_000;
const LOOK_MS = 5000;
/** Every so many looks, and whenever the battery of what is connected is another one, the phone is asked for all it knows. */
const WHOLE = 3;
const SHOWN_MS = 12_000;
/** These connect as well, and play nothing. */
const NO_SOUND = /watch|band|\bfit|gear|mouse|keyboard|pencil|printer|laptop|macbook/i;

/** Whether sound can come out of a device of this name. */
export const canPlay = (name?: string | null): name is string => !!name && !NO_SOUND.test(name);

/** Whether what is there now has only just been connected. */
export function justConnected(before: Look | null, name: string | null, now: number) {
  return !!name && !!before && before.name !== name && now - before.at < LONG_AGO && !NO_SOUND.test(name);
}

/** The earphones that were connected a moment ago, while the home screen is on show. */
export function useEarphones(active: boolean) {
  const [here, setHere] = useState<Earphones | null>(null);
  const last = useRef<Look | null>(null);
  const hide = useCallback(() => setHere(null), []);
  useEffect(() => {
    if (!active || !controlCenter) return;
    let battery: number | undefined;
    let looks = 0;
    // The name comes only with everything else the phone knows, which takes it long enough for a movement to stumble. Most
    // looks ask for the earphones' battery alone.
    const away = () => AppState.currentState !== 'active' || callCovers();
    const glance = () => {
      if (away()) return;
      const now = LauncherKit?.getBudsBattery?.();
      if (now !== battery || ++looks >= WHOLE) look();
      battery = now;
    };
    const look = () => {
      if (away()) return;
      looks = 0;
      try {
        const { bluetooth, bluetoothName, bluetoothBattery } = controlCenter!.getState();
        const name = (bluetooth && bluetoothName) || null;
        const now = Date.now();
        if (justConnected(last.current, name, now)) setHere({ name: name!, battery: bluetoothBattery ?? null });
        else if (!name) setHere(null);
        last.current = { name, at: now };
      } catch (e) {
        noted('Earphones')(e);
      }
    };
    // Not in the way of what is moving: the phone takes a moment to answer.
    let stop: (() => void) | undefined = whenCalm(look);
    const timer = setInterval(glance, LOOK_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      stop?.();
      stop = whenCalm(look);
    });
    return () => {
      stop?.();
      clearInterval(timer);
      sub.remove();
    };
  }, [active]);
  useEffect(() => {
    if (!here) return;
    const timer = setTimeout(hide, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [here, hide]);
  return { here: active ? here : null, hide };
}
