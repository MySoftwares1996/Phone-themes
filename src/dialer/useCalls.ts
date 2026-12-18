import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit, type CallAudio, type CallInfo, type Contact, type RecentCall } from '../../modules/launcher-kit';
import { noted } from '../support/errorLog';

const NO_AUDIO: CallAudio = { muted: false, speaker: false, bluetooth: false };

/** The calls in progress and the audio state, kept live (polled, cheap: skipped while unchanged). */
/**
 * The calls this app handles. `idleMs`: how often to look while no call is going on (the Phone app keeps it quick
 * for an incoming call; the status row, which is on screen all the time, looks every 2 s instead of 2.5 times a
 * second, and quickly again once a call is on).
 */
export function useCalls(idleMs = 400) {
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
      const calls = LauncherKit!.getCalls();
      busy = calls.some((c) => c.state !== 'ended');
      setState({ calls, audio: LauncherKit!.getCallAudio() });
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    const loop = () => {
      read();
      timer = setTimeout(loop, busy ? 400 : idleMs);
    };
    const first = setTimeout(loop, 0);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && read());
    return () => {
      clearTimeout(first);
      clearTimeout(timer);
      sub.remove();
    };
  }, [idleMs]);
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
      .catch(noted('useCalls'));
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
      .catch(noted('useCalls'));
    return () => {
      alive = false;
    };
  }, [refreshKey]);
  return contacts;
}

/** Starts a call (digits, + * #), on SIM 1 or 2 when given; opens Android's dialer if calling isn't allowed yet. */
export function placeCall(number: string, sim?: number | null) {
  const clean = number.replace(/[^\d+*#]/g, '');
  if (!clean) return;
  if (sim && LauncherKit?.placeCallOnSim) LauncherKit.placeCallOnSim(clean, sim);
  else LauncherKit?.placeCall(clean);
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

/** A soft color per name, for the avatar circles. */
export function avatarColor(name: string) {
  return avatarColors(name)[1];
}
