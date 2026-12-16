import { LauncherKit } from '../../modules/launcher-kit';

/**
 * The last few quick-switch taps (Wi-Fi, Bluetooth, ...) from the Control Centre: which switch, whether the
 * phone's own tile flipped it, and how long that took. Kept in the launcher's settings (the Control Centre over
 * other apps runs apart from the home screen) so the problem report can show them. The time says what went
 * wrong: under a quarter second, Android's quick settings didn't open; about 3 seconds, the tile wasn't found
 * there; in between, the tile was tapped but the switch didn't change.
 */

const KEY = 'tileTaps';
const MAX = 12;

type Tap = { t: number; kind: string; ok: boolean; ms: number };

function read(): Tap[] {
  try {
    const raw = LauncherKit?.getSetting(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? (list as Tap[]) : [];
  } catch {
    return [];
  }
}

export function recordTileTap(kind: string, ok: boolean, ms: number) {
  try {
    const list = read();
    list.push({ t: Date.now(), kind, ok, ms: Math.round(ms) });
    LauncherKit?.setSetting(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    // never let the record get in the way of the switch
  }
}

function why(tap: Tap) {
  if (tap.ok) return 'switched';
  if (tap.ms < 250) return "failed: quick settings didn't open";
  if (tap.ms >= 2900) return 'failed: tile not found';
  return "failed: tapped, switch didn't change";
}

/** Lines for the problem report, newest last. */
export function tileTapLines(): string[] {
  return read()
    .filter((x) => x && typeof x.t === 'number' && typeof x.kind === 'string')
    .map((x) => {
      const time = new Date(x.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
      return `${time}: ${x.kind} - ${why(x)} (${x.ms} ms)`;
    });
}
