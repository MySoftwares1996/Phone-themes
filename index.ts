import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';

import { installSystemFont } from './src/design/systemFont';

import App from './App';
import { recordJsErrors } from './src/support/report';
import ControlCenterApp from './src/ControlCenterApp';
import { closeDialer, closePanel, guarded, handOverLock, homeFallback } from './src/support/ErrorBoundary';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
// Keep recent JavaScript errors for the problem report (Settings > Send report to Claude).
recordJsErrors();

// Every text names the system's sans family (some phones draw the unnamed default as a serif).
installSystemFont();

registerRootComponent(guarded(App, 'Home screen', homeFallback));

// The control centre opened over other apps (native ControlCenterActivity).
AppRegistry.registerComponent('controlcenter', () => guarded(ControlCenterApp, 'Panels', closePanel));

// The theme no longer has its own Phone app or lock screen. These two names stay registered only for the older
// native screens still inside an installed APK: each hands over at once, so nothing stays on screen.
AppRegistry.registerComponent('dialer', () => closeDialer);
AppRegistry.registerComponent('lockscreen', () => handOverLock);
