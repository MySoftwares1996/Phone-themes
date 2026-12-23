import { Component, type ComponentType, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LauncherKit } from '../../modules/launcher-kit';
import { noted } from './errorLog';

type Props = {
  /** Where this guard sits, for the problem report ("Home", "Widget clock"...). */
  where: string;
  /** What to show instead when something below fails; `retry` tries the screen again. */
  fallback: (retry: () => void) => ReactNode;
  /** Try again by itself when this changes (a widget given other settings, say). */
  resetKey?: unknown;
  children?: ReactNode;
};

/**
 * Stops one failing screen or widget from blanking everything: React drops the whole tree when a draw throws, and
 * this app is the phone's home screen, lock screen and phone app. The failure goes to the problem report.
 */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    noted(this.props.where)(error);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  private retry = () => this.setState({ failed: false });

  render() {
    return this.state.failed ? this.props.fallback(this.retry) : this.props.children;
  }
}

/** Wraps a whole screen (a registered root component) in a guard. */
export function guarded<P extends object>(Screen: ComponentType<P>, where: string, fallback: (retry: () => void) => ReactNode) {
  function Guarded(props: P) {
    return (
      <ErrorBoundary where={where} fallback={fallback}>
        <Screen {...props} />
      </ErrorBoundary>
    );
  }
  Guarded.displayName = `Guarded(${where})`;
  return Guarded;
}

/** The home screen: a plain screen with a way back in, never a blank one. */
export const homeFallback = (retry: () => void) => (
  <View style={styles.full}>
    <Text style={styles.title}>Something went wrong</Text>
    <Text style={styles.sub}>Your apps and settings are safe.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Try again" onPress={retry} style={styles.button}>
      <Text style={styles.buttonText}>Try again</Text>
    </Pressable>
  </View>
);

/** A panel (or the old Phone app screen of an earlier install): close it and land back in the app underneath. */
class CloseNow extends Component<{ close: () => void }> {
  componentDidMount() {
    try {
      this.props.close();
    } catch {
      // nothing else to do: the screen stays empty rather than half drawn
    }
  }
  render() {
    return null;
  }
}

export const closePanel = () => <CloseNow close={() => LauncherKit?.finishControlCenter()} />;
export const closeDialer = () => <CloseNow close={() => LauncherKit?.finishDialer()} />;
/** The old theme lock screen of an earlier install: hand over to Android's own lock, which stays in charge of the PIN or fingerprint. */
export const handOverLock = () => <CloseNow close={() => LauncherKit?.unlockLockScreen?.()} />;

/** One widget that fails: a small card in its place, the rest of the home screen carries on. */
export const widgetFallback = () => (
  <View style={styles.widget}>
    <Text style={styles.widgetText}>Widget unavailable</Text>
  </View>
);

const styles = StyleSheet.create({
  full: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#101114', padding: 32 },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '600' },
  sub: { color: 'rgba(255,255,255,0.7)', fontSize: 14, lineHeight: 20, marginTop: 8 },
  button: { marginTop: 28, paddingHorizontal: 28, paddingVertical: 14, borderRadius: 24, backgroundColor: '#A8C8FF' },
  buttonText: { color: '#07305F', fontSize: 16, fontWeight: '600' },
  widget: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.12)', padding: 12 },
  widgetText: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
});
