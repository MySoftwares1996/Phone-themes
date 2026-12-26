import React, {useEffect} from 'react';
import {KeyboardAvoidingView, View} from 'react-native';
import {SafeAreaProvider, useSafeAreaInsets} from 'react-native-safe-area-context';
import App from './App';
import InCallRoot from './incall/InCall';
import {ErrorBoundary} from './components/ErrorBoundary';
import {watchJsStalls} from './stallWatch';
import {useTheme} from './theme';

// Keeps the screen clear of the navigation bar and the keyboard (Android draws apps edge to edge).
function Frame({children, color}: {children: React.ReactNode; color: string}) {
  const {bottom} = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={{flex: 1, backgroundColor: color}}>
      <View style={{flex: 1, paddingBottom: bottom}}>
        <View style={{flex: 1}}>{children}</View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** DialerActivity's screen ("Dialer"). */
export function DialerRoot(props: {dial?: string; tab?: number}) {
  useEffect(() => watchJsStalls(), []);
  // The strip under the app, in its own colour.
  const {bg} = useTheme();
  return (
    <SafeAreaProvider>
      <Frame color={bg}>
        <ErrorBoundary>
          <App {...props} />
        </ErrorBoundary>
      </Frame>
    </SafeAreaProvider>
  );
}

/** InCallActivity's screen ("InCall"). */
export function CallRoot() {
  return (
    <SafeAreaProvider>
      <Frame color="#061A33">
        <ErrorBoundary>
          <InCallRoot />
        </ErrorBoundary>
      </Frame>
    </SafeAreaProvider>
  );
}
