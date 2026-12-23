import { registerRootComponent } from 'expo';

import { installSystemFont } from './src/design/systemFont';

import App from './App';
import { recordJsErrors } from './src/support/report';
import { guarded, homeFallback } from './src/support/ErrorBoundary';

// Keep recent JavaScript errors for the problem report (Updates & help > Send report to Claude).
recordJsErrors();

// Every text names the system's sans family (some phones draw the unnamed default as a serif).
installSystemFont();

// The app is one screen: the home screen (registered as 'main').
registerRootComponent(guarded(App, 'Home screen', homeFallback));
