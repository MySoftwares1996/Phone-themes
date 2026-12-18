import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { haptic } from '../../haptics';
import { LauncherKit, type ControlStatus, type SystemPanel, type TileKind } from '../../../modules/launcher-kit';
import { launchIntent } from '../../launch';
import { recordTileTap } from '../../support/tileLog';
import { every, onStatusChanged } from '../../hooks/changeEvents';
import { openApp } from '../InstalledAppIcon';
import { useTopEdge } from '../../hooks/useEdgeTrigger';
import { noted } from '../../support/errorLog';

/** How long a switch shows the new state while the phone catches up. */
const OPTIMISTIC_MS = 4000;

export function readStatus(): ControlStatus | null {
  try {
    return LauncherKit?.getControlStatus() ?? null;
  } catch {
    return null;
  }
}

/** Shallow equality of two status reads, so an unchanged read doesn't redraw the panel. */
function sameStatus(a: ControlStatus | null, b: ControlStatus | null) {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a) as (keyof ControlStatus)[];
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

/** Taps the phone's own quick-settings tile and notes the outcome and its time for the problem report. */
export function timedTap(toggle: NonNullable<NonNullable<typeof LauncherKit>['toggleSystemTileAsync']>, kind: TileKind) {
  // One at a time: each flip opens Android's quick settings under a cover for a moment, and two of those at once
  // (Wi-Fi then Bluetooth in quick succession) would trip over each other. A second tap waits its turn.
  const run = async () => {
    const started = Date.now();
    const ok = await toggle.call(LauncherKit, kind).catch(() => false);
    recordTileTap(kind, ok, Date.now() - started);
    return ok;
  };
  const turn = tapQueue.then(run, run);
  tapQueue = turn.then(
    () => undefined,
    () => undefined,
  );
  return turn;
}

let tapQueue: Promise<void> = Promise.resolve();

/** The new position of a switch from its optimistic patch ({ wifi: true } → true). */
function firstFlag(patch?: Partial<ControlStatus>): boolean | undefined {
  const v = patch ? Object.values(patch)[0] : undefined;
  return typeof v === 'boolean' ? v : undefined;
}

/** Opens an app by its Android category (calculator, gallery, ...). */
export function openByCategory(category: string, onClose: () => void) {
  onClose();
  launchIntent('android.intent.action.MAIN', {
    category,
    flags: 0x10000000,
  }).catch(noted('ControlCenter'));
}

/**
 * The phone's own screen recorder app, when there is one. (Android gives apps no way to start a recording
 * themselves.)
 */
export async function openScreenRecorder(onClose: () => void) {
  onClose();
  try {
    const apps = (await LauncherKit?.getInstalledAppsAsync()) ?? [];
    const rec = apps.find((a) => /screen\s*-?record|recorder/i.test(a.label) && !/voice|call|sound|audio/i.test(a.label));
    if (rec) {
      openApp(rec.packageName);
      return;
    }
  } catch {
    // fall through to the quick settings
  }
  // Android's own panel stays closed while this launcher is in use: nothing else to open.
}

/**
 * The phone's switches as the panels show and change them: the live state (read before the first frame, kept up to
 * date while open) and the ways to flip a switch right here (the real quick-settings tile, then Android's
 * own panel). Shared by the iPhone-style control centre and Pixel's shade and quick settings.
 */
