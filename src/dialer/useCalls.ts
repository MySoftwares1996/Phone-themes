import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type CallAudio, type CallInfo, type Contact, type RecentCall } from '../../modules/launcher-kit';

const NO_AUDIO: CallAudio = { muted: false, speaker: false, bluetooth: false };

/** The calls in progress and the audio state, kept live (polled, cheap: skipped while unchanged). */
export function useCalls() {
  const [state, setState] = useState<{ calls: CallInfo[]; audio: CallAudio }>({ calls: [], audio: NO_AUDIO });
  useEffect(() => {
    if (!LauncherKit) return;
    let seen = -1;
    const read = () => {
      // Nothing to show while the phone is asleep or another app is in front.
      if (AppState.currentState !== 'active') return;
      const v = LauncherKit!.getCallsVersion();
      if (v === seen) return;
      seen = v;
      setState({ calls: LauncherKit!.getCalls(), audio: LauncherKit!.getCallAudio() });
    };
    const first = setTimeout(read, 0);
    const id = setInterval(read, 400);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && read());
    return () => {
      clearTimeout(first);
      clearInterval(id);
      sub.remove();
    };
  }, []);
  return state;
}

/** A clock that ticks every second while a call is connected. */
export function useTicker(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function useRecents(refreshKey: number) {
  const [recents, setRecents] = useState<RecentCall[]>([]);
  useEffect(() => {
    let alive = true;
    LauncherKit?.getRecentCallsAsync(150)
      .then((r) => alive && setRecents(r))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [refreshKey]);
  return recents;
}

export function useContacts(refreshKey: number) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  useEffect(() => {
    let alive = true;
    LauncherKit?.getContactsAsync()
      .then((c) => alive && setContacts(c))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [refreshKey]);
  return contacts;
}

/** Starts a call (digits, + * #); opens Android's dialer if calling isn't allowed yet. */
export function placeCall(number: string) {
  const clean = number.replace(/[^\d+*#]/g, '');
  if (clean) LauncherKit?.placeCall(clean);
}

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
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

/** A soft color per name, for the avatar circles. */
export function avatarColor(name: string) {
  const colors = ['#5E5CE6', '#0A84FF', '#30B0C7', '#34C759', '#FF9F0A', '#FF375F', '#BF5AF2', '#64D2FF'];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return colors[Math.abs(h) % colors.length];
}
