import { Directory, File } from 'expo-file-system';

/**
 * The folder the person picked once for the automatic backups (Android keeps the app's right to it). Each backup is a new
 * file there, named by its time, so the newest sorts first.
 */

export const NAME_START = 'Phone Themes backup';

export type FolderFile = { uri: string; name: string; size: number; at: string };

/** The time in the name ("… 2027-01-02 1640.json"), else the file's own. */
function timeOf(name: string, fallback?: number): string {
  const m = /(\d{4})-(\d{2})-(\d{2})(?: (\d{2})(\d{2}))?/.exec(name);
  if (m) return new Date(+m[1]!, +m[2]! - 1, +m[3]!, +(m[4] ?? 0), +(m[5] ?? 0)).toISOString();
  return new Date(fallback ?? 0).toISOString();
}

/** The backups in the folder, newest first. */
export function listBackups(uri: string): FolderFile[] {
  return new Directory(uri)
    .list()
    .filter((f): f is File => f instanceof File && f.name.startsWith(NAME_START) && f.name.endsWith('.json'))
    .map((f) => ({ uri: f.uri, name: f.name, size: f.size ?? 0, at: timeOf(f.name, f.modificationTime ?? undefined) }))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.name.localeCompare(a.name)));
}

export function writeBackup(uri: string, name: string, text: string) {
  new Directory(uri).createFile(name, 'application/json').write(text);
}

export const readBackup = (uri: string) => new File(uri).text();

/** Only the newest `keep` stay; the older ones are deleted. How many went. */
export function keepNewest(uri: string, keep: number): number {
  const old = listBackups(uri).slice(Math.max(1, keep));
  let gone = 0;
  for (const f of old) {
    try {
      new File(f.uri).delete();
      gone++;
    } catch {
      // One that cannot be deleted stays; the others still go.
    }
  }
  return gone;
}
