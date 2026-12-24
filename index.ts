import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';

import App from './App';
import LockScreen, { lockFallback } from './src/lockscreen/LockScreen';
import { recordJsErrors } from './src/support/report';
import { guarded, homeFallback } from './src/support/ErrorBoundary';

// Keep recent JavaScript errors for the problem report (Updates & help > Send report to Claude).
recordJsErrors();

// The app is one screen: the home screen (registered as 'main').
registerRootComponent(guarded(App, 'Home screen', homeFallback));
// The lock screen is a second screen of Android's (LockScreenActivity), with its own root.
AppRegistry.registerComponent('lockscreen', () => guarded(LockScreen, 'Lock screen', lockFallback));
// The centres pulled down over another app (PanelActivity).
AppRegistry.registerComponent('panel', () => guarded(require('./src/controlcenter/PanelRoot').PanelRoot, 'Panel', lockFallback));
// The phone app has its own two screens (DialerActivity and InCallActivity), loaded only when one of them opens.
AppRegistry.registerComponent('Dialer', () => require('./src/dialer/root').DialerRoot);
AppRegistry.registerComponent('InCall', () => require('./src/dialer/root').CallRoot);
