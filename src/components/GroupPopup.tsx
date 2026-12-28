import { Appear } from '../design/Appear';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import type { AppGroup } from '../appGroups';
import { showRename } from '../appMenu';
import { radius, space, type } from '../design/tokens';
import { Text } from '../design/systemFont';
import { GROUP_COLUMNS, ICON_DP } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { InstalledAppIcon } from './InstalledAppIcon';

/**
 * An opened App Library group, like an iPhone folder: its name and a box of its apps over the faded library. A tap
 * outside the box closes it. `onScrolled` tells the drawer whether the box is at its top, where a swipe down is the
 * drawer's own.
 */
export function GroupPopup({
  group,
  onClose,
  onOpened,
  onScrolled,
  inset,
}: {
  group: AppGroup;
  onClose: () => void;
  onOpened: () => void;
  onScrolled: (y: number) => void;
  /** Room for the clock and the gesture bar, where the drawer reaches them. */
  inset?: { top: number; bottom: number };
}) {
  const { width } = useWindowDimensions();
  const { settings, update } = useLauncherSettings();
  const columns = settings.groupColumns;
  const tile = Math.min(ICON_DP[settings.iconSize], Math.floor((width - space.xl * 2) / columns) - space.lg);
  return (
    <Appear style={[styles.fill, inset && { paddingTop: inset.top + space.lg, paddingBottom: inset.bottom + space.lg }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="All groups"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, styles.scrim]}
      />
      {/* Suggestions and Recently Added fill themselves: they keep their names. */}
      <Pressable
        disabled={group.title === undefined}
        accessibilityRole="header"
        accessibilityLabel={group.title === undefined ? group.name : `Rename ${group.title}`}
        onPress={() => showRename(group.name)}
      >
        <Text numberOfLines={1} style={styles.title}>
          {group.title === undefined ? group.name : `${group.title} ✎`}
        </Text>
      </Pressable>
      <View style={styles.box}>
        <ScrollView {...SOFT_SCROLL}
          contentContainerStyle={styles.grid}
          keyboardShouldPersistTaps="handled"
          onScrollEndDrag={(e) => onScrolled(e.nativeEvent.contentOffset.y)}
          onMomentumScrollEnd={(e) => onScrolled(e.nativeEvent.contentOffset.y)}
        >
          {group.apps.map((app) => (
            <View key={app.packageName} style={[styles.item, { width: `${100 / columns}%` }]}>
              <InstalledAppIcon app={app} width="100%" tileSize={tile} onOpened={onOpened} />
            </View>
          ))}
        </ScrollView>
      </View>
      {/* One choice for every group. */}
      <View style={styles.choices}>
        {GROUP_COLUMNS.map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={`${n} apps in a row`}
            accessibilityState={{ selected: n === columns }}
            onPress={() => update({ groupColumns: n })}
            style={[styles.choice, n === columns && styles.chosen]}
          >
            <Text style={[styles.choiceText, n === columns && styles.chosenText]}>{n} in a row</Text>
          </Pressable>
        ))}
      </View>
    </Appear>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: space.lg, paddingVertical: space.lg },
  // Dark whatever the phone's theme: the app names are white.
  scrim: { backgroundColor: 'rgba(8,8,16,0.55)' },
  title: { ...type.title, color: '#FFFFFF', textAlign: 'center', marginBottom: space.md },
  // As tall as its apps need, up to the screen; only then does it scroll.
  box: { flexShrink: 1, borderRadius: radius.large, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.16)' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: space.lg, paddingHorizontal: space.sm },
  item: { paddingVertical: space.sm },
  choices: { flexDirection: 'row', justifyContent: 'center', gap: space.sm, marginTop: space.md },
  choice: { minHeight: 36, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.16)' },
  chosen: { backgroundColor: '#FFFFFF' },
  choiceText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  chosenText: { color: '#111111' },
});
