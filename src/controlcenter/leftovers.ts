import { useCallback, useEffect, useMemo, useState } from 'react';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';

type Note = Pick<AppNotification, 'key' | 'packageName' | 'postTime' | 'clearable'>;
type Sweep = { at: number; packages: ReadonlySet<string>; seen: ReadonlySet<string> };

/**
 * An app's "group summary" is not listed while its own notifications are. Clearing those brings it up, as if the
 * notification had come back. It was part of what was cleared: older than the clearing, of an app that was cleared, and
 * not on show then.
 */
export function isLeftover(n: Note, sweeps: Sweep[]): boolean {
  return n.clearable !== false && sweeps.some((s) => n.postTime <= s.at && s.packages.has(n.packageName) && !s.seen.has(n.key));
}

/** The list without what surfaced after a clearing, which is cleared too. Tell `swept` what was cleared. */
export function useLeftovers<T extends Note>(items: T[]) {
  const [sweeps, setSweeps] = useState<Sweep[]>([]);
  const left = useMemo(() => items.filter((n) => isLeftover(n, sweeps)), [items, sweeps]);
  useEffect(() => {
    for (const n of left) LauncherKit?.dismissNotification?.(n.key);
  }, [left]);
  const kept = useMemo(() => (left.length ? items.filter((n) => !isLeftover(n, sweeps)) : items), [items, left, sweeps]);
  const swept = useCallback(
    (cleared: T[]) => {
      if (cleared.length === 0) return;
      setSweeps((before) => [...before, { at: Date.now(), packages: new Set(cleared.map((n) => n.packageName)), seen: new Set(items.map((n) => n.key)) }]);
    },
    [items],
  );
  return [kept, swept] as const;
}
