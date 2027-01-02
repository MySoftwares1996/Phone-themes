import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, startTransition, useCallback, useEffect, useMemo, useState, type ComponentRef, type RefObject } from 'react';
import {
  Animated,
  AppState,
  FlatList,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderHandlers,
} from 'react-native';
import { dragging } from '../design/dragging';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Clear } from '../design/SafeArea';

import type { InstalledApp } from '../../modules/launcher-kit';
import { groupApps, type AppGroup } from '../appGroups';
import { groupTitle, useGroupConfig, useGroupMoves } from '../appMenu';
import { HIDDEN, hiddenGroup, mayOpenHidden } from '../hiddenApps';
import { useBackLayer } from '../backStack';
import { over } from '../design/blend';
import { Frost } from '../design/Frost';
import { SOFT_SCROLL } from '../design/softScroll';
import { appGrid, radius, space, type } from '../design/tokens';
import { usePowerSave } from '../hooks/powerSave';
import { byUse, suggestedNow } from '../openedApps';
import { recentlyAdded } from '../recentlyAdded';
import type { SheetController } from '../hooks/useHomeSheets';
import { whenLeft } from '../whenLeft';
import { LIP, useUnfold } from '../hooks/useUnfold';
import { md, ink } from '../pixel/md';
import { useLightScheme } from '../pixel/scheme';
import { ICON_DP } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { ThemeProvider, useTheme } from '../theme/ThemeContext';
import type { Glow } from '../wallpaper/wallpapers';
import { GroupCard, groupCell } from './GroupCard';
import { Comes, useComing } from '../design/Comes';
import { GroupPopup } from './GroupPopup';
import { InstalledAppIcon } from './InstalledAppIcon';
import { SearchBar } from './SearchBar';
import { StatusBarBand } from './StatusBarBand';
import { useWallpaperBehind, WallpaperStrip } from './WallpaperStrip';

type Props = {
  /** Whether the drawer is (or is settling) open. */
  open: boolean;
  /** Position and swipe gestures (see useHomeSheets). */
  controller: SheetController;
  /** The home screen view to blur behind the drawer (Android). */
  blurTarget: RefObject<ComponentRef<typeof View> | null>;
  /** The App Library's colours over that, from the top down. */
  glow: Glow;
  apps: InstalledApp[];
  /** Those kept out of it, for the locked folder at its end; none where there is to be no such folder. */
  hidden: InstalledApp[];
  available: boolean;
  onClose: () => void;
  /** Opens the search screen. */
  onSearch: () => void;
  /** The search screen lies over the drawer. */
  covered: boolean;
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
  private list: FlatList<unknown> | null = null;
  private onLeftTop: () => void = () => {};
  /** Whether the list itself (not an open group's box) rests at its top. */
  private rests = true;

  constructor() {
    this.handlers = dragging({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        this.atTop && g.dy < -8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => this.list?.scrollToOffset({ offset: Math.max(0, -g.dy), animated: false }),
      onPanResponderRelease: (_, g) => {
        const offset = Math.max(0, -g.dy - g.vy * 350); // carry on a little, like a flick
        this.list?.scrollToOffset({ offset, animated: true });
        if (offset > 0) {
          this.rests = false;
          this.onLeftTop();
        }
      },
    }).panHandlers;
  }

  setAtTop(atTop: boolean) {
    this.atTop = atTop;
  }

  setList(list: FlatList<unknown> | null) {
    this.list = list;
  }

  get restsAtTop() {
    return this.rests;
  }

  setRestsAtTop(rests: boolean) {
    this.rests = rests;
  }

  toTop() {
    this.rests = true;
    this.list?.scrollToOffset({ offset: 0, animated: false });
  }

  setOnLeftTop(fn: () => void) {
    this.onLeftTop = fn;
  }
}

/** The dark sheet's tint, and the solid colour it sits on. */
const SHEET_RGBA = 'rgba(18,18,26,0.55)';
const SHEET_BASE = [18, 18, 26] as const;
/** What lies under the App Library's own colours: the dark home screen there, as it looked blurred. */
const LIBRARY_BASE = '#17151F';
/** The room the floating Search button takes at the foot of the list. */
const SEARCH_ROOM = 64;

