import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { openHomeMenu } from './HomeMenu';
import { useBackLayer } from '../backStack';
import { useDoubleTapLock } from '../doubleTapLock';

import type { InstalledApp } from '../../modules/launcher-kit';
import { ICON_SIZES, ICON_SPACING, useLauncherSettings } from '../settings/LauncherSettings';
import { useMotion } from '../hooks/useMotion';
import { useTheme } from '../theme/ThemeContext';
import { useWidgetEditing } from '../widgets/editState';
import { WidgetsPage } from '../widgets/WidgetsPage';
import { InstalledAppIcon } from './InstalledAppIcon';
import { homeScroll } from './LiveWallpaper';
import { Glass } from './Glass';

/**
 * 1 while the home pages are being swiped, 0 at rest. Like the iPhone, the page dots show only then, in the
 * place of the Search pill, which fades out meanwhile (App passes this to it).
 */
export const pageSwipe = new Animated.Value(0);
const showDots = () => Animated.timing(pageSwipe, { toValue: 1, duration: 120, useNativeDriver: true }).start();

function chunk<T>(items: T[], size: number): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size));
  return pages.length ? pages : [[]];
}

type Page = { kind: 'widgets' } | { kind: 'apps'; apps: InstalledApp[] } | { kind: 'drawer' };

/**
 * Standard layout: every app laid out on swipeable home pages, columns × rows
 * per page, with the widgets page to the left of the first one and, like the
 * iPhone, the app list past the last one.
 */
