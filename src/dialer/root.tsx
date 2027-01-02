import React, {useEffect} from 'react';
import {KeyboardAvoidingView, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {SafeArea} from '../design/SafeArea';
import App from './App';
import InCallRoot from './incall/InCall';
import {Sky, SKIES} from './incall/Sky';
import {ErrorBoundary} from './components/ErrorBoundary';
import {watchJsStalls} from './stallWatch';
import {useTheme} from './theme';

// Keeps the screen clear of the keyboard (Android draws apps edge to edge), and of the navigation bar: `whole`: its pages go
// down to the screen's edge and leave that room themselves.
function Frame({children, color, under, whole}: {children: React.ReactNode; color: string; /** What lies behind all of it, the navigation bar too. */ under?: React.ReactNode; whole?: boolean}) {
  const {bottom} = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={{flex: 1, backgroundColor: color}}>
      {under}
      <View style={{flex: 1, paddingBottom: whole ? 0 : bottom}}>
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
    <SafeArea>
      <Frame color={bg} whole>
        <ErrorBoundary>
          <App {...props} />
        </ErrorBoundary>
      </Frame>
    </SafeArea>
  );
}

/** InCallActivity's screen ("InCall"). */
export function CallRoot() {
  return (
    <SafeArea>
      <Frame color={SKIES[0].base} under={<Sky />}>
        <ErrorBoundary>
          <InCallRoot />
        </ErrorBoundary>
      </Frame>
    </SafeArea>
  );
}
