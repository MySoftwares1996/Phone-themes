import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { InstalledApp } from '../../modules/launcher-kit';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { useTheme } from '../theme/ThemeContext';
import { useAppMenu } from './AppMenu';
import { shownStyle } from './GlowIcon';
import { InstalledAppIcon, openApp, useAppIcon } from './InstalledAppIcon';

/** One tile of the App Library: a category (or Suggestions) and its apps. */
export type LibraryFolder = { libraryId: string; name: string; color: string; apps: InstalledApp[] };

/** An app's icon at any size, without a label or a tap of its own (the folder tile handles the tap). */
function MiniIcon({ app, size }: { app: InstalledApp; size: number }) {
  const theme = useTheme();
  const { settings } = useLauncherSettings();
  const style = shownStyle(settings.iconStyle);
  const cornerRatio = theme.radius.icon / 56;
  const icon = useAppIcon(app.packageName, style, theme.colors.iconForeground, cornerRatio);
  // Glass and tinted icons are a symbol on a tile: give the small ones the same soft tile.
  const onTile = style !== 'colorful' && style !== 'original';
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size * cornerRatio, alignItems: 'center', justifyContent: 'center' },
        onTile && { backgroundColor: style === 'tinted' ? theme.colors.iconBackground : 'rgba(255,255,255,0.16)' },
      ]}
    >
      {icon ? (
        <Image source={{ uri: icon }} style={{ width: size * (onTile ? 0.86 : 1), height: size * (onTile ? 0.86 : 1) }} />
      ) : null}
    </View>
  );
}

const ALL_BORDER = 1.5;

/**
 * A category tile, as in the iPhone's App Library: three big icons that open their app straight away, and a
 * corner of four small ones that opens the whole category. Four apps or fewer are all big.
 */
export function LibraryTile({
  folder,
  size,
  onOpened,
  onOpenFolder,
  count,
}: {
  folder: LibraryFolder;
  size: number;
  onOpened: () => void;
  onOpenFolder: (folder: LibraryFolder) => void;
  /** A count in the corner (the All apps tile). */
  count?: number;
}) {
  const theme = useTheme();
  const pad = size * 0.1;
  const gap = size * 0.08;
  // The border sits inside the tile: take both sides off, plus a pixel of slack, so the second icon never
  // wraps onto its own row (the All apps tile's thicker 1.5 dp border used to push every icon into one column).
  const border = count != null ? ALL_BORDER : StyleSheet.hairlineWidth;
  const big = Math.floor((size - pad * 2 - gap - border * 2 - 1) / 2);
  const allBig = folder.apps.length <= 4;
  const bigApps = folder.apps.slice(0, allBig ? 4 : 3);
  const minis = allBig ? [] : folder.apps.slice(3, 7);
  const miniGap = big * 0.1;
  const mini = (big - miniGap) / 2;
  return (
    <View style={{ width: size, alignItems: 'center' }}>
      <View
        style={[
          styles.tile,
          { width: size, height: size, borderRadius: size * 0.22, padding: pad, gap, alignContent: 'flex-start' },
          count != null && styles.tileAll,
          { overflow: 'hidden' },
        ]}
      >
        {bigApps.map((a) => (
          <View key={a.packageName} style={{ width: big, height: big }}>
            <InstalledAppIcon app={a} showLabel={false} width={big} tileSize={big} onOpened={onOpened} />
          </View>
        ))}
        {minis.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Show all ${folder.apps.length} apps in ${folder.name}`}
            onPress={() => onOpenFolder(folder)}
            hitSlop={4}
            style={({ pressed }) => [styles.minis, { width: big, height: big, gap: miniGap }, pressed && styles.pressed]}
          >
            {minis.map((a) => (
              <MiniIcon key={a.packageName} app={a} size={mini} />
            ))}
          </Pressable>
        )}
        {count != null && (
          <View pointerEvents="none" style={styles.count}>
            <Text style={styles.countText}>{count}</Text>
          </View>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${folder.name}, ${folder.apps.length} apps`}
        onPress={() => onOpenFolder(folder)}
        hitSlop={6}
      >
        <Text numberOfLines={1} style={[styles.tileName, { color: theme.colors.text, maxWidth: size }]}>
          {folder.name}
        </Text>
      </Pressable>
    </View>
  );
}

/** A category opened from its tile: every app in it, in a large frosted folder. Tap outside or Back to close. */
export function LibraryFolderView({
  folder,
  onClose,
  onOpened,
}: {
  folder: LibraryFolder;
  onClose: () => void;
  onOpened: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [enter] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 4 }).start();
    // Added after the drawer's own handler, so Back closes this folder first.
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [enter, onClose]);
  const panelW = width - 32;
  const cell = Math.floor((panelW - 26) / 4);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.folderLayer, { opacity: enter }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={`Close ${folder.name}`} />
      <View pointerEvents="box-none" style={[styles.folderBody, { paddingTop: insets.top + 56 }]}>
        <Text style={styles.folderTitle} numberOfLines={1}>
          {folder.name}
        </Text>
        <Animated.View
          style={[
            styles.folderPanel,
            { width: panelW, maxHeight: height - insets.top - insets.bottom - 170 },
            { transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] },
          ]}
        >
          <ScrollView contentContainerStyle={styles.folderGrid} showsVerticalScrollIndicator={false}>
            {folder.apps.map((a) => (
              <View key={a.packageName} style={{ width: cell, marginBottom: 14 }}>
                <InstalledAppIcon app={a} width="100%" tileSize={Math.min(58, cell * 0.72)} onOpened={onOpened} />
              </View>
            ))}
          </ScrollView>
        </Animated.View>
        <Text style={styles.folderHint}>Tap outside to close</Text>
      </View>
    </Animated.View>
  );
}

