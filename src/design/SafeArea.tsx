import { useMemo, type ReactNode } from 'react';
import { useWindowDimensions, View, type ViewProps } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { useKept } from '../settings/kept';

/**
 * The free edges of a screen, for everything drawn inside it. Under the launcher's own status bar Android's is away and
 * no longer counts: with a camera hole up there its room stays free all the same, on a phone without one it is kept here.
 */
export function SafeArea({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider>
      <Room>{children}</Room>
    </SafeAreaProvider>
  );
}

function Room({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const upright = height > width;
  const bar = useMemo(() => (upright ? (LauncherKit?.statusBarHeight?.() ?? 0) : 0), [upright]);
  const value = useMemo(() => (bar > insets.top ? { ...insets, top: bar } : insets), [insets, bar]);
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>;
}

/** Whether the launcher draws the status bar itself: it is switched on, and the service that shows it is running. */
export function useOwnBar() {
  return useKept('statusBar') !== 'off' && !!LauncherKit?.statusBarHeight && !!LauncherKit.isLockServiceOn?.();
}

/** A view whose content keeps clear of these edges. */
export function Clear({ edges = ['top', 'bottom', 'left', 'right'], style, ...rest }: ViewProps & { edges?: ('top' | 'bottom' | 'left' | 'right')[] }) {
  const insets = useSafeAreaInsets();
  const room = {
    paddingTop: edges.includes('top') ? insets.top : 0,
    paddingBottom: edges.includes('bottom') ? insets.bottom : 0,
    paddingLeft: edges.includes('left') ? insets.left : 0,
    paddingRight: edges.includes('right') ? insets.right : 0,
  };
  return <View style={[style, room]} {...rest} />;
}
