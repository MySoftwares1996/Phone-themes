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
  /** The handles are on screen right now. */
  showing: boolean;
  /** Why they aren't, when known. */
  error: string | null;
  /** The swipe from the very top edge opens the centres (accessibility service running). */
  topEdge: boolean;
  /** That service is switched on in Android's accessibility settings. */
  topEdgeEnabled: boolean;
};

function read(): EdgeTriggerState {
  if (!LauncherKit)
    return {
      supported: false,
      enabled: false,
      permitted: false,
      showing: false,
      error: null,
      topEdge: false,
      topEdgeEnabled: false,
    };
  const status = LauncherKit.getEdgeTriggerStatus();
  return {
    supported: true,
    enabled: LauncherKit.isEdgeTriggerEnabled(),
    permitted: LauncherKit.canDrawOverlays(),
    showing: status.showing,
    error: status.error,
    topEdge: status.topEdge,
    topEdgeEnabled: status.topEdgeEnabled,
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
    // The service starts a moment after it is asked to, so read the status again after it.
    let later: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      LauncherKit?.syncEdgeTrigger();
      setState(read());
      clearTimeout(later);
      later = setTimeout(() => setState(read()), 1000);
    };
    const first = setTimeout(sync, 0);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && sync());
    return () => {
      clearTimeout(first);
      clearTimeout(later);
      sub.remove();
    };
  }, []);

  const setEnabled = useCallback((enabled: boolean) => {
    LauncherKit?.setEdgeTriggerEnabled(enabled);
    setState(read());
    setTimeout(() => setState(read()), 1000);
    if (enabled && !LauncherKit?.canDrawOverlays()) LauncherKit?.requestOverlayPermission();
  }, []);

  const requestPermission = useCallback(() => LauncherKit?.requestOverlayPermission(), []);
  const openAppSettings = useCallback(() => LauncherKit?.openAppSettings(), []);
  const openAccessibilitySettings = useCallback(() => LauncherKit?.openAccessibilitySettings(), []);

  return { ...state, setEnabled, requestPermission, openAppSettings, openAccessibilitySettings };
}

/** Whether the top edge is taken over, read each time a centre opens (it then needs a way to Android's panel). */
export function useTopEdge(open: boolean) {
  const [topEdge, setTopEdge] = useState(false);
  useEffect(() => {
    if (!open || !LauncherKit) return;
    const id = setTimeout(() => setTopEdge(LauncherKit?.getEdgeTriggerStatus().topEdge ?? false), 0);
    return () => clearTimeout(id);
  }, [open]);
  return topEdge;
}
