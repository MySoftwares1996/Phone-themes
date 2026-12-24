import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import {
  Animated,
  FlatList,
  Keyboard,
  Linking,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderHandlers,
} from 'react-native';
import { Text, TextInput } from '../design/systemFont';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { InstalledApp } from '../../modules/launcher-kit';
import { groupApps, type AppGroup } from '../appGroups';
import { useBackLayer } from '../backStack';
import { ui } from '../design/controls';
import { appGrid, radius, space, touch, type } from '../design/tokens';
import { usePowerSave } from '../hooks/powerSave';
import { byUse, getOpenedApps } from '../openedApps';
import { recentlyAdded } from '../recentlyAdded';
import type { SheetController } from '../hooks/useHomeSheets';
import { md, ink } from '../pixel/md';
import { useLightScheme } from '../pixel/scheme';
import { ICON_DP } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { THEMES } from '../settings/themes';
import { noted } from '../support/errorLog';
import { ThemeProvider, useTheme } from '../theme/ThemeContext';
import { GroupCard } from './GroupCard';
import { GroupPopup } from './GroupPopup';
import { InstalledAppIcon, openApp } from './InstalledAppIcon';
import { StatusBarBand } from './StatusBarBand';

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
  /** Goes up when the home screen's search bar is tapped. */
  searchRequest: number;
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
    this.handlers = PanResponder.create({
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

/** The colours behind the App Library's frosted boxes, top to bottom. */

/** Packages as the installed apps they are, in the same order; those gone meanwhile are left out. */
const appsOf = (packages: string[], apps: InstalledApp[]) =>
  packages.flatMap((p) => apps.find((a) => a.packageName === p) ?? []);

/** A row of the list: one app, or one App Library group. */
type Entry = InstalledApp | AppGroup;

/** Every app on the phone, as one A to Z grid or in App Library groups, with search when the search bar is on. */
export function AppDrawer({ open, controller, blurTarget, apps, available, onClose, searchRequest }: Props) {
  const { settings } = useLauncherSettings();
  const [query, setQuery] = useState('');
  const [groupName, setGroupName] = useState<string | null>(null);
  const [listHeight, setListHeight] = useState(0);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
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
  const glass = !!blurTarget && !saving;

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
      setQuery('');
      setGroupName(null);
      setAtTop(true);
    }
  }
  useEffect(() => {
    if (open) return;
    Keyboard.dismiss();
    // Once the sheet has slid away, so the jump is not seen.
    const id = setTimeout(() => topGesture.toTop(), 300);
    return () => clearTimeout(id);
  }, [open, topGesture]);
  useEffect(() => {
    if (searchRequest === 0) return;
    // After the sheet has slid up.
    const id = setTimeout(() => field.current?.focus(), 250);
    return () => clearTimeout(id);
  }, [searchRequest]);

  const q = settings.searchBar ? query.trim().toLowerCase() : '';
  // Made again each time the drawer opens or closes, so the boxes don't move while a finger is on them.
  const groups = useMemo(() => {
    if (!library) return [];
    const special = [
      { name: 'Suggestions', apps: appsOf(getOpenedApps(), apps).slice(0, 7) },
      { name: 'Recently Added', apps: appsOf(recentlyAdded(apps), apps) },
    ];
    // In every box the most opened app comes first.
    return [...special, ...groupApps(apps)].filter((g) => g.apps.length > 0).map((g) => ({ ...g, apps: byUse(g.apps) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library, apps, open]);
  const group = groups.find((g) => g.name === groupName);
  // An open group is a box over the groups, which stay where they were.
  const showGroups = library && !q;
  const popup = showGroups ? group : undefined;
  const data: Entry[] = q ? apps.filter((a) => a.label.toLowerCase().includes(q)) : showGroups ? groups : apps;
  const columns = showGroups ? 2 : settings.columns;
  // As many rows on one screen as chosen, but never so low that an icon and its name do not fit.
  const rowHeight = Math.max(ICON_DP[settings.iconSize] + 30, Math.floor((listHeight - space.lg) / settings.rows));
  const [width, setWidth] = useState(0);
  const tile = width ? Math.min(ICON_DP[settings.iconSize], Math.floor((width - appGrid.pad * 2) / settings.columns) - 6) : ICON_DP[settings.iconSize];

  const goTo = (name: string | null) => {
    setGroupName(name);
    // A group's box starts at its top; the groups behind it are where they were left.
    setAtTop(name !== null || topGesture.restsAtTop);
  };
  useBackLayer(open && !!group, () => goTo(null));
  const searchWeb = () => {
    Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(query.trim())}`).then(onClose, noted('Search'));
  };
  const submit = () => {
    if (!q) return;
    const first = data[0];
    if (first && 'packageName' in first) {
      openApp(first.packageName);
      onClose();
    } else searchWeb();
  };

  useEffect(() => topGesture.setOnLeftTop(() => setAtTop(false)), [topGesture]);
  const onScrollSettled = (y: number) => setAtTop(y <= 0);
  const onListSettled = (y: number) => {
    topGesture.setRestsAtTop(y <= 0);
    onScrollSettled(y);
  };

  return (
    <ThemeProvider value={theme}>
      <Animated.View
        style={[StyleSheet.absoluteFill, { transform: [{ translateY: controller.translateY }] }]}
        pointerEvents={open ? 'auto' : 'none'}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        {...controller.sheetHandlers}
      >
        {/* Behind the sheet's rounded corners too, so the strip and the sheet read as one. */}
        <StatusBarBand />
        {/* The home screen, blurred, under a milky tint. Hot or on Battery saver: no live blur, a plain sheet instead,
            which is real work saved for the phone. */}
        <BlurView
          blurTarget={blurTarget}
          blurMethod={glass ? 'dimezisBlurViewSdk31Plus' : 'none'}
          intensity={80}
          tint={light ? 'light' : 'dark'}
          style={[styles.sheet, { backgroundColor: glass ? (light ? 'rgba(255,255,255,0.4)' : 'rgba(18,18,26,0.55)') : library ? '#1D2233' : md.surface }]}
        >
          {library && <LinearGradient pointerEvents="none" colors={THEMES[settings.theme].glow} style={StyleSheet.absoluteFill} />}
          <SafeAreaView style={styles.fill} edges={['left', 'right', 'bottom']}>
            <View style={styles.handleArea}>
              <View style={[styles.handle, { backgroundColor: theme.colors.textMuted }]} />
            </View>
            {available && settings.searchBar && (
              <TextInput
                ref={field}
                value={query}
                onChangeText={(v) => {
                  setQuery(v);
                  setAtTop(true);
                }}
                onSubmitEditing={submit}
                returnKeyType="search"
                autoCorrect={false}
                accessibilityLabel="Search apps and web"
                placeholder={library ? 'App Library' : 'Search apps and web'}
                placeholderTextColor={theme.colors.textMuted}
                style={[ui.field, styles.search, library && styles.librarySearch]}
              />
            )}
            {!!q && (
              <Pressable accessibilityRole="button" onPress={searchWeb} style={styles.line}>
                <Text numberOfLines={1} style={[type.button, { color: theme.colors.text }]}>
                  Search the web for “{query.trim()}”
                </Text>
              </Pressable>
            )}
            {available ? (
              <View style={styles.fill}>
              <View
                style={[styles.fill, popup && styles.behind]}
                importantForAccessibility={popup ? 'no-hide-descendants' : 'auto'}
                onLayout={(e) => {
                  setListHeight(e.nativeEvent.layout.height);
                  setWidth(e.nativeEvent.layout.width);
                }}
                {...topGesture.handlers}
              >
                <FlatList<Entry>
                  // A new list for each view: a FlatList cannot change its number of columns.
                  key={`${columns}|${q ? 'search' : ''}`}
                  ref={(list) => topGesture.setList(list as FlatList<unknown> | null)}
                  scrollEnabled={!atTop}
                  keyboardShouldPersistTaps="handled"
                  data={data}
                  numColumns={columns}
                  keyExtractor={(a) => ('packageName' in a ? a.packageName : a.name)}
                  onScrollEndDrag={(e) => onListSettled(e.nativeEvent.contentOffset.y)}
                  onMomentumScrollEnd={(e) => onListSettled(e.nativeEvent.contentOffset.y)}
                  renderItem={({ item }) =>
                    'packageName' in item ? (
                      <View style={{ width: `${100 / settings.columns}%`, height: rowHeight }}>
                        {/* Opening an app hides the drawer, so Home returns to the home screen. */}
                        <InstalledAppIcon app={item} width="100%" tileSize={tile} onOpened={onClose} />
                      </View>
                    ) : (
                      <GroupCard group={item} onOpenGroup={() => goTo(item.name)} onOpened={onClose} />
                    )
                  }
                  contentContainerStyle={styles.list}
                />
              </View>
                {popup && <GroupPopup group={popup} onClose={() => goTo(null)} onOpened={onClose} onScrolled={onScrollSettled} />}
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
  behind: { opacity: 0.12 },
  sheet: { flex: 1, borderTopLeftRadius: radius.large, borderTopRightRadius: radius.large, overflow: 'hidden' },
  handleArea: { alignItems: 'center', paddingTop: space.sm },
  handle: { width: 40, height: 4, borderRadius: 2, opacity: 0.6 },
  list: { flexGrow: 1, paddingHorizontal: appGrid.pad, paddingTop: space.lg, paddingBottom: space.xxl },
  search: { marginHorizontal: space.lg, marginTop: space.md },
  librarySearch: { backgroundColor: 'rgba(255,255,255,0.18)', color: '#FFFFFF', textAlign: 'center' },
  line: { minHeight: touch.min, justifyContent: 'center', paddingHorizontal: space.xl },
  empty: { textAlign: 'center', marginTop: space.huge, paddingHorizontal: space.huge, ...type.body },
});
