import { LauncherKit } from '../../modules/launcher-kit';

/**
 * Calls that may fail without hurting anything (opening an app, sharing, a permission prompt) used to swallow
 * the error. They now leave a short line here, so the problem report can say what failed and where, instead of
 * "I tapped and nothing happened". Kept in the launcher's settings (the panels run apart from the home screen).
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

/** Use as `.catch(noted('Dialer'))`: records the failure and goes on. */
export function noted(where: string) {
  return (error?: unknown) => {
    try {
      const why = (error instanceof Error ? error.message : String(error ?? 'failed')).slice(0, 140);
      const list = read();
      const last = list[list.length - 1];
      // The same failure again just counts up, so one stuck button can't push everything else out.
      if (last && last.where === where && last.why === why) {
        last.n += 1;
        last.t = Date.now();
      } else {
        list.push({ t: Date.now(), where, why, n: 1 });
      }
      LauncherKit?.setSetting(KEY, JSON.stringify(list.slice(-MAX)));
    } catch {
      // never let the record get in the way of what the user was doing
    }
  };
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
