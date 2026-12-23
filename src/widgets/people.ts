import { LauncherKit } from '../../modules/launcher-kit';

/** Starts a call (digits, + * #); the phone's dial pad opens with the number instead if calling isn't allowed. */
export function placeCall(number: string) {
  const clean = number.replace(/[^\d+*#]/g, '');
  if (clean) LauncherKit?.placeCall(clean);
}

/** "10:42", "Yesterday", "Monday" or "12/03/26", like iOS Recents. */
export function formatWhen(ms: number, now = Date.now()) {
  const d = new Date(ms);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const day = 86400000;
  if (ms >= today.getTime()) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (ms >= today.getTime() - day) return 'Yesterday';
  if (ms >= today.getTime() - 6 * day) return d.toLocaleDateString([], { weekday: 'long' });
  return d.toLocaleDateString([], { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function initials(name: string) {
  const parts = name
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .trim()
    .split(/\s+/);
  const letters = (parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '');
  return letters.toUpperCase() || '#';
}

/** Two-tone colours for the avatar circles: light at the top, deeper below. */
const AVATAR_COLORS: [string, string][] = [
  ['#FF6B7A', '#D9264A'],
  ['#4DA3FF', '#2F5BFF'],
  ['#3BE08A', '#14A85A'],
  ['#FFB347', '#F07B12'],
  ['#B48CFF', '#7B4DE8'],
  ['#FF8FA3', '#E4456A'],
  ['#4FD8E8', '#1798B8'],
  ['#FFD25E', '#E0A019'],
];

function hashOf(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** The pair of colours for a person's avatar (the same name always gets the same pair). */
export function avatarColors(name: string): [string, string] {
  return AVATAR_COLORS[hashOf(name) % AVATAR_COLORS.length];
}
