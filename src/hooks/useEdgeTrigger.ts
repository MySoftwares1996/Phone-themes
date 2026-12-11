import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';

export type EdgeTriggerState = {
  /** The device can show the control centre over other apps (Android with the native module). */
  supported: boolean;
  /** The user wants the top-right swipe zone. */
  enabled: boolean;
  /** "Display over other apps" is allowed. */
  permitted: boolean;
};

function read(): EdgeTriggerState {
  if (!LauncherKit) return { supported: false, enabled: false, permitted: false };
  return {
    supported: true,
    enabled: LauncherKit.isEdgeTriggerEnabled(),
    permitted: LauncherKit.canDrawOverlays(),
  };
}

/**
 * The control centre in every app: a thin zone at the top-right edge of the
 * screen that opens the glass control centre on a swipe down, over any app.
 * Starts the zone whenever the launcher comes to the front (e.g. after the user
 * granted the permission).
 */
export function useEdgeTrigger() {
  const [state, setState] = useState(read);

  useEffect(() => {
    const sync = () => {
      LauncherKit?.syncEdgeTrigger();
      setState(read());
    };
    const first = setTimeout(sync, 0);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && sync());
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, []);

  const setEnabled = useCallback((enabled: boolean) => {
    LauncherKit?.setEdgeTriggerEnabled(enabled);
    setState(read());
    if (enabled && !LauncherKit?.canDrawOverlays()) LauncherKit?.requestOverlayPermission();
  }, []);

  const requestPermission = useCallback(() => LauncherKit?.requestOverlayPermission(), []);

  return { ...state, setEnabled, requestPermission };
}
