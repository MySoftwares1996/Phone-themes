import Ionicons from '@expo/vector-icons/Ionicons';
import { registerRootComponent } from 'expo';
import { AppRegistry, StatusBar } from 'react-native';

import { later } from './src/design/later';
import { lockFallback } from './src/lockscreen/fallback';
import { leaveFinger } from './src/support/footFinger';
import { noSideBar } from './src/support/recorderWay';
import { recordJsErrors } from './src/support/report';
import { guarded, homeFallback } from './src/support/ErrorBoundary';

// Keep recent JavaScript errors for the problem report (Updates & help > Send report to Claude).
recordJsErrors();
noSideBar();
leaveFinger();

// The icons' font, before the first of them is drawn: each would be an empty place until it is there.
Ionicons.loadFont?.().catch(() => {});

// As it starts, React Native asks Android to show its status bar, which then lies under the launcher's own for a moment.
// It is told that this was done: Android shows its bar by itself where it is wanted.
(StatusBar as unknown as { _currentValues: unknown })._currentValues ??= { hidden: { value: false } };

// The app is one screen: the home screen (registered as 'main'). Its code is loaded as it is asked for, like that of the others:
// a call that wakes the app needs none of it.
registerRootComponent(guarded(later(() => require('./App').default), 'Home screen', homeFallback));
// The lock screen is a second screen of Android's (LockScreenActivity), with its own root.
AppRegistry.registerComponent('lockscreen', () => guarded(require('./src/lockscreen/LockScreen').default, 'Lock screen', lockFallback));
// The centres pulled down over another app (PanelActivity).
AppRegistry.registerComponent('panel', () => guarded(require('./src/controlcenter/PanelRoot').PanelRoot, 'Panel', lockFallback));
// The phone app has its own two screens (DialerActivity and InCallActivity), loaded only when one of them opens.
AppRegistry.registerComponent('Dialer', () => require('./src/dialer/root').DialerRoot);
// Messages (MessagesActivity), likewise.
AppRegistry.registerComponent('Messages', () => require('./src/messages/root').MessagesRoot);
AppRegistry.registerComponent('InCall', () => require('./src/dialer/root').CallRoot);
