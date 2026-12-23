import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';

import { installSystemFont } from './src/design/systemFont';

import App from './App';
import { recordJsErrors } from './src/support/report';
import ControlCenterApp from './src/ControlCenterApp';
import DialerApp from './src/dialer/DialerApp';
import LockScreenApp from './src/LockScreenApp';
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

// The Phone app: keypad, recents, contacts and the call screen (native DialerActivity).
AppRegistry.registerComponent('dialer', () => guarded(DialerApp, 'Phone app', closeDialer));

// The theme's lock screen, shown over Android's own when the phone is woken (native LockScreenActivity).
AppRegistry.registerComponent('lockscreen', () => guarded(LockScreenApp, 'Lock screen', handOverLock));
