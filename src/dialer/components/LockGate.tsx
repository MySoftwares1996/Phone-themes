import React, {useCallback, useEffect, useRef, useState} from 'react';
import {View} from 'react-native';
import {Text} from '../../design/systemFont';
import {Button} from './ui';
import {Icon} from './Icon';
import {lockWatch} from '../logic/lock';
import {Native, onFront, quiet} from '../native';
import {loadPrefs, usePrefs} from '../prefs';
import {useTheme} from '../theme';
import {toast} from '../toast';

/**
 * "Lock Dialer": while it is on, opening the app asks for the phone's fingerprint, face or screen lock, and asks
 * again after the app has been away for half a minute. Incoming calls and call notifications are never held back.
 */
export function LockGate({children}: {children: React.ReactNode}) {
  const t = useTheme();
  const {get, loaded} = usePrefs();
  const enabled = loaded && get('app_lock');
  const [open, setOpen] = useState(false);
  const asking = useRef(false);

  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      const r = await Native.authenticate('Unlock Dialer');
      // With no screen lock set up on the phone there is nothing to ask, so never lock the owner out.
      if (r === 'ok' || r === 'unavailable') setOpen(true);
    } catch (e) {
      quiet(e);
      toast("Couldn't ask for unlock. Try again.");
    } finally {
      asking.current = false;
    }
  }, []);

  // The gate sits above everything else, so it has to load the settings itself.
  useEffect(() => {
    loadPrefs();
  }, []);

  useEffect(() => {
    if (loaded && !enabled) setOpen(true);
    if (loaded && enabled && !open) unlock();
  }, [loaded, enabled, open, unlock]);

  // The home screen shares this app's process, so "gone to the background" says nothing: follow the phone app's screens.
  useEffect(() => {
    const seen = lockWatch();
    return onFront(screen => {
      if (seen(screen, enabled, Date.now()) && !asking.current) setOpen(false);
    });
  }, [enabled]);

  if (open) return <>{children}</>;
  return (
    <View style={{flex: 1, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', padding: 32}}>
      {loaded ? (
        <>
          <View style={{width: 84, height: 84, borderRadius: 42, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center'}}>
            <Icon name="shield" size={38} color={t.primary} />
          </View>
          <Text style={{color: t.text, fontSize: 22, fontWeight: '800', marginTop: 18}}>Dialer is locked</Text>
          <Text style={{color: t.sub, fontSize: 15, marginTop: 6, textAlign: 'center'}}>Use your fingerprint, face or screen lock to open it.</Text>
          <Button label="Unlock" onPress={unlock} style={{marginTop: 22}} />
        </>
      ) : null}
    </View>
  );
}
