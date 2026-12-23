import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';

function read() {
  try {
    const s = LauncherKit?.getEdgeTriggerStatus();
    return { running: !!s?.topEdge, enabled: !!s?.topEdgeEnabled };
  } catch {
    return { running: false, enabled: false };
  }
}

/**
 * Android's accessibility service "Phone Themes top swipe", from the time the theme had its own panels. Locking with a
 * double tap still needs it; nothing else does. Read again each time the launcher comes back to the front.
 */
export function useTopSwipe() {
  const [state, setState] = useState(read);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setState(read()));
    return () => sub.remove();
  }, []);
  return state;
}
