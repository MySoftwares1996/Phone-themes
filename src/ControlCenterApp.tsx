import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState, BackHandler, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LauncherKit } from '../modules/launcher-kit';
import { PixelQuickSettings } from './pixel/PixelQuickSettings';
import { NotificationCenter } from './components/NotificationCenter';
import { SheetController } from './hooks/useHomeSheets';
import { ThemeProvider } from './theme/ThemeContext';
import { LauncherSettingsProvider, useLauncherSettings } from './settings/LauncherSettings';
import { themeFor } from './theme/themes';
import { PanelStatusBar } from './components/PanelStatusBar';
import { useLightScheme } from './pixel/scheme';

/**
 * The control centre or notification centre on its own transparent screen,
 * opened over any app by the edge swipe zones (native ControlCenterActivity, component "controlcenter").
 * Android 12+ blurs the app behind the window; closing finishes the screen and
 * returns to that app.
 */
/**
 * The launcher's status row over the panels, from the moment this screen opens until it is gone, so Android's own
 * bar never shows through while a panel slides in or out.
 */
function OverlayStatusRow() {
  const { settings } = useLauncherSettings();
  return <PanelStatusBar show={settings.panelStatusBar} surface />;
}

/** Android's own status icons (when the theme's row is off): dark on Pixel's light panels, light otherwise. */
function PanelStatusIcons() {
  return <StatusBar style={useLightScheme() ? 'dark' : 'light'} />;
}

/** The chosen theme, so the panels over other apps match the home screen. */
function ThemedOverlay({ children }: { children: ReactNode }) {
  const { settings } = useLauncherSettings();
  return <ThemeProvider theme={themeFor(settings.themeId)}>{children}</ThemeProvider>;
}

/** A panel screen that only becomes visible this long after it was opened was opened behind the lock. */
const STALE_MS = 1500;

/**
 * Waits for the screen's size before anything is built. A panel made while the size is still 0 starts "open" (its
 * closed position is the size), so it would paint a blank, solid sheet for a moment before it shut and slid in.
 */
export default function ControlCenterApp({ panel = 'controls' }: { panel?: 'controls' | 'notifications' }) {
  const { height } = useWindowDimensions();
  if (!(height > 0)) return null;
  return <Panels panel={panel} height={height} />;
}

/** Long enough for the panel's first frame to be drawn before it slides in (about two frames). */
const FIRST_FRAME_MS = 34;

function Panels({ panel, height }: { panel: 'controls' | 'notifications'; height: number }) {
  const [shown, setShown] = useState(panel);
  const [controller] = useState(() => new SheetController(height, 'top'));
  const [open, setOpen] = useState(false);

  useEffect(() => controller.setHeight(height), [controller, height]);

  useEffect(() => {
    let finishTimer: ReturnType<typeof setTimeout> | undefined;
    controller.setOnChange((isOpen) => {
      setOpen(isOpen);
      // Opened again (a swipe that came back, or a switch): don't leave after all.
      clearTimeout(finishTimer);
      // Let the closing animation play, then leave.
      if (!isOpen) finishTimer = setTimeout(() => LauncherKit?.finishControlCenter(), 240);
    });
    // Opened behind the lock (a pull-down on Android's lock screen also crossed the theme's top edge): Android
    // keeps the screen waiting and shows it on unlock, long after the swipe. Such a stale opening closes unseen.
    const mountedAt = Date.now();
    let seen = AppState.currentState === 'active';
    let opening = seen ? setTimeout(() => controller.settle(true), FIRST_FRAME_MS) : undefined;
    // In case the change to "active" came before the listener below was added.
    const recheck = setTimeout(() => {
      if (!seen && AppState.currentState === 'active') {
        seen = true;
        controller.settle(true);
      }
    }, 400);
    // Every screen of the app shares one JavaScript runtime, and Back goes to the handler added last. So this
    // handler is added again each time this screen is shown or gains focus, and always ends up on top.
    let back: { remove: () => void } | undefined;
    let hardFinish: ReturnType<typeof setTimeout> | undefined;
    const listen = () => {
      back?.remove();
      back = BackHandler.addEventListener('hardwareBackPress', () => {
        controller.settle(false);
        // The slide-away normally ends the screen; if that ever fails, leave anyway.
        clearTimeout(hardFinish);
        hardFinish = setTimeout(() => LauncherKit?.finishControlCenter(), 700);
        return true;
      });
    };
    listen();
    // Left for another app (a tile's settings page, a notification opened, the app switcher): close, as Android's
    // shade does. Otherwise the screen stayed behind, still open, and the next pull showed it as it was left (the
    // wrong panel, old state). A pause that ends at once (the theme changing colours) keeps it.
    let away: ReturnType<typeof setTimeout> | undefined;
    const states = [
      AppState.addEventListener('change', (s) => {
        clearTimeout(away);
        if (s === 'background' && seen) {
          away = setTimeout(() => {
            if (AppState.currentState === 'background') {
              controller.settle(false);
              LauncherKit?.finishControlCenter();
            }
          }, 600);
          return;
        }
        if (s !== 'active') return;
        if (!seen) {
          seen = true;
          if (Date.now() - mountedAt > STALE_MS) {
            LauncherKit?.finishControlCenter();
            return;
          }
          opening = setTimeout(() => controller.settle(true), FIRST_FRAME_MS);
        }
        listen();
      }),
    ];
    const focus = AppState.addEventListener('focus', listen);
    return () => {
      clearTimeout(opening);
      clearTimeout(away);
      clearTimeout(recheck);
      clearTimeout(finishTimer);
      clearTimeout(hardFinish);
      back?.remove();
      states.forEach((s) => s.remove());
      focus.remove();
    };
  }, [controller]);

  // Swipe sideways: the other panel settles in (the same screen, so no relaunch).
  // The backdrop stays fully in throughout, so the app behind never flashes between the two panels.
  const switchTo = (next: 'controls' | 'notifications') => {
    controller.holdBackdrop();
    setShown(next);
    requestAnimationFrame(() => controller.settle(true));
  };

  return (
    <SafeAreaProvider>
      <LauncherSettingsProvider>
      <ThemedOverlay>
        <PanelStatusIcons />
        {shown === 'notifications' ? (
          <NotificationCenter
            controller={controller}
            open={open}
            onClose={() => controller.settle(false)}
            onSwitch={() => switchTo('controls')}
          />
        ) : (
          <PixelQuickSettings
            controller={controller}
            open={open}
            onClose={() => controller.settle(false)}
            onSwitch={() => switchTo('notifications')}
          />
        )}
        <OverlayStatusRow />
      </ThemedOverlay>
      </LauncherSettingsProvider>
    </SafeAreaProvider>
  );
}
