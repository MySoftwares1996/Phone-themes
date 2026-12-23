import { LauncherKit } from '../modules/launcher-kit';
import { noted } from './support/errorLog';

/** Pulls down Android's own panel: its notifications, or its quick settings. */
export function openAndroidPanel(quickSettings: boolean) {
  try {
    LauncherKit?.expandSystemShade(quickSettings);
  } catch (e) {
    noted('openAndroidPanel')(e);
  }
}

/**
 * The theme no longer has its own notification centre, control centre, status row, Live Alerts or charging animation. The native side of an
 * installed app build still does, and each part reads its own switch: all of them are switched off at every start, so
 * nothing of it can cover Android's own bar and panels.
 */
export function retireNativePanels() {
  const off: [string, () => void][] = [
    ['strip', () => LauncherKit?.setStatusStrip?.(false)],
    ['statusTap', () => LauncherKit?.setDoubleTapStatus?.(false)],
    ['charging', () => LauncherKit?.setSetting('chargeAnimation', 'off')],
    ['handles', () => LauncherKit?.setSetting('edgeHandlesVisible', '0')],
    ['edge', () => { if (LauncherKit?.isEdgeTriggerEnabled()) LauncherKit.setEdgeTriggerEnabled(false); }],
    // Device owner only: Android's own bar may have been switched off. Without ours, it must come back.
    ['phoneBar', () => { if (LauncherKit?.isPhoneBarOff?.()) LauncherKit.setPhoneBarOff?.(false); }],
  ];
  for (const [name, run] of off) {
    try {
      run();
    } catch (e) {
      noted(`retireNativePanels:${name}`)(e);
    }
  }
}
