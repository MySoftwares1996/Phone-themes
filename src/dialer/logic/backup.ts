import {PREF_DEFAULTS} from '../prefSchema';

/** Settings backup: the app's saved settings as one piece of text you can keep anywhere. */
const MARK = 'dialer-backup';
// Things that describe this install or this moment rather than the person's choices. "Focus Now" without its end time
// would come back as "until I turn it off" and keep calls silent.
const SKIP = new Set(['onboarded', 'consent', 'focus_now', 'focus_until', 'app_lock', 'missed_seen']);

type Value = boolean | number | string;

/**
 * Only settings the app knows, with the type it expects, are saved or restored. A hand-edited or damaged file can
 * therefore never put a wrong kind of value where the phone side reads a number or an on/off switch.
 */
export function acceptable(key: string, v: unknown): v is Value {
  if (SKIP.has(key)) return false;
  if (/^speed_[2-9]$/.test(key) || key === 'default_sim' || key === 'dup_dismissed') return typeof v === 'string' && v.length <= 4000;
  if (/^note:[^:]{1,40}:\d{10,15}$/.test(key)) return typeof v === 'string' && v.length <= 600; // a call note
  if (!(key in PREF_DEFAULTS)) return false;
  const want = (PREF_DEFAULTS as Record<string, unknown>)[key];
  if (typeof want === 'number') return typeof v === 'number' && Number.isInteger(v) && Math.abs(v) < 1e9;
  return typeof v === typeof want;
}

export function buildBackup(prefs: Record<string, unknown>): string {
  const out: Record<string, Value> = {};
  for (const [k, v] of Object.entries(prefs)) if (acceptable(k, v)) out[k] = v;
  return JSON.stringify({app: MARK, version: 1, prefs: out});
}

/** The settings found in a backup, or null when the text is not one of ours. */
export function parseBackup(text: string): Record<string, Value> | null {
  try {
    const o = JSON.parse(text.trim());
    if (!o || o.app !== MARK || typeof o.prefs !== 'object' || o.prefs === null) return null;
    const out: Record<string, Value> = {};
    for (const [k, v] of Object.entries(o.prefs as Record<string, unknown>)) if (acceptable(k, v)) out[k] = v;
    return out;
  } catch {
    return null;
  }
}
