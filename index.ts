import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';

import App from './App';
import { recordJsErrors } from './src/support/report';
import ControlCenterApp from './src/ControlCenterApp';
import DialerApp from './src/dialer/DialerApp';
import LockScreenApp from './src/LockScreenApp';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
// Keep recent JavaScript errors for the problem report (Settings > Send report to Claude).
recordJsErrors();

registerRootComponent(App);

// The control centre opened over other apps (native ControlCenterActivity).
AppRegistry.registerComponent('controlcenter', () => ControlCenterApp);

// The Phone app: keypad, recents, contacts and the call screen (native DialerActivity).
AppRegistry.registerComponent('dialer', () => DialerApp);

// The theme's lock screen, shown over Android's own when the phone is woken (native LockScreenActivity).
AppRegistry.registerComponent('lockscreen', () => LockScreenApp);
