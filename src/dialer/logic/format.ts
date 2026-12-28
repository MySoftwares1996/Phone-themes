/** m:ss, or h:mm:ss for long calls (e.g. 0:11). */
export function formatElapsed(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const two = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}

/** Whole seconds since a wall-clock time in ms (never negative, even if the clocks disagree slightly). */
export function elapsedSec(sinceMs: number, nowMs: number = Date.now()): number {
  return Math.max(0, Math.floor((nowMs - sinceMs) / 1000));
}

/** Call-log duration: "Not connected", "42s", "3m 05s", "1h 02m". */
export function formatDuration(sec: number): string {
  const two = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  if (sec <= 0) return 'Not connected';
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${two(sec % 60)}s`;
  return `${Math.floor(sec / 3600)}h ${two(Math.floor((sec % 3600) / 60))}m`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}

/** "5 min ago", "2 h ago", "Yesterday", else a short date. */
export function relativeTime(ms: number, now: number = Date.now()): string {
  const diff = Math.max(0, now - ms);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
}

export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${d.toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'})}, ${d.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'})}`;
}

/** The time as the list shows it: "3:29 PM" today, "Yesterday", otherwise "10 Dec". */
export function listTime(ms: number, now: number = Date.now()): string {
  const d = new Date(ms);
  const n = new Date(now);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((day(n) - day(d)) / 86400000);
  if (diffDays <= 0) return d.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
}
