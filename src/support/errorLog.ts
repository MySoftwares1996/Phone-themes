import { LauncherKit } from '../../modules/launcher-kit';

/**
 * Calls that may fail without hurting anything (opening an app, sharing, a permission prompt) used to swallow
 * the error. They now leave a short line here, so the problem report can say what failed and where, instead of
 * "I tapped and nothing happened". Kept in the launcher's settings.
 */

const KEY = 'quietErrors';
const MAX = 15;

type Entry = { t: number; where: string; why: string; n: number };

function read(): Entry[] {
  try {
    const raw = LauncherKit?.getSetting(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? (list as Entry[]) : [];
  } catch {
    return [];
  }
}

/** Use as `.catch(noted('Widgets'))`: records the failure and goes on. */
export function noted(where: string) {
  return (error?: unknown) => {
    try {
      const why = (error instanceof Error ? error.message : String(error ?? 'failed')).slice(0, 140);
      // In the phone's log too, where a device test can read it.
      console.warn(`[${where}] ${why}`);
      const list = read();
      // The same failure again just counts up (and moves to the end), so a stuck button, or two that fail in turn,
      // can't push everything else out.
      const at = list.findIndex((x) => x.where === where && x.why === why);
      const entry = at >= 0 ? list.splice(at, 1)[0] : { t: 0, where, why, n: 0 };
      entry.n += 1;
      entry.t = Date.now();
      list.push(entry);
      LauncherKit?.setSetting(KEY, JSON.stringify(list.slice(-MAX)));
    } catch {
      // never let the record get in the way of what the user was doing
    }
  };
}

export function clearQuietErrors() {
  LauncherKit?.setSetting(KEY, '[]');
}

/** Lines for the problem report, newest last. */
export function quietErrorLines(): string[] {
  return read()
    .filter((x) => x && typeof x.t === 'number' && typeof x.where === 'string')
    .map((x) => {
      const time = new Date(x.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
      return `${time}: ${x.where} - ${x.why}${x.n > 1 ? ` (x${x.n})` : ''}`;
    });
}
