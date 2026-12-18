import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import {
  Animated,
  FlatList,
  PanResponder,
  type GestureResponderHandlers,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { launchIntent } from '../launch';
import type { InstalledApp } from '../../modules/launcher-kit';
import { buildGroups, tint, useAppGroupChoices, type GroupSection } from '../appGroups';
import { getRecentList } from '../recentApps';
import type { SheetController } from '../hooks/useHomeSheets';
import { usePowerSave } from '../hooks/powerSave';
import { ICON_SPACING, useLauncherSettings } from '../settings/LauncherSettings';
import { md, ink, themed } from '../pixel/md';
import { ThemeProvider, useTheme } from '../theme/ThemeContext';
import { useLightScheme } from '../pixel/scheme';
import { LibraryFolderView, LibraryList, LibraryTile, type LibraryFolder } from './AppLibrary';
import { Clock } from './Clock';
import { Glass } from './Glass';
import { InstalledAppIcon, openApp } from './InstalledAppIcon';
import { SearchPill } from './SearchPill';
import { noted } from '../support/errorLog';

/** The App Library's group of every app. */
const ALL_APPS = 'all-apps';

type Props = {
  /** Whether the drawer is (or is settling) open. */
  open: boolean;
  /** Position and swipe gestures (see useHomeSheets). */
  controller: SheetController;
  /** The home screen view to blur behind the drawer (Android). */
  blurTarget: RefObject<ComponentRef<typeof View> | null>;
  apps: InstalledApp[];
  available: boolean;
  /** Open with the keyboard up, ready to search. */
  focusSearch?: boolean;
  onClose: () => void;
};

/**
 * While the list is at the top, Android's native scroll view would grab a
 * downward drag (for its overscroll effect) before the drawer could see it.
 * So at the top, native scrolling is paused: a downward drag closes the drawer
 * (the drawer's own handlers) and an upward drag is handled here, scrolling the
 * list by hand. Once the list leaves the top, native scrolling takes over again.
 */
type ListItem = InstalledApp | GroupSection | LibraryFolder;

/** Room between and around the App Library's tiles. */
const LIBRARY_PAD = 20;
const LIBRARY_GAP = 20;

class TopOfListGesture {
  readonly handlers: GestureResponderHandlers;
  private atTop = true;
  private list: FlatList<ListItem> | null = null;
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

  setList(list: FlatList<ListItem> | null) {
    this.list = list;
  }

  setOnLeftTop(fn: () => void) {
    this.onLeftTop = fn;
  }
}

/** Matches the start of any word first, then anywhere in the name. */
function filterApps(apps: InstalledApp[], query: string): InstalledApp[] {
  const q = query.trim().toLowerCase();
  if (!q) return apps;
  const wordStart: InstalledApp[] = [];
  const anywhere: InstalledApp[] = [];
  for (const app of apps) {
    const label = app.label.toLowerCase();
    if (label.startsWith(q) || label.split(/\s+/).some((w) => w.startsWith(q))) wordStart.push(app);
    else if (label.includes(q) || app.packageName.toLowerCase().includes(q)) anywhere.push(app);
  }
  return [...wordStart, ...anywhere];
}

export function AppDrawer({
  open,
  controller,
  blurTarget,
  apps,
  available,
  focusSearch = false,
  onClose,
}: Props) {
  const baseTheme = useTheme();
  const { settings } = useLauncherSettings();
  const pixel = settings.design === 'pixel';
  const light = useLightScheme();
  // Pixel in the light scheme: a light sheet, so app names and text are dark (the icons draw their names in the
  // theme's text colour).
  const theme = useMemo(
    () =>
      pixel && light
        ? { ...baseTheme, colors: { ...baseTheme.colors, text: ink.text, textMuted: ink.muted, searchBackground: ink.a(0.06) } }
        : baseTheme,
    [baseTheme, pixel, light],
  );
  const saving = usePowerSave();
  const [query, setQuery] = useState('');
  /** The search field is up (otherwise only the small Search capsule shows at the bottom). */
  const [searching, setSearching] = useState(false);
  /** The A–Z list opened from the All apps tile: the same list as search, without the keyboard popping up. */
  const [browsing, setBrowsing] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  const cellWidth = `${100 / settings.columns}%` as const;
  const spacing = ICON_SPACING[settings.iconSpacing];

  const results = useMemo(() => filterApps(apps, query), [apps, query]);

  // The App Library (iPhone style), "All apps" (A–Z grid) or "Groups" (by what the apps are for, each with its
  // own colour): chosen in Settings > Home screen.
  const choices = useAppGroupChoices();
  const library = settings.drawerStyle === 'library';
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const sections = useMemo(() => buildGroups(apps, choices), [apps, choices]);
  const grouped = settings.drawerStyle === 'groups' && !query.trim();
  const { width } = useWindowDimensions();
  const tileSize = (width - LIBRARY_PAD * 2 - LIBRARY_GAP) / 2;
  /** The category opened from its tile in the App Library. */
  const [folder, setFolder] = useState<LibraryFolder | null>(null);
  // Suggestions: the apps used most recently, read each time the drawer opens.
  const recent = useMemo(() => (open && library ? getRecentList() : []), [open, library]);
  const folders = useMemo((): LibraryFolder[] => {
    if (!library) return [];
    const byPackage = new Map(apps.map((a) => [a.packageName, a]));
    const suggested = recent.map((p) => byPackage.get(p)).filter((a): a is InstalledApp => !!a).slice(0, 8);
    const groups = sections.map((s) => ({ libraryId: s.group.id, name: s.group.name, color: s.group.color, apps: s.apps }));
    // Every app in one group: its tile opens the full A–Z list.
    const everyApp = [...apps].sort((a, b) => a.label.localeCompare(b.label));
    const all: LibraryFolder = { libraryId: ALL_APPS, name: 'All apps', color: '#0A84FF', apps: everyApp };
    return suggested.length > 0
      ? [{ libraryId: 'suggestions', name: 'Suggestions', color: '#0A84FF', apps: suggested }, all, ...groups]
      : [all, ...groups];
  }, [library, apps, recent, sections]);

  const [atTop, setAtTop] = useState(true);
  const [topGesture] = useState(() => new TopOfListGesture());
  useEffect(() => {
    topGesture.setAtTop(atTop);
    controller.setAtScrollStart(atTop);
  }, [atTop, topGesture, controller]);
  useEffect(() => topGesture.setOnLeftTop(() => setAtTop(false)), [topGesture]);
  const onScrollSettled = (y: number) => setAtTop(y <= 0);
  const trimmed = query.trim();

  const close = () => {
    setQuery('');
    setSearching(false);
    setBrowsing(false);
    onClose();
  };

  // Clear the search when the drawer has been swiped away.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setQuery('');
      setSearching(false);
      setBrowsing(false);
      setFolder(null);
    }
  }

  // Opened from the home screen's Search capsule: straight into the search field.
  const wantsSearch = open && focusSearch;
  const [wasWanting, setWasWanting] = useState(false);
  if (wantsSearch !== wasWanting) {
    setWasWanting(wantsSearch);
    if (wantsSearch) setSearching(true);
  }

  const endSearch = () => {
    setQuery('');
    setSearching(false);
    setBrowsing(false);
    inputRef.current?.blur();
  };

  const searchWeb = () => {
    if (!trimmed) return;
    close();
    // The phone's own search provider first; the web as a fallback.
    launchIntent('android.intent.action.WEB_SEARCH', { extra: { query: trimmed } }).catch(() => {
      Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(trimmed)}`).catch(noted('AppDrawer'));
    });
  };

  // Enter opens the top match, or searches the web when nothing matches.
  const submit = () => {
    if (trimmed && results.length > 0) {
      openApp(results[0].packageName);
      close();
    } else {
      searchWeb();
    }
  };

  return (
    <ThemeProvider theme={theme}>
    <Animated.View
      style={[StyleSheet.absoluteFill, { transform: [{ translateY: controller.translateY }] }]}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      {...controller.sheetHandlers}
    >
      {/* Hot or on Battery saver: a frosted tint instead of the live blur, which is real work for the phone. */}
      <BlurView
        blurTarget={blurTarget}
        blurMethod={saving || pixel ? 'none' : 'dimezisBlurViewSdk31Plus'}
        intensity={90}
        tint="dark"
        // Pixel: the drawer is a solid sheet in the wallpaper's colours with rounded top corners.
        style={[styles.fill, saving && styles.frosted, pixel && { backgroundColor: md.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' }]}
      >
        <SafeAreaView style={styles.fill}>
          <View style={styles.handleArea}>
            <View style={[styles.handle, { backgroundColor: theme.colors.textMuted }]} />
          </View>
          {settings.clockMode === 'everywhere' && (
            <View pointerEvents="none">
              <Clock compact />
            </View>
          )}
          {available && library && (
            <View style={styles.libTop}>
              {searching ? (
                <>
                  <Glass themed radius={13} style={[styles.libSearch, styles.grow]}>
                    <Ionicons name="search" size={17} color={theme.colors.textMuted} />
                    <TextInput
                      ref={inputRef}
                      autoFocus={!browsing}
                      value={query}
                      onChangeText={setQuery}
                      onSubmitEditing={submit}
                      placeholder={browsing ? `Search ${apps.length} apps` : 'Search apps'}
                      placeholderTextColor={theme.colors.textMuted}
                      returnKeyType="search"
                      autoCorrect={false}
                      autoCapitalize="none"
                      style={[styles.input, { color: theme.colors.text }]}
                    />
                    {query ? (
                      <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={12}>
                        <Ionicons name="close-circle" size={18} color={theme.colors.textMuted} />
                      </Pressable>
                    ) : null}
                  </Glass>
                  <Pressable accessibilityRole="button" onPress={endSearch} hitSlop={10}>
                    <Text style={styles.cancel}>{browsing ? 'Done' : 'Cancel'}</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Search apps"
                  onPress={() => setSearching(true)}
                  style={({ pressed }) => [styles.fill, pressed && styles.dim]}
                >
                  <Glass themed radius={13} style={styles.libSearch}>
                    <Ionicons name="search" size={17} color={theme.colors.textMuted} />
                    <Text style={[styles.libPlaceholder, { color: theme.colors.textMuted }]}>App Library</Text>
                  </Glass>
                </Pressable>
              )}
            </View>
          )}
          {available && library && searching ? (
            <>
              <LibraryList apps={apps} filtered={trimmed ? results : null} onOpened={close} />
              {trimmed ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={searchWeb}
                  style={[styles.webSearch, styles.webSearchBottom, { backgroundColor: theme.colors.searchBackground }]}
                >
                  <Text style={[styles.webSearchText, { color: theme.colors.text }]} numberOfLines={1}>
                    🌐  Search the web for “{trimmed}”
                  </Text>
                </Pressable>
              ) : null}
            </>
          ) : available ? (
            <View style={styles.fill} {...topGesture.handlers}>
              <FlatList<ListItem>
                ref={(list) => topGesture.setList(list as FlatList<ListItem> | null)}
                key={`${settings.columns}-${settings.drawerStyle}-${grouped}` /* numColumns can't change on the fly */}
                scrollEnabled={!atTop}
                data={(library ? folders : grouped ? sections : results) as ListItem[]}
                numColumns={library ? 2 : grouped ? 1 : settings.columns}
                columnWrapperStyle={library ? styles.libRow : undefined}
                keyExtractor={(a) => ('libraryId' in a ? a.libraryId : 'group' in a ? a.group.id : a.packageName)}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                onScrollEndDrag={(e) => onScrollSettled(e.nativeEvent.contentOffset.y)}
                onMomentumScrollEnd={(e) => onScrollSettled(e.nativeEvent.contentOffset.y)}
                renderItem={({ item }) =>
                  'libraryId' in item ? (
                    <LibraryTile
                      folder={item}
                      size={tileSize}
                      onOpened={close}
                      count={item.libraryId === ALL_APPS ? item.apps.length : undefined}
                      onOpenFolder={(f) => {
                        if (f.libraryId !== ALL_APPS) return setFolder(f);
                        setBrowsing(true);
                        setSearching(true);
                      }}
                    />
                  ) : 'group' in item ? (
                    <View style={[styles.groupCard, { backgroundColor: tint(item.group.color, 0.16), borderColor: tint(item.group.color, 0.5) }]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${item.group.name}, ${item.apps.length} apps`}
                        onPress={() => setFolded((f) => ({ ...f, [item.group.id]: !f[item.group.id] }))}
                        style={styles.groupHead}
                      >
                        <View style={[styles.groupBadge, { backgroundColor: item.group.color }]}>
                          <Ionicons name={item.group.icon} size={16} color={ink.text} />
                        </View>
                        <Text style={[styles.groupName, { color: theme.colors.text }]}>{item.group.name}</Text>
                        <Text style={[styles.groupCount, { color: item.group.color }]}>{item.apps.length}</Text>
                        <Ionicons name={folded[item.group.id] ? 'chevron-down' : 'chevron-up'} size={18} color={theme.colors.textMuted} />
                      </Pressable>
                      {!folded[item.group.id] && (
                        <View style={styles.groupApps}>
                          {item.apps.map((a) => (
                            <View key={a.packageName} style={{ width: cellWidth, marginBottom: spacing.gap }}>
                              <InstalledAppIcon app={a} width="100%" onOpened={close} />
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  ) : (
                  <View style={{ width: cellWidth, marginBottom: spacing.gap }}>
                    {/* Opening an app hides the drawer, so Home returns to the home screen. */}
                    <InstalledAppIcon app={item} width="100%" onOpened={close} />
                  </View>
                  )
                }
                ListEmptyComponent={
                  trimmed ? (
                    <Text style={[styles.empty, { color: theme.colors.textMuted }]}>
                      No apps match “{trimmed}”
                    </Text>
                  ) : undefined
                }
                ListFooterComponent={
                  trimmed ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={searchWeb}
                      style={[styles.webSearch, { backgroundColor: theme.colors.searchBackground }]}
                    >
                      <Text style={[styles.webSearchText, { color: theme.colors.text }]} numberOfLines={1}>
                        🌐  Search the web for “{trimmed}”
                      </Text>
                    </Pressable>
                  ) : undefined
                }
                contentContainerStyle={[styles.list, { paddingHorizontal: library ? LIBRARY_PAD : spacing.pad }, library && styles.libList]}
              />
            </View>
          ) : (
            <Text style={[styles.empty, { color: theme.colors.textMuted }]}>
              The app list is available in the Android build of the launcher.
            </Text>
          )}
          {available &&
            !library &&
            (searching ? (
              <View style={styles.bar}>
                <Glass themed radius={23} style={styles.search}>
                  <Ionicons name="search" size={16} color={theme.colors.textMuted} style={styles.searchIcon} />
                  <TextInput
                    ref={inputRef}
                    autoFocus
                    value={query}
                    onChangeText={setQuery}
                    onSubmitEditing={submit}
                    placeholder="Search"
                    placeholderTextColor={theme.colors.textMuted}
                    returnKeyType="search"
                    autoCorrect={false}
                    autoCapitalize="none"
                    style={[styles.input, { color: theme.colors.text }]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={query ? 'Clear search' : 'Close search'}
                    onPress={() => (query ? setQuery('') : endSearch())}
                    hitSlop={12}
                  >
                    <Ionicons name="close-circle" size={20} color={theme.colors.textMuted} />
                  </Pressable>
                </Glass>
              </View>
            ) : (
              <SearchPill onPress={() => setSearching(true)} />
            ))}
        </SafeAreaView>
        {folder && <LibraryFolderView folder={folder} onClose={() => setFolder(null)} onOpened={close} />}
      </BlurView>
    </Animated.View>
    </ThemeProvider>
  );
}

