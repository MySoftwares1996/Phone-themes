import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { BackHandler, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LauncherKit } from '../modules/launcher-kit';
import { ControlCenter } from './components/ControlCenter';
import { NotificationCenter } from './components/NotificationCenter';
import { SheetController } from './hooks/useHomeSheets';
import { LauncherSettingsProvider } from './settings/LauncherSettings';
import { ThemeProvider, useTheme } from './theme/ThemeContext';

function ThemedStatusBar() {
  return <StatusBar style={useTheme().statusBar} />;
}

/**
 * The control centre or notification centre on its own transparent screen,
 * opened over any app by the edge swipe zones (native ControlCenterActivity, component "controlcenter").
 * Android 12+ blurs the app behind the window; closing finishes the screen and
 * returns to that app.
 */
export default function ControlCenterApp({ panel = 'controls' }: { panel?: 'controls' | 'notifications' }) {
  const { height } = useWindowDimensions();
  const [controller] = useState(() => new SheetController(height, 'top'));
  const [open, setOpen] = useState(false);

  useEffect(() => controller.setHeight(height), [controller, height]);

  useEffect(() => {
    let finishTimer: ReturnType<typeof setTimeout> | undefined;
    controller.setOnChange((isOpen) => {
      setOpen(isOpen);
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

  return (
    <SafeAreaProvider>
      <LauncherSettingsProvider>
      <ThemeProvider>
        <ThemedStatusBar />
        {panel === 'notifications' ? (
          <NotificationCenter controller={controller} open={open} onClose={() => controller.settle(false)} />
        ) : (
          <ControlCenter controller={controller} open={open} onClose={() => controller.settle(false)} />
        )}
      </ThemeProvider>
      </LauncherSettingsProvider>
    </SafeAreaProvider>
  );
}
