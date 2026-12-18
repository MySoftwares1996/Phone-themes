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
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { launchIntent } from '../launch';
import { haptic } from '../haptics';
import { useDoubleTapLock } from '../doubleTapLock';
import type { InstalledApp } from '../../modules/launcher-kit';
import { buildGroups, tint, useAppGroupChoices, type GroupSection } from '../appGroups';
import type { SheetController } from '../hooks/useHomeSheets';
import { usePowerSave } from '../hooks/powerSave';
import { ICON_SPACING, useLauncherSettings } from '../settings/LauncherSettings';
import { md, ink, themed } from '../pixel/md';
import { ThemeProvider, useTheme } from '../theme/ThemeContext';
import { useLightScheme } from '../pixel/scheme';
import { Clock } from './Clock';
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
type ListItem = InstalledApp | GroupSection;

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

/** One App Library group: its name and count, and its first four apps. Tap the card for all of them. */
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
  const tile = Math.min(60, Math.floor((width - 12 - 28 - 10) / 2));
  return (
    <View style={{ width, padding: 6 }}>
      <View style={[styles.groupCard, { backgroundColor: tint(group.color, 0.16), borderColor: tint(group.color, 0.5) }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${group.name}, ${apps.length} apps. Show all`}
          onPress={onOpenGroup}
          style={styles.groupHead}
        >
          <Text style={[styles.groupName, { color: textColor }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {group.name}
          </Text>
          <Text style={[styles.groupCount, { color: group.color }]}>{apps.length}</Text>
        </Pressable>
        <View style={styles.groupMini}>
          {apps.slice(0, 4).map((a) => (
            <View key={a.packageName} style={{ width: tile, height: tile, margin: 3 }}>
              <InstalledAppIcon app={a} showLabel={false} width={tile} tileSize={tile} onOpened={onOpened} />
            </View>
          ))}
        </View>
        {apps.length > 4 && (
          <Pressable onPress={onOpenGroup} accessibilityLabel={`${apps.length - 4} more in ${group.name}`} style={styles.groupMore}>
            <Text style={[styles.groupMoreText, { color: group.color }]}>+{apps.length - 4} more</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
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
  const sections = useMemo(() => buildGroups(apps, choices), [apps, choices]);
  const grouped = settings.drawerStyle === 'groups' && !query.trim();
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

  const close = () => {
    setQuery('');
    setSearching(false);
    onClose();
  };

  // Clear the search when the drawer has been swiped away.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setQuery('');
      setSearching(false);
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
        blurMethod="none"
        intensity={90}
        tint="dark"
        // The drawer is a solid sheet in the wallpaper's colours with rounded top corners.
        style={[styles.fill, saving && styles.frosted, { backgroundColor: md.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' }]}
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
          {available ? (
            <View style={styles.fill} {...topGesture.handlers}>
              <FlatList<ListItem>
                ref={(list) => topGesture.setList(list as FlatList<ListItem> | null)}
                key={`${settings.columns}-${grouped}` /* numColumns can't change on the fly */}
                scrollEnabled={!atTop}
                data={(grouped ? sections : results) as ListItem[]}
                numColumns={grouped ? 2 : settings.columns}
                keyExtractor={(a) => ('group' in a ? a.group.id : a.packageName)}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                onScrollEndDrag={(e) => onScrollSettled(e.nativeEvent.contentOffset.y)}
                onMomentumScrollEnd={(e) => onScrollSettled(e.nativeEvent.contentOffset.y)}
                renderItem={({ item }) =>
                  'group' in item ? (
                    <GroupTile
                      section={item}
                      width={groupWidth}
                      textColor={theme.colors.text}
                      onOpenGroup={() => setOpenGroup(item.group.id)}
                      onOpened={close}
                    />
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
                contentContainerStyle={[styles.list, { paddingHorizontal: grouped ? 12 : spacing.pad, flexGrow: 1 }]}
              />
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
            ) : (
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
  frosted: { backgroundColor: 'rgba(14,18,30,0.9)' },
  handleArea: { alignItems: 'center', paddingTop: 8 },
  handle: { width: 40, height: 4, borderRadius: 2, opacity: 0.6 },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, paddingTop: 6, paddingBottom: 10 },
  chipsGap: { flex: 1, height: 28 },
  footerGrow: { flexGrow: 1 },
  footerGap: { flex: 1, minHeight: 64 },
  chip: { height: 28, paddingHorizontal: 14, borderRadius: 14, justifyContent: 'center' },
  chipText: { fontSize: 12.5, fontWeight: '600' },
  bar: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8 },
  search: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 46 },
  searchIcon: { marginRight: 8 },
  input: { flex: 1, fontSize: 16, paddingVertical: 0 },
  list: { paddingBottom: 24 },
  groupCard: { borderWidth: 1, borderRadius: 24, paddingTop: 4, paddingBottom: 8, overflow: 'hidden', minHeight: 168 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  groupMini: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8 },
  groupMore: { paddingHorizontal: 14, paddingTop: 2 },
  groupMoreText: { fontSize: 12, fontWeight: '700' },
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
