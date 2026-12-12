import * as IntentLauncher from 'expo-intent-launcher';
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
  type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LauncherKit, type InstalledApp } from '../../modules/launcher-kit';
import { buildGroups, tint, useAppGroupChoices, type GroupSection } from '../appGroups';
import type { SheetController } from '../hooks/useHomeSheets';
import { ICON_SPACING, useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { Clock } from './Clock';
import { Glass } from './Glass';
import { InstalledAppIcon, openApp } from './InstalledAppIcon';
import { SearchPill } from './SearchPill';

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

export function AppDrawer({
  open,
  controller,
  blurTarget,
  apps,
  available,
  focusSearch = false,
  onClose,
}: Props) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const [query, setQuery] = useState('');
  /** The search field is up (otherwise only the small Search capsule shows at the bottom). */
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);
  const cellWidth = `${100 / settings.columns}%` as const;
  const spacing = ICON_SPACING[settings.iconSpacing];

  const results = useMemo(() => filterApps(apps, query), [apps, query]);

  // "All apps" (A–Z) or "Groups" (by what the apps are for, each with its own colour).
  const choices = useAppGroupChoices();
  const [mode, setMode] = useState<'all' | 'groups'>(() => (LauncherKit?.getSetting('drawerMode') === 'groups' ? 'groups' : 'all'));
  const pickMode = (m: 'all' | 'groups') => {
    setMode(m);
    LauncherKit?.setSetting('drawerMode', m);
  };
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const sections = useMemo(() => buildGroups(apps, choices), [apps, choices]);
  const grouped = mode === 'groups' && !query.trim();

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
    IntentLauncher.startActivityAsync('android.intent.action.WEB_SEARCH', { extra: { query: trimmed } }).catch(() => {
      Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(trimmed)}`).catch(() => {});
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
    <Animated.View
      style={[StyleSheet.absoluteFill, { transform: [{ translateY: controller.translateY }] }]}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      {...controller.sheetHandlers}
    >
      <BlurView
        blurTarget={blurTarget}
        blurMethod="dimezisBlurViewSdk31Plus"
        intensity={90}
        tint="dark"
        style={styles.fill}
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
          {available && (
            <View style={styles.modeRow}>
              {(['all', 'groups'] as const).map((m) => (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  accessibilityState={{ selected: mode === m }}
                  onPress={() => pickMode(m)}
                  style={[styles.modeChip, mode === m && styles.modeChipOn]}
                >
                  <Ionicons name={m === 'all' ? 'apps' : 'albums'} size={15} color={mode === m ? '#0B1020' : theme.colors.text} />
                  <Text style={[styles.modeText, { color: mode === m ? '#0B1020' : theme.colors.text }]}>
                    {m === 'all' ? 'All apps' : 'Groups'}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          {available ? (
            <View style={styles.fill} {...topGesture.handlers}>
              <FlatList<ListItem>
                ref={(list) => topGesture.setList(list as FlatList<ListItem> | null)}
                key={`${settings.columns}-${grouped}` /* numColumns can't change on the fly */}
                scrollEnabled={!atTop}
                data={(grouped ? sections : results) as ListItem[]}
                numColumns={grouped ? 1 : settings.columns}
                keyExtractor={(a) => ('group' in a ? a.group.id : a.packageName)}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                onScrollEndDrag={(e) => onScrollSettled(e.nativeEvent.contentOffset.y)}
                onMomentumScrollEnd={(e) => onScrollSettled(e.nativeEvent.contentOffset.y)}
                renderItem={({ item }) =>
                  'group' in item ? (
                    <View style={[styles.groupCard, { backgroundColor: tint(item.group.color, 0.16), borderColor: tint(item.group.color, 0.5) }]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${item.group.name}, ${item.apps.length} apps`}
                        onPress={() => setFolded((f) => ({ ...f, [item.group.id]: !f[item.group.id] }))}
                        style={styles.groupHead}
                      >
                        <View style={[styles.groupBadge, { backgroundColor: item.group.color }]}>
                          <Ionicons name={item.group.icon} size={16} color="#FFFFFF" />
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
                contentContainerStyle={[styles.list, { paddingHorizontal: spacing.pad }]}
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
                <Glass radius={23} style={styles.search}>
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
      </BlurView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  handleArea: { alignItems: 'center', paddingTop: 8 },
  handle: { width: 40, height: 4, borderRadius: 2, opacity: 0.6 },
  bar: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8 },
  search: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 46 },
  searchIcon: { marginRight: 8 },
  input: { flex: 1, fontSize: 16, paddingVertical: 0 },
  list: { paddingBottom: 24 },
  modeRow: { flexDirection: 'row', alignSelf: 'center', gap: 8, paddingTop: 22, paddingBottom: 8 },
  modeChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.14)' },
  modeChipOn: { backgroundColor: 'rgba(255,255,255,0.92)' },
  modeText: { fontSize: 14, fontWeight: '600' },
  groupCard: { borderWidth: 1, borderRadius: 24, marginBottom: 12, paddingTop: 6, paddingBottom: 4, overflow: 'hidden' },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  groupBadge: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  groupName: { flex: 1, fontSize: 17, fontWeight: '700' },
  groupCount: { fontSize: 15, fontWeight: '700' },
  groupApps: { flexDirection: 'row', flexWrap: 'wrap' },
  empty: { textAlign: 'center', marginTop: 32, paddingHorizontal: 32, fontSize: 15 },
  webSearch: { marginHorizontal: 12, marginTop: 8, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 16 },
  webSearchText: { fontSize: 15, fontWeight: '600' },
});