export function useQuickControls(open: boolean, onClose: () => void) {
  const [status, setStatus] = useState<ControlStatus | null>(readStatus);
  const topEdge = useTopEdge(open);
  /**
   * Switches flipped by a tap show their new state at once; the phone's own reading takes over when it agrees,
   * or after a few seconds if it never does (the change didn't happen).
   */
  // Kept outside rendering (like the sheet controllers): a tap writes it, each reading of the phone prunes it.
  const [pending] = useState(() => new Map<keyof ControlStatus, { value: unknown; until: number }>());
  const withPending = useCallback((next: ControlStatus | null) => {
    if (!next || pending.size === 0) return next;
    const now = Date.now();
    const shown: Record<string, unknown> = { ...next };
    for (const [k, p] of pending) {
      if (next[k] === p.value || now > p.until) pending.delete(k);
      else shown[k] = p.value;
    }
    return shown as ControlStatus;
  }, [pending]);
  const refresh = useCallback(() => {
    const next = withPending(readStatus());
    // Only redraw when something really changed.
    setStatus((prev) => (sameStatus(prev, next) ? prev : next));
  }, [withPending]);
  const optimistic = useCallback((patch: Partial<ControlStatus>) => {
    const until = Date.now() + OPTIMISTIC_MS;
    for (const [k, v] of Object.entries(patch)) pending.set(k as keyof ControlStatus, { value: v, until });
    setStatus((s) => (s ? { ...s, ...patch } : s));
  }, [pending]);
  const forget = useCallback((key: keyof ControlStatus) => pending.delete(key), [pending]);

  // Fresh state before the first frame of the opening slide is drawn, not one frame later.
  useLayoutEffect(() => {
    // A deliberate second render before the first frame is painted: that frame then shows the current state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) refresh();
  }, [open, refresh]);

  // Keep the state live while open (it can also change from the system shade).
  useEffect(() => {
    if (!open) return;
    // Newer builds say when a switch changes; then the timer only catches brightness and the like.
    const id = setInterval(refresh, every(1500, 3000));
    const off = onStatusChanged(refresh);
    return () => {
      clearInterval(id);
      off();
    };
  }, [open, refresh]);

  /** Change a setting; `patch` is the new state to show at once. */
  const act = (fn: () => unknown, patch?: Partial<ControlStatus>) => {
    if (patch) {
      haptic('light');
      optimistic(patch);
    }
    fn();
    setTimeout(refresh, 150);
  };
  const panel = (kind: SystemPanel) => act(() => LauncherKit?.openSystemPanel(kind));
  /** A one-line tip at the top of the panel, gone after a few seconds. */
  const [tip, setTip] = useState<string | null>(null);
  useEffect(() => {
    if (!tip) return;
    const id = setTimeout(() => setTip(null), 4500);
    return () => clearTimeout(id);
  }, [tip]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!open) setTip(null);
  }, [open]);
  /** When a switch had to open Android's panel, say how to make it flip right here instead. */
  const tipFor = (_kind: TileKind) => {
    if (!topEdge) setTip('Turn on Settings › Control & notification centre › Swipe from the very top: switches then flip right here');
  };

  /**
   * Turn a switch on or off right here: the phone's own quick-settings tile, tapped by the app's top-swipe
   * (accessibility) service. Nothing else to install. When it can't, the caller opens Android's own panel for it.
   */
  const flipSwitch = async (kind: TileKind, _next: boolean | undefined, patch?: Partial<ControlStatus>) => {
    haptic('light');
    if (patch) optimistic(patch);
    const toggle = LauncherKit?.toggleSystemTileAsync;
    const ok = topEdge && toggle && LauncherKit ? await timedTap(toggle, kind) : false;
    if (!ok && patch) Object.keys(patch).forEach((k) => forget(k as keyof ControlStatus));
    refresh();
    return ok;
  };
  const flip = async (kind: TileKind, fallback: SystemPanel, patch?: Partial<ControlStatus>, next?: boolean) => {
    if (await flipSwitch(kind, next ?? firstFlag(patch), patch)) return;
    tipFor(kind);
    panel(fallback);
  };

  /**
   * The same for switches that have no panel of their own in the app: when it can't be flipped here, open the
   * phone's own settings page for it (and Settings itself if that is missing).
   */
  const flipOrOpen = async (kind: TileKind | null, action: string, patch?: Partial<ControlStatus>, next?: boolean) => {
    if (kind && (await flipSwitch(kind, next ?? firstFlag(patch), patch))) return;
    if (kind) tipFor(kind);
    onClose();
    launchIntent(action).catch(() => launchIntent('android.settings.SETTINGS').catch(noted('ControlCenter')));
  };

  /** Touch and hold a switch: its full settings page (Wi-Fi networks, Bluetooth devices). */
  const settingsPage = (action: string) => () => {
    haptic('medium');
    onClose();
    launchIntent(action).catch(() => launchIntent('android.settings.SETTINGS').catch(noted('ControlCenter')));
  };

  return { status, refresh, optimistic, forget, act, panel, tip, setTip, tipFor, flipSwitch, flip, flipOrOpen, settingsPage, topEdge };
}
