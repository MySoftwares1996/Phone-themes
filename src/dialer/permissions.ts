import {useCallback, useEffect, useState} from 'react';
import {AppState, PermissionsAndroid, Platform} from 'react-native';
import type {Permission} from 'react-native';
import {Native} from './native';

export const P = PermissionsAndroid.PERMISSIONS;
export const STARTUP: Permission[] = [
  P.CALL_PHONE, P.READ_CONTACTS, P.READ_CALL_LOG, P.WRITE_CALL_LOG, P.READ_PHONE_STATE,
  ...(Number(Platform.Version) >= 33 ? [P.POST_NOTIFICATIONS] : []),
];

type Result = 'granted' | 'denied' | 'never_ask_again';
const blocked = new Set<string>();

export async function ask(perm: Permission): Promise<boolean> {
  const r = (await PermissionsAndroid.request(perm)) as Result;
  if (r === 'never_ask_again') blocked.add(perm);
  else blocked.delete(perm);
  return r === 'granted';
}

export async function askAll(perms: Permission[]): Promise<void> {
  const res = await PermissionsAndroid.requestMultiple(perms);
  for (const p of perms) {
    if (res[p] === 'never_ask_again') blocked.add(p);
  }
}

/** Tracks whether one permission is granted; `request()` asks, or opens app settings if it was permanently denied. */
export function usePermission(perm: Permission) {
  const [granted, setGranted] = useState(true); // optimistic: avoids a flash of the permission card
  const [isBlocked, setBlocked] = useState(false);
  const refresh = useCallback(async () => {
    setGranted(await PermissionsAndroid.check(perm));
    setBlocked(blocked.has(perm));
  }, [perm]);
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', s => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);
  const request = useCallback(async () => {
    if (blocked.has(perm)) {
      await Native.openAppSettings();
      return;
    }
    await ask(perm);
    await refresh();
  }, [perm, refresh]);
  return {granted, blocked: isBlocked, request, refresh};
}
