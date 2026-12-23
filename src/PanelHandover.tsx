import { useEffect } from 'react';
import { AppState } from 'react-native';

import { LauncherKit } from '../modules/launcher-kit';
import { openAndroidPanel } from './systemPanels';

/**
 * What the native "controlcenter" screen shows now: nothing. While Android's accessibility service "Phone Themes top
 * swipe" is still switched on, the installed app catches a swipe from the top and opens this screen. It passes the
 * swipe on to Android's own panel at once and leaves, so the phone always has its notifications and quick settings.
 */
export function PanelHandover({ panel = 'notifications' }: { panel?: 'controls' | 'notifications' }) {
  useEffect(() => {
    openAndroidPanel(panel === 'controls');
    // Leaving works only once Android counts this screen as the one in front, which can be a moment after it is drawn.
    // Asked again until then (it does nothing for any other screen), so an empty screen never stays over an app.
    const leave = () => LauncherKit?.finishControlCenter();
    leave();
    const again = [80, 250, 600, 1200, 2500].map((ms) => setTimeout(leave, ms));
    const sub = AppState.addEventListener('change', (s) => s === 'active' && leave());
    return () => {
      again.forEach(clearTimeout);
      sub.remove();
    };
  }, [panel]);
  return null;
}
