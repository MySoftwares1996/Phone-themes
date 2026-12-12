import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LauncherKit } from '../modules/launcher-kit';
import { ControlCenter } from './components/ControlCenter';
import { NotificationCenter } from './components/NotificationCenter';
import { SheetController } from './hooks/useHomeSheets';
import { ThemeProvider } from './theme/ThemeContext';
import { LauncherSettingsProvider, useLauncherSettings } from './settings/LauncherSettings';
import { getTheme } from './theme/themes';

/**
 * The control centre or notification centre on its own transparent screen,
 * opened over any app by the edge swipe zones (native ControlCenterActivity, component "controlcenter").
 * Android 12+ blurs the app behind the window; closing finishes the screen and
 * returns to that app.
 */
/** The chosen theme, so the panels over other apps match the home screen. */
function ThemedOverlay({ children }: { children: ReactNode }) {
  const { settings } = useLauncherSettings();
  return <ThemeProvider theme={getTheme(settings.themeId)}>{children}</ThemeProvider>;
}

export default function ControlCenterApp({ panel = 'controls' }: { panel?: 'controls' | 'notifications' }) {
  const { height } = useWindowDimensions();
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
    const opening = setTimeout(() => controller.settle(true), 0);
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      controller.settle(false);
      return true;
    });
    return () => {
      clearTimeout(opening);
      clearTimeout(finishTimer);
      back.remove();
    };
  }, [controller]);

  // Swipe sideways: the other panel settles in (the same screen, so no relaunch).
  const switchTo = (next: 'controls' | 'notifications') => {
    setShown(next);
    controller.translateY.setValue(-height);
    requestAnimationFrame(() => controller.settle(true));
  };

  return (
    <SafeAreaProvider>
      <LauncherSettingsProvider>
      <ThemedOverlay>
        <StatusBar style="light" />
        {shown === 'notifications' ? (
          <NotificationCenter
            controller={controller}
            open={open}
            onClose={() => controller.settle(false)}
            onSwitch={() => switchTo('controls')}
          />
        ) : (
          <ControlCenter
            controller={controller}
            open={open}
            onClose={() => controller.settle(false)}
            onSwitch={() => switchTo('notifications')}
          />
        )}
      </ThemedOverlay>
      </LauncherSettingsProvider>
    </SafeAreaProvider>
  );
}
