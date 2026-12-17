import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LockScreen } from './lockscreen/LockScreen';
import { LauncherSettingsProvider, useLauncherSettings } from './settings/LauncherSettings';

/**
 * The theme's lock screen (native LockScreenActivity, component "lockscreen"), shown over Android's own lock when the
 * phone is woken. What it shows is set in Settings › Lock screen › Customize (or by touching and holding it).
 */
function Configured() {
  const { settings } = useLauncherSettings();
  return <LockScreen config={settings.lock} />;
}

export default function LockScreenApp() {
  return (
    <SafeAreaProvider>
      <LauncherSettingsProvider>
        <StatusBar style="light" />
        <Configured />
      </LauncherSettingsProvider>
    </SafeAreaProvider>
  );
}
