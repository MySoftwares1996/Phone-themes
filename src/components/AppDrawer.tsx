import { BlurView } from 'expo-blur';
import { useEffect, useMemo, useState, type ComponentRef, type RefObject } from 'react';
import { Animated, FlatList, PanResponder, StyleSheet, Text, View, type GestureResponderHandlers } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { InstalledApp } from '../../modules/launcher-kit';
import { appGrid, radius, space, type } from '../design/tokens';
import { usePowerSave } from '../hooks/powerSave';
import type { SheetController } from '../hooks/useHomeSheets';
import { md, ink } from '../pixel/md';
import { useLightScheme } from '../pixel/scheme';
import { ThemeProvider, useTheme } from '../theme/ThemeContext';
import { InstalledAppIcon } from './InstalledAppIcon';

type Props = {
  /** Whether the drawer is (or is settling) open. */
  open: boolean;
  /** Position and swipe gestures (see useHomeSheets). */
  controller: SheetController;
  /** The home screen view to blur behind the drawer (Android). */
  blurTarget: RefObject<ComponentRef<typeof View> | null>;
  apps: InstalledApp[];
  available: boolean;
  onClose: () => void;
};

/**
 * While the list is at the top, Android's native scroll view would grab a
 * downward drag (for its overscroll effect) before the drawer could see it.
 * So at the top, native scrolling is paused: a downward drag closes the drawer
 * (the drawer's own handlers) and an upward drag is handled here, scrolling the
 * list by hand. Once the list leaves the top, native scrolling takes over again.
 */
class TopOfListGesture {
  readonly handlers: GestureResponderHandlers;
  private atTop = true;
  private list: FlatList<InstalledApp> | null = null;
  private onLeftTop: () => void = () => {};

  constructor() {
    this.handlers = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        this.atTop && g.dy < -8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => this.list?.scrollToOffset({ offset: Math.max(0, -g.dy), animated: false }),
      onPanResponderRelease: (_, g) => {
        const offset = Math.max(0, -g.dy - g.vy * 350); // carry on a little, like a flick
        this.list?.scrollToOffset({ offset, animated: true });
        if (offset > 0) this.onLeftTop();
      },
    }).panHandlers;
  }

  setAtTop(atTop: boolean) {
    this.atTop = atTop;
  }

  setList(list: FlatList<InstalledApp> | null) {
    this.list = list;
  }

  setOnLeftTop(fn: () => void) {
    this.onLeftTop = fn;
  }
}

/** Every app on the phone, A to Z, in one plain grid: the only way to open an app that is not in the dock or a widget. */
export function AppDrawer({ open, controller, blurTarget, apps, available, onClose }: Props) {
  const baseTheme = useTheme();
  const light = useLightScheme();
  // In the light scheme: a light sheet, so app names are dark (the icons draw them in the theme's text colour).
  const theme = useMemo(
    () => (light ? { ...baseTheme, colors: { ...baseTheme.colors, text: ink.text, textMuted: ink.muted } } : baseTheme),
    [baseTheme, light],
  );
  const saving = usePowerSave();
  const glass = !!blurTarget && !saving;

  const [atTop, setAtTop] = useState(true);
  const [topGesture] = useState(() => new TopOfListGesture());
  useEffect(() => {
    topGesture.setAtTop(atTop);
    controller.setAtScrollStart(atTop);
  }, [atTop, topGesture, controller]);
  useEffect(() => topGesture.setOnLeftTop(() => setAtTop(false)), [topGesture]);
  const onScrollSettled = (y: number) => setAtTop(y <= 0);

  return (
    <ThemeProvider value={theme}>
      <Animated.View
        style={[StyleSheet.absoluteFill, { transform: [{ translateY: controller.translateY }] }]}
        pointerEvents={open ? 'auto' : 'none'}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        {...controller.sheetHandlers}
      >
        {/* The home screen, blurred, under a milky tint. Hot or on Battery saver: no live blur, a plain sheet instead,
            which is real work saved for the phone. */}
        <BlurView
          blurTarget={blurTarget}
          blurMethod={glass ? 'dimezisBlurViewSdk31Plus' : 'none'}
          intensity={80}
          tint={light ? 'light' : 'dark'}
          style={[styles.sheet, { backgroundColor: glass ? (light ? 'rgba(255,255,255,0.4)' : 'rgba(18,18,26,0.55)') : md.surface }]}
        >
          <SafeAreaView style={styles.fill}>
            <View style={styles.handleArea}>
              <View style={[styles.handle, { backgroundColor: theme.colors.textMuted }]} />
            </View>
            {available ? (
              <View style={styles.fill} {...topGesture.handlers}>
                <FlatList
                  ref={(list) => topGesture.setList(list as FlatList<InstalledApp> | null)}
                  scrollEnabled={!atTop}
                  data={apps}
                  numColumns={appGrid.columns}
                  keyExtractor={(a) => a.packageName}
                  onScrollEndDrag={(e) => onScrollSettled(e.nativeEvent.contentOffset.y)}
                  onMomentumScrollEnd={(e) => onScrollSettled(e.nativeEvent.contentOffset.y)}
                  renderItem={({ item }) => (
                    <View style={styles.cell}>
                      {/* Opening an app hides the drawer, so Home returns to the home screen. */}
                      <InstalledAppIcon app={item} width="100%" onOpened={onClose} />
                    </View>
                  )}
                  contentContainerStyle={styles.list}
                />
              </View>
            ) : (
              <Text style={[styles.empty, { color: theme.colors.textMuted }]}>
                The app list is available in the Android build of the launcher.
              </Text>
            )}
          </SafeAreaView>
        </BlurView>
      </Animated.View>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { flex: 1, borderTopLeftRadius: radius.large, borderTopRightRadius: radius.large, overflow: 'hidden' },
  handleArea: { alignItems: 'center', paddingTop: space.sm },
  handle: { width: 40, height: 4, borderRadius: 2, opacity: 0.6 },
  list: { flexGrow: 1, paddingHorizontal: appGrid.pad, paddingTop: space.lg, paddingBottom: space.xxl },
  cell: { width: `${100 / appGrid.columns}%`, marginBottom: appGrid.gap },
  empty: { textAlign: 'center', marginTop: space.huge, paddingHorizontal: space.huge, ...type.body },
});
