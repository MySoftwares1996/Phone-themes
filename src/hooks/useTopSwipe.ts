import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';

function read() {
  try {
    return !!LauncherKit?.getEdgeTriggerStatus().topEdgeEnabled;
  } catch {
    return false;
  }
}

/**
 * Whether Android's accessibility service "Phone Themes top swipe", from the time the theme had its own panels, is still
 * switched on. Only the charging animation over other apps uses it. Read again each time the launcher comes back.
 */
export function useTopSwipe() {
  const [on, setOn] = useState(read);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setOn(read()));
    return () => sub.remove();
  }, []);
  return on;
}