/** Packages as the installed apps they are, in the same order; those gone meanwhile are left out. */
const appsOf = (packages: string[], apps: InstalledApp[]) => {
  if (packages.length === 0) return [];
  const byPackage = new Map(apps.map((a) => [a.packageName, a]));
  return packages.flatMap((p) => byPackage.get(p) ?? []);
};
/** How long after it is let go the sheet has slid away. */
const GONE_MS = 900;

/** A row of the list: one app, or one App Library group. */
type Entry = InstalledApp | AppGroup;

/** Every app on the phone, as one A to Z grid or in App Library groups, with a way to search when that is on. */
export const AppDrawer = memo(function AppDrawer({ open, controller, blurTarget, glow, apps, hidden, available, onClose, onSearch, covered }: Props) {
  const { settings } = useLauncherSettings();
  const [groupName, setGroupName] = useState<string | null>(null);
  const [listHeight, setListHeight] = useState(0);
  const baseTheme = useTheme();
  // The App Library is dark glass whatever the phone's theme.
  const library = settings.drawerView === 'library';
  const light = useLightScheme() && !library;
  // In the light scheme: a light sheet, so app names are dark (the icons draw them in the theme's text colour).
  const theme = useMemo(
    () => (light ? { ...baseTheme, colors: { ...baseTheme.colors, text: ink.text, textMuted: ink.muted } } : baseTheme),
    [baseTheme, light],
  );
  const saving = usePowerSave();
  // Not in the App Library: under a twentieth of the home screen is to be seen through its colours, and for that all of it
  // was drawn a second time and blurred for every picture of the sheet on its way.
  const glass = !!blurTarget && !saving && !library;
  // The dark drawer fills the whole screen: the boxes pass under the clock and the Search button, fading out.
  // The light one keeps its strip behind the clock, whose figures are always white.
  const seamless = !light;
  const wallpaperBehind = useWallpaperBehind();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const hasSearch = available && settings.searchBar;
  // The App Library's search sits at its top, as on an iPhone; the plain grid keeps the small button at the foot.
  const searchOnTop = library && hasSearch;
  const topPad = searchOnTop ? space.sm : seamless ? insets.top + space.md : space.lg;
  const bottomPad = seamless ? insets.bottom + (hasSearch && !searchOnTop ? SEARCH_ROOM : space.lg) : space.xxl;
  /** The drawer's own colour at its top (0) or bottom (2), for the fades. */
  const edge = (i: 0 | 2, alpha: number) => over(library ? glow[i] : SHEET_RGBA, SHEET_BASE, alpha);

  const [atTop, setAtTop] = useState(true);
  const [topGesture] = useState(() => new TopOfListGesture());
  useEffect(() => {
    topGesture.setAtTop(atTop);
    controller.setAtScrollStart(atTop);
  }, [atTop, topGesture, controller]);
  // Closed: next time it opens at the first screen again.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setGroupName(null);
      setAtTop(true);
    }
  }
  useEffect(() => {
    if (open) return;
    // Once the sheet has slid away, so the jump is not seen.
    const id = setTimeout(() => topGesture.toTop(), 300);
    return () => clearTimeout(id);
  }, [open, topGesture]);
  const moves = useGroupMoves();
  const groupConfig = useGroupConfig();
  // Made again out of sight: once the drawer has slid away, and on the way back from an app. So nothing is left to do
  // as it opens, and the boxes don't move while a finger is on them.
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (open || !library) return;
    let id: ReturnType<typeof setTimeout> | undefined;
    const again = () => {
      clearTimeout(id);
      id = setTimeout(() => startTransition(() => setRound((n) => n + 1)), GONE_MS);
    };
    again();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && again());
    return () => {
      clearTimeout(id);
      sub.remove();
    };
  }, [open, library]);
  const secret = useMemo(() => hiddenGroup(hidden), [hidden]);
  const groups = useMemo(() => {
    const last = secret ? [secret] : [];
    if (!library) return last;
    const special = [
      { name: 'Suggestions', apps: settings.suggestions ? appsOf(suggestedNow(), apps).slice(0, 7) : [] },
      { name: 'Recently Added', apps: appsOf(recentlyAdded(apps), apps) },
    ];
    // In every box the most opened app comes first.
    const boxes = [...special, ...groupApps(apps, moves, groupConfig.custom).map((g) => ({ ...g, title: groupTitle(g.name, groupConfig) }))].filter((g) => g.apps.length > 0).map((g) => ({ ...g, apps: byUse(g.apps) }));
    return [...boxes, ...last];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library, apps, secret, round, settings.suggestions, moves, groupConfig]);
  const group = groups.find((g) => g.name === groupName);
  // An open group is a box over the groups, which stay where they were.
  const showGroups = library;
  const popup = group;
  const box = useComing(!!popup);
  // On its way back into its place it is still drawn.
  const [drawn, setDrawn] = useState(popup);
  if (popup && popup !== drawn) setDrawn(popup);
  const behind = useMemo(() => {
    const to = (values: number[]) => box.value.interpolate({ inputRange: [0, 1], outputRange: values, extrapolate: 'clamp' });
    return { opacity: to([1, 0.12]), transform: [{ scale: to([1, 0.93]) }] };
  }, [box.value]);
  // The clock's own strip goes while a group is open: it would lie lighter over the shade.
  const shown = useMemo(() => box.value.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' }), [box.value]);
  // The last app of the open group was moved away: back to the groups. (While the apps are still being read there are none.)
  if (groupName !== null && !group && (groups.length > 0 || !library)) {
    setGroupName(null);
    setAtTop(false);
  }
  const data: Entry[] = showGroups ? groups : apps;
  const columns = showGroups ? 2 : settings.columns;
  // As many rows on one screen as chosen, but never so low that an icon and its name do not fit.
  const rowHeight = Math.max(ICON_DP[settings.iconSize] + 30, Math.floor((listHeight - (seamless ? topPad + bottomPad : space.lg)) / settings.rows));
  const [width, setWidth] = useState(0);
  const tile = width ? Math.min(ICON_DP[settings.iconSize], Math.floor((width - appGrid.pad * 2) / settings.columns) - 6) : ICON_DP[settings.iconSize];

  const goTo = useCallback(
    (name: string | null) => {
      setGroupName(name);
      // A group's box starts at its top; the groups behind it are where they were left.
      setAtTop(name !== null || topGesture.restsAtTop);
    },
    [topGesture],
  );
  const openGroup = useCallback(
    async (name: string) => {
      // The drawer may have been closed while the phone asked.
      if (name !== HIDDEN || ((await mayOpenHidden()) && controller.isOpen)) goTo(name);
    },
    [goTo, controller],
  );
  // Left open, it is locked again once something else is in front, or the phone is off.
  const unlocked = groupName === HIDDEN;
  useEffect(() => {
    if (!unlocked) return;
    const sub = AppState.addEventListener('change', (s) => s === 'background' && goTo(null));
    return () => sub.remove();
  }, [unlocked, goTo]);
  // Dark, it is a round-cornered sheet as it rises, and fills the screen to its edges once it is up.
  const lip = seamless ? LIP : 0;
  const fade = searchOnTop ? insets.top : insets.top + space.xl;
  const unfold = useUnfold(controller.translateY, {
    columns,
    rowHeight: showGroups ? groupCell(width || window.width) : rowHeight,
    top: insets.top + (searchOnTop ? SEARCH_ROOM : space.md),
  });
  // Once the app covers the screen: slid away at once, the home screen showed around the app while it was still growing.
  const opened = useCallback(() => whenLeft(() => controller.shut(), onClose), [controller, onClose]);
  const renderItem = useCallback(
    ({ item, index }: { item: Entry; index: number }) =>
      'packageName' in item ? (
        <Animated.View style={[{ width: `${100 / columns}%`, height: rowHeight }, unfold.cell(index)]}>
          {/* Opening an app hides the drawer, so Home returns to the home screen. */}
          <InstalledAppIcon app={item} width="100%" tileSize={tile} onOpened={opened} />
        </Animated.View>
      ) : (
        <Animated.View style={[styles.half, unfold.cell(index)]}>
          <GroupCard group={item} onOpenGroup={openGroup} onOpened={opened} />
        </Animated.View>
      ),
    [columns, rowHeight, tile, opened, openGroup, unfold],
  );
  useBackLayer(open && !!group, () => goTo(null));
  useEffect(() => topGesture.setOnLeftTop(() => setAtTop(false)), [topGesture]);
  const onScrollSettled = (y: number) => setAtTop(y <= 0);
  const onListSettled = (y: number) => {
    topGesture.setRestsAtTop(y <= 0);
    onScrollSettled(y);
  };

  return (
    <ThemeProvider value={theme}>
      <Animated.View
        style={[StyleSheet.absoluteFill, seamless ? [{ top: -lip }, unfold.sheet] : { transform: [{ translateY: controller.translateY }] }]}
        pointerEvents={open ? 'auto' : 'none'}
        accessibilityElementsHidden={!open || covered}
        importantForAccessibility={open && !covered ? 'auto' : 'no-hide-descendants'}
        {...controller.sheetHandlers}
      >
        {/* Behind the sheet's rounded corners too, so the strip and the sheet read as one. */}
        {!seamless && <StatusBarBand />}
        {/* The home screen, blurred, under a milky tint. Hot or on Battery saver: no live blur, a plain sheet instead,
            which is real work saved for the phone. */}
        <Frost
          blurTarget={blurTarget}
          blurMethod={glass ? 'dimezisBlurViewSdk31Plus' : 'none'}
          intensity={library ? 0 : 80}
          tint={light ? 'light' : 'dark'}
          style={[styles.sheet, seamless ? styles.lip : styles.rounded, { backgroundColor: glass ? (light ? 'rgba(255,255,255,0.4)' : SHEET_RGBA) : library ? LIBRARY_BASE : md.surface }]}
        >
          {library && <LinearGradient pointerEvents="none" colors={glow} style={StyleSheet.absoluteFill} />}
          {library && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.darker]} />}
          {seamless && <View pointerEvents="none" style={styles.rim} />}
          <Clear style={[styles.fill, { marginTop: lip }]} edges={seamless ? ['left', 'right'] : ['left', 'right', 'bottom']}>
            {!seamless && (
              <View style={styles.handleArea}>
                <View style={[styles.handle, { backgroundColor: theme.colors.textMuted }]} />
              </View>
            )}
            {searchOnTop && (
              <Animated.View style={[{ paddingTop: insets.top + space.sm, paddingHorizontal: space.lg }, unfold.search]}>
                <Animated.View style={behind} importantForAccessibility={popup ? 'no-hide-descendants' : 'auto'}>
                  <Pressable accessibilityRole="search" accessibilityLabel="Search apps and web" onPress={onSearch} style={styles.libraryPill}>
                    <Ionicons name="search" size={18} color="rgba(255,255,255,0.7)" />
                    <Text style={styles.libraryText}>App Library</Text>
                  </Pressable>
                </Animated.View>
              </Animated.View>
            )}
            {available ? (
              <View style={styles.fill}>
              <Animated.View
                style={[styles.fill, behind]}
                importantForAccessibility={popup ? 'no-hide-descendants' : 'auto'}
                onLayout={(e) => {
                  setListHeight(e.nativeEvent.layout.height);
                  setWidth(e.nativeEvent.layout.width);
                }}
                {...topGesture.handlers}
              >
                <FlatList<Entry>
                  {...SOFT_SCROLL}
                  // A new list for each view: a FlatList cannot change its number of columns.
                  key={columns}
                  ref={(list) => topGesture.setList(list as FlatList<unknown> | null)}
                  scrollEnabled={!atTop}
                  data={data}
                  numColumns={columns}
                  keyExtractor={(a) => ('packageName' in a ? a.packageName : a.name)}
                  onScrollEndDrag={(e) => onListSettled(e.nativeEvent.contentOffset.y)}
                  onMomentumScrollEnd={(e) => onListSettled(e.nativeEvent.contentOffset.y)}
                  renderItem={renderItem}
                  ListFooterComponent={
                    !library && secret ? (
                      <Pressable accessibilityRole="button" accessibilityLabel="Unlock your hidden apps" onPress={() => openGroup(HIDDEN)} style={[styles.secret, { backgroundColor: light ? ink.a(0.08) : 'rgba(255,255,255,0.16)' }]}>
                        <Ionicons name="lock-closed" size={17} color={theme.colors.text} />
                        <Text style={[styles.secretText, { color: theme.colors.text }]}>Hidden apps</Text>
                      </Pressable>
                    ) : undefined
                  }
                  contentContainerStyle={[styles.list, { paddingTop: topPad, paddingBottom: bottomPad }]}
                />
              </Animated.View>
                <Comes open={!!popup} of={box}>
                  {drawn && (
                    // Its names are white, also over the light sheet.
                    <ThemeProvider value={baseTheme}>
                      <GroupPopup inset={seamless ? insets : undefined} shade={light} group={drawn} onClose={() => goTo(null)} onOpened={opened} onScrolled={onScrollSettled} />
                    </ThemeProvider>
                  )}
                </Comes>
              </View>
            ) : (
              <Text style={[styles.empty, { color: theme.colors.textMuted }]}>
                The app list is available in the Android build of the launcher.
              </Text>
            )}
            {seamless && (
              <>
                <Animated.View pointerEvents="none" style={[styles.fadeTop, { top: -lip, height: lip + fade }, { opacity: shown }]}>
                  <LinearGradient
                    colors={[edge(0, 0.97), edge(0, 0.85), edge(0, 0)]}
                    locations={[0, (lip + fade * 0.55) / (lip + fade), 1]}
                    style={StyleSheet.absoluteFill}
                  />
                </Animated.View>
                {!popup && (
                  <LinearGradient pointerEvents="none" colors={[edge(2, 0), edge(2, 0.95), edge(2, 1)]} locations={[0, 0.4, 1]} style={[styles.fadeBottom, { height: bottomPad + space.sm }]} />
                )}
              </>
            )}
            {/* The same small button as on the home screen, in the same place. It floats over the dark drawer. */}
            {hasSearch && !searchOnTop && !(seamless && popup) && (
              <View style={seamless ? [styles.floating, { bottom: insets.bottom + space.sm }] : styles.search} pointerEvents="box-none">
                <SearchBar onPress={onSearch} />
              </View>
            )}
          </Clear>
        </Frost>
      </Animated.View>
      {/* The wallpaper itself behind the clock and battery, standing still at the top of the screen while the sheet moves:
          inside the sheet it rode up with it, a band of the wallpaper's top across the middle of the screen (owner's film, 2 Jan). */}
      {wallpaperBehind && open && <WallpaperStrip />}
    </ThemeProvider>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  darker: { backgroundColor: 'rgba(0,0,0,0.35)' },
  libraryPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.16)', marginBottom: space.sm },
  libraryText: { color: 'rgba(255,255,255,0.75)', fontSize: 18 },
  sheet: { flex: 1, overflow: 'hidden' },
  rounded: { borderTopLeftRadius: radius.large, borderTopRightRadius: radius.large },
  // A fine light line along its edge, like glass; above the screen once the sheet is up.
  lip: { borderTopLeftRadius: LIP, borderTopRightRadius: LIP },
  rim: { position: 'absolute', top: 0, left: 0, right: 0, height: LIP * 2, borderTopLeftRadius: LIP, borderTopRightRadius: LIP, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  half: { width: '50%' },
  fadeTop: { position: 'absolute', left: 0, right: 0 },
  fadeBottom: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  floating: { position: 'absolute', left: 0, right: 0 },
  handleArea: { alignItems: 'center', paddingTop: space.sm },
  handle: { width: 40, height: 4, borderRadius: 2, opacity: 0.6 },
  list: { flexGrow: 1, paddingHorizontal: appGrid.pad },
  search: { paddingVertical: space.sm },
  secret: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingHorizontal: space.xl, borderRadius: 24, marginTop: space.md },
  secretText: { fontSize: 15, fontWeight: '600' },
  empty: { textAlign: 'center', marginTop: space.huge, paddingHorizontal: space.huge, ...type.body },
});
