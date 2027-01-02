import { LauncherKit } from '../../modules/launcher-kit';

/**
 * Google Drive for Backup and Restore. The key comes from Google Play services (DriveAuth.kt, from the APK after that of
 * 1 January); with it the app reaches only the files it made itself ("drive.file"): a folder of its own and the backups in it.
 */

const native = () => LauncherKit;

/** Whether this APK can reach Google Drive at all. */
export const driveBuiltIn = () => typeof native()?.driveTokenAsync === 'function';

export const FOLDER = 'Phone Themes backups';
export const NAME_START = 'Phone Themes backup';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

let key: { token: string; at: number } | null = null;
const FRESH = 40 * 60 * 1000;

/** The key to Drive. `ask`: Google's page may come up (only when the person tapped something). */
export async function driveToken(ask = false): Promise<string | null> {
  if (key && Date.now() - key.at < FRESH) return key.token;
  const token = (await native()?.driveTokenAsync?.(ask)) ?? null;
  key = token ? { token, at: Date.now() } : null;
  return token;
}

export class DriveError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
  }
}

/** One call to Drive; once more with a new key when the old one was no longer taken. */
async function call(url: string, init: RequestInit = {}, again = true): Promise<Response> {
  const token = await driveToken();
  if (!token) throw new DriveError('Google Drive is not connected', 401);
  const answer = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` } });
  if (answer.status === 401 && again) {
    key = null;
    return call(url, init, false);
  }
  if (!answer.ok) throw new DriveError(`Google Drive answered ${answer.status}`, answer.status);
  return answer;
}

const q = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

let folderId: string | null = null;
/** The app's own folder in Drive, made the first time. */
async function folder(): Promise<string> {
  if (folderId) return folderId;
  const query = `name='${q(FOLDER)}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const found = (await (await call(`${API}/files?q=${encodeURIComponent(query)}&fields=files(id)&spaces=drive`)).json()) as { files?: { id: string }[] };
  if (found.files?.[0]) return (folderId = found.files[0].id);
  const made = (await (
    await call(`${API}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }),
    })
  ).json()) as { id: string };
  return (folderId = made.id);
}

export type DriveFile = { id: string; name: string; size: number; at: string };

/** The backups in the folder, newest first. */
export async function listBackups(): Promise<DriveFile[]> {
  const query = `'${q(await folder())}' in parents and trashed=false`;
  const got = (await (
    await call(`${API}/files?q=${encodeURIComponent(query)}&orderBy=createdTime desc&pageSize=100&fields=files(id,name,size,createdTime)`)
  ).json()) as { files?: { id: string; name: string; size?: string; createdTime: string }[] };
  return (got.files ?? [])
    .filter((f) => f.name.startsWith(NAME_START))
    .map((f) => ({ id: f.id, name: f.name, size: Number(f.size ?? 0), at: f.createdTime }));
}

/** A new file in the folder. */
export async function uploadBackup(name: string, text: string): Promise<DriveFile> {
  const boundary = `phone-themes-${Date.now().toString(36)}`;
  const meta = JSON.stringify({ name, parents: [await folder()], mimeType: 'application/json' });
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${boundary}--`;
  const made = (await (
    await call(`${UPLOAD}/files?uploadType=multipart&fields=id,name,size,createdTime`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    })
  ).json()) as { id: string; name: string; size?: string; createdTime: string };
  return { id: made.id, name: made.name, size: Number(made.size ?? text.length), at: made.createdTime };
}

export const downloadBackup = async (id: string) => (await call(`${API}/files/${encodeURIComponent(id)}?alt=media`)).text();

/** Only the newest `keep` stay; older ones go to Drive's bin by themselves. */
export async function keepNewest(keep: number): Promise<number> {
  const old = (await listBackups()).slice(Math.max(1, keep));
  for (const f of old) await call(`${API}/files/${encodeURIComponent(f.id)}`, { method: 'DELETE' }).catch(() => undefined);
  return old.length;
}

/** The Google account the backups go to, for the page (kept on this phone only). */
export async function driveAccount(): Promise<string | null> {
  try {
    const got = (await (await call(`${API}/about?fields=user(emailAddress)`)).json()) as { user?: { emailAddress?: string } };
    return got.user?.emailAddress ?? null;
  } catch {
    return null;
  }
}

/** The key given back: Google forgets that this app may keep its files there. The backups stay in Drive. */
export async function disconnectDrive() {
  const token = key?.token ?? (await native()?.driveTokenAsync?.(false).catch(() => null)) ?? null;
  key = null;
  folderId = null;
  if (token) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => undefined);
}