const HEADER_H = 30;
const ROW_H = 56;
type Row = { kind: 'letter'; letter: string } | { kind: 'app'; app: InstalledApp };

/** The first letter an app is filed under: A–Z, or # for everything else. */
function letterOf(label: string) {
  const c = label.trim().charAt(0).toUpperCase();
  return c >= 'A' && c <= 'Z' ? c : '#';
}

/**
 * Search in the App Library: every app A–Z with letter headings and an index down the side to jump; typing
 * narrows it to the matches (best first, no headings).
 */
export function LibraryList({
  apps,
  filtered,
  onOpened,
  onScrollY,
}: {
  /** Every app, by name. */
  apps: InstalledApp[];
  /** The matches while typing; null when the search is empty. */
  filtered: InstalledApp[] | null;
  onOpened: () => void;
  onScrollY?: (y: number) => void;
}) {
  const theme = useTheme();
  const openMenu = useAppMenu();
  const list = useRef<FlatList<Row>>(null);
  const { rows, offsets } = useMemo(() => {
    if (filtered) return { rows: filtered.map((app): Row => ({ kind: 'app', app })), offsets: new Map<string, number>() };
    const sorted = [...apps].sort((a, b) => {
      const la = letterOf(a.label);
      const lb = letterOf(b.label);
      // "#" goes last, as on the iPhone.
      if (la !== lb) return la === '#' ? 1 : lb === '#' ? -1 : la.localeCompare(lb);
      return a.label.localeCompare(b.label);
    });
    const out: Row[] = [];
    const at = new Map<string, number>();
    let y = 0;
    let last = '';
    for (const app of sorted) {
      const l = letterOf(app.label);
      if (l !== last) {
        at.set(l, y);
        out.push({ kind: 'letter', letter: l });
        y += HEADER_H;
        last = l;
      }
      out.push({ kind: 'app', app });
      y += ROW_H;
    }
    return { rows: out, offsets: at };
  }, [apps, filtered]);

  return (
    <View style={styles.fill}>
      <FlatList<Row>
        ref={list}
        data={rows}
        keyExtractor={(r) => (r.kind === 'letter' ? `#${r.letter}` : r.app.packageName)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={(e) => onScrollY?.(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={64}
        contentContainerStyle={[styles.listContent, !filtered && { paddingRight: 34 }]}
        renderItem={({ item }) =>
          item.kind === 'letter' ? (
            <Text style={[styles.letter, { color: theme.colors.textMuted }]}>{item.letter}</Text>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.app.label}
              onPress={() => {
                openApp(item.app.packageName);
                onOpened();
              }}
              onLongPress={() => openMenu(item.app)}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <MiniIcon app={item.app} size={40} />
              <Text numberOfLines={1} style={[styles.rowText, { color: theme.colors.text }]}>
                {item.app.label}
              </Text>
            </Pressable>
          )
        }
      />
      {!filtered && offsets.size > 1 && (
        <View style={styles.index} pointerEvents="box-none">
          {[...offsets.keys()].map((l) => (
            <Pressable
              key={l}
              accessibilityRole="button"
              accessibilityLabel={`Jump to ${l}`}
              hitSlop={{ left: 14, right: 8 }}
              onPress={() => list.current?.scrollToOffset({ offset: offsets.get(l) ?? 0, animated: false })}
            >
              <Text style={styles.indexText}>{l}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tile: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.24)',
  },
  tileAll: { backgroundColor: 'rgba(10,132,255,0.2)', borderColor: 'rgba(100,168,255,0.75)', borderWidth: ALL_BORDER },
  count: { position: 'absolute', top: 6, right: 6, minWidth: 26, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: '#0A84FF', alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  minis: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center' },
  tileName: { fontSize: 12.5, fontWeight: '500', marginTop: 6, textAlign: 'center' },
  pressed: { opacity: 0.7, transform: [{ scale: 0.94 }] },
  folderLayer: { backgroundColor: 'rgba(6,10,18,0.72)' },
  folderBody: { flex: 1, alignItems: 'center' },
  folderTitle: { color: '#FFFFFF', fontSize: 30, fontWeight: '700', marginBottom: 18, paddingHorizontal: 24 },
  folderPanel: {
    borderRadius: 36,
    backgroundColor: 'rgba(40,46,62,0.95)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.28)',
    overflow: 'hidden',
  },
  folderGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 22, paddingBottom: 8 },
  folderHint: { color: 'rgba(255,255,255,0.6)', fontSize: 13, marginTop: 16 },
  listContent: { paddingLeft: 20, paddingRight: 20, paddingBottom: 24 },
  letter: { height: HEADER_H, fontSize: 13, fontWeight: '700', paddingTop: 10 },
  row: {
    height: ROW_H,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  rowPressed: { opacity: 0.6 },
  rowText: { flex: 1, fontSize: 16 },
  index: { position: 'absolute', right: 4, top: 8, bottom: 8, justifyContent: 'center', alignItems: 'center', gap: 1 },
  indexText: { color: '#64A8FF', fontSize: 10.5, fontWeight: '700', paddingHorizontal: 4, lineHeight: 14 },
});
