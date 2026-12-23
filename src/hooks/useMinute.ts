import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * The time, updated right on each minute and only while the launcher is on screen (it was redrawn every 10 to 20 s,
 * also while another app was in front). Caught up at once on return.
 */
export function useMinute(active = true) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      const d = new Date();
      setNow(d);
      if (AppState.currentState !== 'active') return;
      timer = setTimeout(schedule, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
    };
    schedule();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? schedule() : clearTimeout(timer)));
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [active]);
  return now;
}

/** "4:46", like iOS: no leading zero, no AM/PM. */
export function shortTime(now: Date) {
  return now
    .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    .replace(/\s?[AaPp]\.?\s?[Mm]\.?$/, '')
    .trim();
}
