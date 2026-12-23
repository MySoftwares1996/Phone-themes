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
  Modal,
  PixelRatio,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { launchIntent } from '../launch';
import { hitSlopFor } from '../design/tokens';
import { haptic } from '../haptics';
import { useDoubleTapLock } from '../doubleTapLock';
import type { InstalledApp } from '../../modules/launcher-kit';
import { buildGroups, tint, useAppGroupChoices, type GroupSection } from '../appGroups';
import { alphaRows, arrangeLibrary, CARD_BIG, recentlyAdded, type LetterRow } from '../appLibrary';
import { getRecentList } from '../recentApps';
import { useSheetLayer } from '../backStack';
import type { SheetController } from '../hooks/useHomeSheets';
import { usePowerSave } from '../hooks/powerSave';
import { ICON_SPACING, useLauncherSettings } from '../settings/LauncherSettings';
import { md, ink, themed } from '../pixel/md';
import { ThemeProvider, useTheme } from '../theme/ThemeContext';
import { useLightScheme } from '../pixel/scheme';
import { Clock } from './Clock';
import { EmptyState } from './EmptyState';
import { Glass } from './Glass';
import { InstalledAppIcon, openApp } from './InstalledAppIcon';
import { SearchPill } from './SearchPill';
import { noted } from '../support/errorLog';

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
type ListItem = InstalledApp | GroupSection | LetterRow;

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

/**
 * One App Library card, like iOS: frosted glass with the group name under it. Up to four apps show as big icons;
 * a bigger group shows three big ones and, in the fourth place, a cluster of four small ones. Tap an icon to open
 * the app; tap the cluster or the name to see the whole group.
 */
function GroupTile({
  section,
  width,
  textColor,
  onOpenGroup,
  onOpened,
}: {
  section: GroupSection;
  width: number;
  textColor: string;
  onOpenGroup: () => void;
  onOpened: () => void;
}) {
  const { group, apps } = section;
  const lightCard = useLightScheme();
  const card = width - 12;
  // Inside the card: 1 dp border and 10 dp padding each side, and 8 dp between the two icons. One dp of spare room
  // so the second icon always fits on the row (it wrapped under the first, making a single column).
  const cell = Math.floor((card - 2 - 20 - 8 - 1) / 2);
  const crowded = apps.length > CARD_BIG;
  const big = crowded ? apps.slice(0, 3) : apps;
  const mini = crowded ? apps.slice(3, 7) : [];
  const miniSize = Math.floor((cell - 4) / 2);
  return (
    <View style={{ width, padding: 6 }}>
      <View style={[styles.libCard, { backgroundColor: lightCard ? 'rgba(255,255,255,0.55)' : ink.a(0.1), borderColor: lightCard ? 'rgba(255,255,255,0.7)' : ink.a(0.16), minHeight: cell * 2 + 8 + 22 }]}>
        {big.map((a) => (
          <View key={a.packageName} style={{ width: cell, height: cell }}>
            <InstalledAppIcon app={a} showLabel={false} width={cell} tileSize={cell} onOpened={onOpened} />
          </View>
        ))}
        {mini.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${apps.length - 3} more in ${group.name}. Show all`}
            onPress={onOpenGroup}
            style={[styles.libMini, { width: cell, height: cell }]}
          >
            <View pointerEvents="none" style={styles.libMiniGrid}>
              {mini.map((a) => (
                <View key={a.packageName} style={{ width: miniSize, height: miniSize }}>
                  <InstalledAppIcon app={a} showLabel={false} width={miniSize} tileSize={miniSize} />
                </View>
              ))}
            </View>
          </Pressable>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${group.name}, ${apps.length} apps. Show all`}
        onPress={onOpenGroup}
        hitSlop={6}
      >
        <Text style={[styles.libName, { color: textColor }]} numberOfLines={1}>
          {group.name}
        </Text>
      </Pressable>
    </View>
  );
}

