import { LauncherKit, type InstalledApp } from '../modules/launcher-kit';
import { noted } from './support/errorLog';

const KEY = 'librarySeen';
/** An app stays in "Recently Added" this long. */
const DAYS = 14;

/** Every package seen so far, and when each one that came later was first seen. */
type Seen = { known: string[]; added: Record<string, number> };

/**
 * The packages installed in the last two weeks, newest first. The first look only remembers what is there
 * (nothing counts as new yet), so the list starts empty.
 */
export function recentlyAdded(apps: InstalledApp[], now = Date.now()): string[] {
  if (apps.length === 0) return [];
  try {
    const raw = LauncherKit?.getSetting(KEY);
    const before = raw ? (JSON.parse(raw) as Seen) : null;
    const installed = apps.map((a) => a.packageName);
    const known = new Set(before?.known ?? installed);
    const added: Record<string, number> = {};
    for (const [p, time] of Object.entries(before?.added ?? {})) {
      if (now - time < DAYS * 24 * 3600 * 1000 && installed.includes(p)) added[p] = time;
    }
    for (const p of installed) if (!known.has(p)) added[p] = now;
    // Nothing is forgotten, so a list that is briefly incomplete cannot make old apps look new.
    const next = JSON.stringify({ known: [...new Set([...known, ...installed])], added });
    if (next !== raw) LauncherKit?.setSetting(KEY, next);
    return Object.keys(added).sort((a, b) => added[b] - added[a]);
  } catch (e) {
    noted('Library')(e);
    return [];
  }
}