const styles = themed(() => ({
  fill: { flex: 1 },
  frosted: { backgroundColor: 'rgba(14,18,30,0.9)' },
  handleArea: { alignItems: 'center', paddingTop: 8 },
  handle: { width: 40, height: 4, borderRadius: 2, opacity: 0.6 },
  bar: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8 },
  search: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 46 },
  searchIcon: { marginRight: 8 },
  input: { flex: 1, fontSize: 16, paddingVertical: 0 },
  list: { paddingBottom: 24 },
  libTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 12 },
  libSearch: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingHorizontal: 12 },
  grow: { flex: 1 },
  libPlaceholder: { fontSize: 16 },
  cancel: { color: '#64A8FF', fontSize: 16 },
  libRow: { gap: LIBRARY_GAP, marginBottom: 16 },
  libList: { paddingTop: 4 },
  dim: { opacity: 0.7 },
  webSearchBottom: { marginBottom: 10 },
  groupCard: { borderWidth: 1, borderRadius: 24, marginBottom: 12, paddingTop: 6, paddingBottom: 4, overflow: 'hidden' },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  groupBadge: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  groupName: { flex: 1, fontSize: 17, fontWeight: '700' },
  groupCount: { fontSize: 15, fontWeight: '700' },
  groupApps: { flexDirection: 'row', flexWrap: 'wrap' },
  empty: { textAlign: 'center', marginTop: 32, paddingHorizontal: 32, fontSize: 15 },
  webSearch: { marginHorizontal: 12, marginTop: 8, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 16 },
  webSearchText: { fontSize: 15, fontWeight: '600' },
}));