/** A to Z list row and heading heights at the normal font size; they grow with a larger system font. */
const ROW_BASE = 54;
const HEAD_BASE = 30;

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
  const { settings, update } = useLauncherSettings();
  // Two quick taps on empty space (right of the chips, below the last app or group) lock the phone.
  const lockTap = useDoubleTapLock();
  const light = useLightScheme();
  // In the light scheme: a light sheet, so app names and text are dark (the icons draw their names in the
  // theme's text colour).
  const theme = useMemo(
    () =>
      light
        ? { ...baseTheme, colors: { ...baseTheme.colors, text: ink.text, textMuted: ink.muted, searchBackground: ink.a(0.06) } }
        : baseTheme,
    [baseTheme, light],
  );
  const saving = usePowerSave();
  const glass = !!blurTarget && !saving;
  const [query, setQuery] = useState('');
  /** The search field is up (otherwise only the small Search capsule shows at the bottom). */
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  const cellWidth = `${100 / settings.columns}%` as const;
  const spacing = ICON_SPACING[settings.iconSpacing];

  const results = useMemo(() => filterApps(apps, query), [apps, query]);

  // "All apps" (A–Z grid) or "Groups" (by what the apps are for, each with its own colour): chosen in
  // Settings > Home screen.
  const choices = useAppGroupChoices();
  /** The group whose apps are open in a card. */
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  // The library: Suggestions and Recently added first, then the groups, the most used first. The use order is
  // read again each time the app screen opens.
  const recent = useMemo(() => (open ? getRecentList() : []), [open]);
  // Learned after the screen is drawn (it saves what it sees), never while drawing it.
  const [added, setAdded] = useState<string[]>([]);
  useEffect(() => {
    const t = setTimeout(() => setAdded(recentlyAdded(apps)), 0);
    return () => clearTimeout(t);
  }, [apps]);
  const sections = useMemo(
    () => arrangeLibrary(buildGroups(apps, choices), apps, recent, added),
    [apps, choices, recent, added],
  );
  const libraryMode = settings.drawerStyle === 'groups';
  /** App Library: the cards. Searching it shows an A to Z list instead. */
  const grouped = libraryMode && !searching && !query.trim();
  const alphaMode = libraryMode && !grouped;
  /** A category chip over the A to Z list: only that group's apps (null: all). */
  const [pickedCategory, setCategory] = useState<string | null>(null);
  // A chip whose group has gone (its last app was uninstalled) counts as All.
  const category = pickedCategory && sections.some((g) => g.group.id === pickedCategory) ? pickedCategory : null;
  const categoryApps = useMemo(() => {
    if (!category) return null;
    const section = sections.find((g) => g.group.id === category);
    return section ? new Set(section.apps.map((a) => a.packageName)) : null;
  }, [category, sections]);
  const listed = useMemo(
    () => (alphaMode && categoryApps ? results.filter((a) => categoryApps.has(a.packageName)) : results),
    [alphaMode, categoryApps, results],
  );
  const { width: screenWidth } = useWindowDimensions();
  const groupWidth = Math.floor((screenWidth - 24) / 2);
  const shownGroup = openGroup ? sections.find((g) => g.group.id === openGroup) : undefined;

  const [atTop, setAtTop] = useState(true);
  const [topGesture] = useState(() => new TopOfListGesture());
  useEffect(() => {
    topGesture.setAtTop(atTop);
    controller.setAtScrollStart(atTop);
  }, [atTop, topGesture, controller]);
  useEffect(() => topGesture.setOnLeftTop(() => setAtTop(false)), [topGesture]);
  const onScrollSettled = (y: number) => setAtTop(y <= 0);
  const trimmed = query.trim();
  // The A to Z list (searching the App Library): headings and a letter index; a typed search is one ranked list.
  const fontScale = Math.max(1, Math.min(PixelRatio.getFontScale(), 1.6));
  const ROW_H = Math.round(ROW_BASE * fontScale);
  const HEAD_H = Math.round(HEAD_BASE * fontScale);
  const alpha = useMemo(() => (alphaMode && !trimmed ? alphaRows(listed) : null), [alphaMode, trimmed, listed]);
  const letters = useMemo(() => {
    const out: { letter: string; offset: number }[] = [];
    let y = 0;
    for (const r of alpha ?? []) {
      if ('letter' in r) {
        out.push({ letter: r.letter, offset: y });
        y += HEAD_H;
      } else y += ROW_H;
    }
    return out;
  }, [alpha, ROW_H, HEAD_H]);
  const listRef = useRef<FlatList<ListItem> | null>(null);
  const [indexHeight, setIndexHeight] = useState(0);
  const jumpTo = (y: number) => {
    if (!letters.length || indexHeight <= 0) return;
    const i = Math.max(0, Math.min(letters.length - 1, Math.floor((y / indexHeight) * letters.length)));
    listRef.current?.scrollToOffset({ offset: letters[i].offset, animated: false });
  };
  const close = () => {
    setQuery('');
    setSearching(false);
    setCategory(null);
    onClose();
  };

  // Clear the search when the drawer has been swiped away.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setQuery('');
      setSearching(false);
      setCategory(null);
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
    inputRef.current?.blur();
  };

  // Back leaves the search (back to the cards) before it closes the app screen.
  useSheetLayer('drawer', open && searching, endSearch);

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
      {/* The home wallpaper, blurred, under a milky tint (iPhone's App Library). Hot or on Battery saver: no live blur,
          a plain tinted sheet instead, which is real work saved for the phone. */}
      <BlurView
        blurTarget={blurTarget}
        blurMethod={glass ? 'dimezisBlurViewSdk31Plus' : 'none'}
        intensity={80}
        tint={light ? 'light' : 'dark'}
        style={[
          styles.fill,
          { backgroundColor: glass ? (light ? 'rgba(255,255,255,0.4)' : 'rgba(18,18,26,0.55)') : md.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
        ]}
      >
        <SafeAreaView style={styles.fill}>
          <View style={styles.handleArea}>
            <View style={[styles.handle, { backgroundColor: theme.colors.textMuted }]} />
          </View>
          {settings.clockMode === 'everywhere' && (
            <View pointerEvents="none">
              <Clock />
            </View>
          )}
          {available && (
            <View style={styles.chips} accessibilityRole="tablist">
              {(['groups', 'all'] as const).map((style) => {
                const on = settings.drawerStyle === style;
                const label = style === 'groups' ? 'App Library' : 'All apps';
                return (
                  <Pressable
                    key={style}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={label}
                    hitSlop={hitSlopFor(32)}
                    onPress={() => {
                      if (on) return;
                      haptic('select');
                      update({ drawerStyle: style });
                    }}
                    style={[styles.chip, on ? { backgroundColor: md.primary } : { borderColor: ink.a(0.3), borderWidth: 1 }]}
                  >
                    <Text style={[styles.chipText, { color: on ? md.onPrimary : ink.text }]}>{label}</Text>
                  </Pressable>
                );
              })}
              <Pressable style={styles.chipsGap} onPress={lockTap} disabled={!lockTap} accessible={false} />
            </View>
          )}
          {available && grouped && (
            <Pressable
              accessibilityRole="search"
              accessibilityLabel="Search apps"
              onPress={() => setSearching(true)}
              style={[styles.libSearch, { backgroundColor: light ? 'rgba(255,255,255,0.6)' : ink.a(0.1) }]}
            >
              <Ionicons name="search" size={16} color={theme.colors.textMuted} />
              <Text style={[styles.libSearchText, { color: theme.colors.textMuted }]}>App Library</Text>
            </Pressable>
          )}
          {available && alphaMode && !trimmed && sections.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.categoryBar}
              contentContainerStyle={styles.categoryRow}
              accessibilityRole="tablist"
            >
              {[{ id: null as string | null, name: 'All', color: md.primary }, ...sections.map((g) => ({ id: g.group.id as string | null, name: g.group.name, color: g.group.color }))].map((c) => {
                const on = category === c.id;
                return (
                  <Pressable
                    key={c.id ?? 'all'}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={c.name}
                    hitSlop={hitSlopFor(34)}
                    onPress={() => {
                      if (on) return;
                      haptic('select');
                      setCategory(c.id);
                    }}
                    style={[styles.categoryChip, on ? { backgroundColor: md.primary } : { borderColor: ink.a(0.3), borderWidth: 1 }]}
                  >
                    <Text style={[styles.chipText, { color: on ? md.onPrimary : ink.text }]}>{c.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
          {available ? (
            <View style={styles.fill} {...topGesture.handlers}>
              <FlatList<ListItem>
                ref={(list) => {
                  listRef.current = list as FlatList<ListItem> | null;
                  topGesture.setList(list as FlatList<ListItem> | null);
                }}
                key={`${settings.columns}-${grouped}-${alphaMode}` /* numColumns can't change on the fly */}
                scrollEnabled={!atTop}
                data={(grouped ? sections : alpha ?? listed) as ListItem[]}
                numColumns={grouped ? 2 : alphaMode ? 1 : settings.columns}
                keyExtractor={(a) => ('group' in a ? a.group.id : 'letter' in a ? `#${a.letter}` : a.packageName)}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                onScrollEndDrag={(e) => onScrollSettled(e.nativeEvent.contentOffset.y)}
                onMomentumScrollEnd={(e) => onScrollSettled(e.nativeEvent.contentOffset.y)}
                renderItem={({ item }) =>
                  'letter' in item ? (
                    <Text style={[styles.letterHead, { color: md.primary, height: HEAD_H, lineHeight: HEAD_H }]}>{item.letter}</Text>
                  ) : 'group' in item ? (
                    <GroupTile
                      section={item}
                      width={groupWidth}
                      textColor={theme.colors.text}
                      onOpenGroup={() => setOpenGroup(item.group.id)}
                      onOpened={close}
                    />
                  ) : alphaMode ? (
                    <View style={[styles.alphaRow, { height: ROW_H }]}>
                      <InstalledAppIcon app={item} showLabel={false} width={46} tileSize={40} onOpened={close} />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={item.label}
                        onPress={() => {
                          openApp(item.packageName);
                          close();
                        }}
                        style={[styles.alphaName, { height: ROW_H }]}
                      >
                        <Text style={[styles.alphaText, { color: theme.colors.text }]} numberOfLines={1}>
                          {item.label}
                        </Text>
                      </Pressable>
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
                    <EmptyState
                      icon="search"
                      title={`No apps match “${trimmed}”`}
                      body="Check the spelling, or search the web below."
                      color={theme.colors.text}
                      mutedColor={theme.colors.textMuted}
                    />
                  ) : undefined
                }
                ListFooterComponentStyle={styles.footerGrow}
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
                  ) : (
                    <Pressable style={styles.footerGap} onPress={lockTap} disabled={!lockTap} accessible={false} />
                  )
                }
                contentContainerStyle={[styles.list, { paddingHorizontal: grouped ? 12 : alphaMode ? 16 : spacing.pad, paddingRight: alpha ? 30 : undefined, flexGrow: 1 }]}
              />
              {alpha && letters.length > 1 && (
                <View
                  style={styles.index}
                  onLayout={(e) => setIndexHeight(e.nativeEvent.layout.height)}
                  onStartShouldSetResponder={() => true}
                  onMoveShouldSetResponder={() => true}
                  onResponderGrant={(e) => jumpTo(e.nativeEvent.locationY)}
                  onResponderMove={(e) => jumpTo(e.nativeEvent.locationY)}
                  accessible={false}
                >
                  {letters.map((l) => (
                    <Text key={l.letter} style={[styles.indexLetter, { color: md.primary }]}>
                      {l.letter}
                    </Text>
                  ))}
                </View>
              )}
            </View>
          ) : (
            <Text style={[styles.empty, { color: theme.colors.textMuted }]}>
              The app list is available in the Android build of the launcher.
            </Text>
          )}
          {available &&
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
            ) : grouped ? null : (
              <SearchPill onPress={() => setSearching(true)} />
            ))}
          {shownGroup && (
            <Modal visible transparent animationType="fade" onRequestClose={() => setOpenGroup(null)} statusBarTranslucent>
              <Pressable style={styles.groupScrim} onPress={() => setOpenGroup(null)} accessibilityLabel="Close">
                <Pressable
                  style={[
                    styles.groupSheet,
                    { backgroundColor: ink.card, borderColor: tint(shownGroup.group.color, 0.5) },
                  ]}
                >
                  <View style={styles.groupSheetHead}>
                    <View style={[styles.groupBadge, { backgroundColor: shownGroup.group.color }]}>
                      <Ionicons name={shownGroup.group.icon} size={16} color={ink.text} />
                    </View>
                    <Text style={[styles.groupName, { color: ink.text }]}>{shownGroup.group.name}</Text>
                    <Text style={[styles.groupCount, { color: shownGroup.group.color }]}>{shownGroup.apps.length}</Text>
                  </View>
                  <ScrollView contentContainerStyle={styles.groupApps}>
                    {shownGroup.apps.map((a) => (
                      <View key={a.packageName} style={{ width: '25%', marginBottom: spacing.gap }}>
                        <InstalledAppIcon
                          app={a}
                          width="100%"
                          labelLines={2}
                          onOpened={() => {
                            setOpenGroup(null);
                            close();
                          }}
                        />
                      </View>
                    ))}
                  </ScrollView>
                </Pressable>
              </Pressable>
            </Modal>
          )}
        </SafeAreaView>
      </BlurView>
    </Animated.View>
    </ThemeProvider>
  );
}

