import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';

import { installSystemFont } from './src/design/systemFont';

import App from './App';
import { FallbackCallScreen } from './src/calls/FallbackCallScreen';
import { recordJsErrors } from './src/support/report';
import { PanelHandover } from './src/PanelHandover';
import { closeDialer, closePanel, guarded, handOverLock, homeFallback } from './src/support/ErrorBoundary';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
// Keep recent JavaScript errors for the problem report (Settings > Send report to Claude).
recordJsErrors();

// Every text names the system's sans family (some phones draw the unnamed default as a serif).
installSystemFont();

registerRootComponent(guarded(App, 'Home screen', homeFallback));

// The theme no longer has its own panels. The native screen of an installed app build passes the swipe on to Android's.
AppRegistry.registerComponent('controlcenter', () => guarded(PanelHandover, 'Panels', closePanel));

// The theme no longer has its own Phone app or lock screen. These two names stay registered only for the older
// native screens still inside an installed APK. The lock screen hands over at once; the dialer closes at once unless
// Android still gives this app its calls (it was made the default phone app): then a bare screen answers and ends them.
AppRegistry.registerComponent('dialer', () => guarded(FallbackCallScreen, 'Calls', closeDialer));
AppRegistry.registerComponent('lockscreen', () => handOverLock);