export function HomePages({
  apps,
  allApps,
  homeSignal = 0,
  onOpenDrawer,
}: {
  apps: InstalledApp[];
  allApps: InstalledApp[];
  /** Swiped past the last page: open the app drawer. */
  onOpenDrawer?: () => void;
  /** Changes each time Home is pressed: go back to the first home page. */
  homeSignal?: number;
}) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const lockTap = useDoubleTapLock();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const editingWidgets = useWidgetEditing();
  // Page 0 is the widgets page. The home screen opens on the page the user chose as the main one.
  const [page, setPage] = useState(settings.mainPage);
  const listRef = useRef<FlatList<Page>>(null);
  const pages = useMemo<Page[]>(
    () => [
      { kind: 'widgets' },
      ...chunk(apps, settings.columns * settings.rows).map((p) => ({
        kind: 'apps' as const,
        apps: p,
      })),
      ...(onOpenDrawer ? [{ kind: 'drawer' as const }] : []),
    ],
    [apps, settings.columns, settings.rows, onOpenDrawer],
  );
  /** The last real home page (the page after it only opens the app list). */
  const lastPage = onOpenDrawer ? pages.length - 2 : pages.length - 1;

  // The chosen main page, kept inside the pages that exist (few apps means few pages).
  const mainPage = Math.min(settings.mainPage, lastPage);
  const lastSignal = useRef(homeSignal);
  useEffect(() => {
    if (lastSignal.current === homeSignal) return;
    lastSignal.current = homeSignal;
    listRef.current?.scrollToIndex({ index: mainPage, animated: true });
    setPage(mainPage);
  }, [homeSignal, mainPage]);

  // Back from another home page goes to the main one, like the Home button does.
  useBackLayer(page !== mainPage, () => {
    listRef.current?.scrollToIndex({ index: mainPage, animated: true });
    setPage(mainPage);
  });

  // The list restarts on the first home page when its grid changes, and when
  // leaving: keep the wallpaper's parallax in step with it.
  const gridKey = `${settings.columns}x${settings.rows}`;
  const [syncedKey, setSyncedKey] = useState(gridKey);
  if (syncedKey !== gridKey) {
    setSyncedKey(gridKey);
    setPage(mainPage);
    homeScroll.setValue(size.width * mainPage);
  }
  useEffect(() => () => homeScroll.setValue(0), []);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ width, height });
    homeScroll.setValue(width * Math.min(page, lastPage));
  };

  // The dots fade back into the Search pill a moment after the pages come to rest.
  const hideDots = useRef<ReturnType<typeof setTimeout>>(undefined);
  const back = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(hideDots.current);
      clearTimeout(back.current);
      pageSwipe.setValue(0);
    },
    [],
  );
  const settled = (index: number) => {
    setPage(index);
    clearTimeout(hideDots.current);
    hideDots.current = setTimeout(
      () => Animated.timing(pageSwipe, { toValue: 0, duration: 260, useNativeDriver: true }).start(),
      700,
    );
    if (index > lastPage && onOpenDrawer) {
      // Past the last page: the app drawer slides up, and the home screen waits on its last page behind it.
      onOpenDrawer();
      clearTimeout(back.current);
      back.current = setTimeout(() => {
        listRef.current?.scrollToIndex({ index: lastPage, animated: false });
        setPage(lastPage);
      }, 450);
    }
  };

  const { animations } = useMotion();
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: homeScroll } } }], {
        useNativeDriver: true,
      }),
    [],
  );

  const { pad } = ICON_SPACING[settings.iconSpacing];
  const tile = ICON_SIZES[settings.iconSize];
  const rowHeight = (size.height - pad * 2) / settings.rows;
  const cellWidth = (size.width - pad * 2) / settings.columns;
  // App names always show: when the rows are short, the icons shrink a little to make room for them.
  const fitTile = Math.max(40, Math.min(tile, rowHeight - 30));

  return (
    <View style={styles.fill}>
      <View style={styles.fill} onLayout={onLayout}>
        {size.width > 0 && (
          <Animated.FlatList
            ref={listRef as never}
            onScroll={onScroll}
            scrollEventThrottle={16}
            key={gridKey}
            data={pages}
            horizontal
            pagingEnabled
            scrollEnabled={!editingWidgets}
            initialScrollIndex={mainPage}
            getItemLayout={(_, index) => ({
              length: size.width,
              offset: size.width * index,
              index,
            })}
            showsHorizontalScrollIndicator={false}
            keyExtractor={(_, i) => String(i)}
            onScrollBeginDrag={() => {
              clearTimeout(hideDots.current);
              showDots();
            }}
            onMomentumScrollEnd={(e) => settled(Math.round(e.nativeEvent.contentOffset.x / size.width))}
            renderItem={({ item, index }) => {
              // Pages ease in and out as they slide: scale, fade and a small drift.
              const at = size.width * index;
              const range = [at - size.width, at, at + size.width];
              const effect = animations
                ? {
                    opacity: homeScroll.interpolate({
                      inputRange: range,
                      outputRange: [0.25, 1, 0.25],
                      extrapolate: 'clamp',
                    }),
                    transform: [
                      {
                        scale: homeScroll.interpolate({
                          inputRange: range,
                          outputRange: [0.86, 1, 0.86],
                          extrapolate: 'clamp',
                        }),
                      },
                      {
                        translateX: homeScroll.interpolate({
                          inputRange: range,
                          outputRange: [size.width * 0.12, 0, -size.width * 0.12],
                          extrapolate: 'clamp',
                        }),
                      },
                    ],
                  }
                : null;
              return (
                <Animated.View style={[{ width: size.width, height: size.height }, effect]}>
                  {item.kind === 'drawer' ? (
                    <View style={[styles.drawerPage, { width: size.width, height: size.height }]}>
                      <Glass radius={30} style={styles.drawerIcon}>
                        <Ionicons name="apps" size={28} color={theme.colors.text} />
                      </Glass>
                      <Text style={[styles.drawerLabel, { color: theme.colors.text }]}>
                        All apps
                      </Text>
                    </View>
                  ) : item.kind === 'widgets' ? (
                    <View style={{ width: size.width, height: size.height }}>
                      <WidgetsPage apps={allApps} active={page === 0} />
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.page,
                        {
                          width: size.width,
                          height: size.height,
                          padding: pad,
                        },
                      ]}
                    >
                      {/* Touch and hold empty space for the home screen menu. */}
                      <Pressable
                        style={StyleSheet.absoluteFill}
                        onPress={lockTap}
                        onLongPress={(e) => openHomeMenu(e)}
                        delayLongPress={450}
                        accessibilityLabel="Home screen. Touch and hold for the menu"
                      />
                      {item.apps.map((app) => (
                        <View
                          key={app.packageName}
                          style={{
                            width: cellWidth,
                            height: rowHeight,
                            justifyContent: 'center',
                          }}
                        >
                          <InstalledAppIcon app={app} width="100%" tileSize={fitTile} />
                        </View>
                      ))}
                    </View>
                  )}
                </Animated.View>
              );
            }}
          />
        )}
      </View>
      {lastPage > 0 && (
        // The page dots stay just above the dock.
        <Animated.View pointerEvents="none" style={[styles.dots, styles.dotsPixel]}>
          {pages.slice(0, lastPage + 1).map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                i === 0 && styles.widgetsDot,
                {
                  backgroundColor: i === page ? theme.colors.text : theme.colors.iconBackground,
                },
              ]}
            />
          ))}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start' },
  // Over the Search pill just below the pages (App draws it there), shown only while swiping.
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -27,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dotsPixel: { bottom: 2 },
  drawerPage: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  drawerIcon: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  drawerLabel: { fontSize: 15, fontWeight: '600' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  widgetsDot: { width: 5, height: 5, borderRadius: 3, marginTop: 1 },
});