const styles = themed(() => ({
  fill: { flex: 1 },
  handleArea: { alignItems: 'center', paddingTop: 8 },
  handle: { width: 40, height: 4, borderRadius: 2, opacity: 0.6 },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, paddingTop: 6, paddingBottom: 10 },
  chipsGap: { flex: 1, height: 32 },
  footerGrow: { flexGrow: 1 },
  footerGap: { flex: 1, minHeight: 64 },
  chip: { height: 32, paddingHorizontal: 16, borderRadius: 16, justifyContent: 'center' },
  categoryBar: { flexGrow: 0, marginBottom: 4 },
  categoryRow: { gap: 8, paddingHorizontal: 16, paddingVertical: 4 },
  categoryChip: { height: 34, paddingHorizontal: 16, borderRadius: 17, justifyContent: 'center' },
  chipText: { fontSize: 12.5, fontWeight: '600' },
  bar: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8 },
  search: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 46 },
  searchIcon: { marginRight: 8 },
  input: { flex: 1, fontSize: 16, paddingVertical: 0 },
  list: { paddingBottom: 24 },
  libCard: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', gap: 8, padding: 10, borderWidth: 1, borderRadius: 26 },
  libMini: { alignItems: 'center', justifyContent: 'center' },
  libMiniGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center', justifyContent: 'center' },
  libName: { textAlign: 'center', fontSize: 12, fontWeight: '600', marginTop: 6, paddingHorizontal: 4 },
  libSearch: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 40, marginHorizontal: 18, marginBottom: 8, paddingHorizontal: 14, borderRadius: 20 },
  libSearchText: { fontSize: 14 },
  letterHead: { fontSize: 13, fontWeight: '700', paddingLeft: 4 },
  alphaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  alphaName: { flex: 1, justifyContent: 'center' },
  alphaText: { fontSize: 15 },
  index: { position: 'absolute', right: 2, top: 8, bottom: 80, width: 24, alignItems: 'center', justifyContent: 'space-between' },
  indexLetter: { fontSize: 9, fontWeight: '700', lineHeight: 11 },
  groupScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 14 },
  groupSheet: { maxHeight: '75%', borderRadius: 28, borderWidth: 1, padding: 14 },
  groupSheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4, paddingBottom: 12 },
  groupBadge: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  groupName: { flex: 1, fontSize: 15, fontWeight: '700' },
  groupCount: { fontSize: 15, fontWeight: '700' },
  groupApps: { flexDirection: 'row', flexWrap: 'wrap' },
  empty: { textAlign: 'center', marginTop: 32, paddingHorizontal: 32, fontSize: 15 },
  webSearch: { marginHorizontal: 12, marginTop: 8, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 16 },
  webSearchText: { fontSize: 15, fontWeight: '600' },
}));
