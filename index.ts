import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';

import App from './App';
import { RetiredLockScreen, switchOffLockScreen } from './src/retiredLockScreen';
import { recordJsErrors } from './src/support/report';
import { guarded, homeFallback } from './src/support/ErrorBoundary';

// Keep recent JavaScript errors for the problem report (Updates & help > Send report to Claude).
recordJsErrors();

switchOffLockScreen();

// The app is one screen: the home screen (registered as 'main').
registerRootComponent(guarded(App, 'Home screen', homeFallback));
// Installed APKs still have Android's screen for the removed lock screen.
AppRegistry.registerComponent('lockscreen', () => RetiredLockScreen);
