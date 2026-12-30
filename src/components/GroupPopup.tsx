import { use, useState } from 'react';
import { Animated, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Arrival } from '../controlcenter/Arrives';
import { fingerAway } from '../design/lastTouch';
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
 * An opened App Library group, like an iPhone folder: its name and a box of its apps over the faded library. It grows out
 * of the group that was touched, and goes back into it. A tap outside the box closes it. `onScrolled` tells the drawer whether the box is at its top, where a swipe down is the
 * drawer's own.
 */
export function GroupPopup({
  group,
  onClose,
  onOpened,
  onScrolled,
  inset,
  shade,
}: {
  group: AppGroup;
  onClose: () => void;
  onOpened: () => void;
  onScrolled: (y: number) => void;
  /** Room for the clock and the gesture bar, where the drawer reaches them. */
  inset?: { top: number; bottom: number };
  /** Over a light page, which is darkened for it. */
  shade?: boolean;
}) {
  const { width } = useWindowDimensions();
  const { settings, update } = useLauncherSettings();
  const columns = settings.groupColumns;
  const tile = Math.min(ICON_DP[settings.iconSize], Math.floor((width - space.xl * 2) / columns) - space.lg);
  const title = group.title ?? group.name;
  const named = group.title !== undefined && !group.locked;
  // Where its group is; the same place on the way back.
  const [away] = useState(fingerAway);
  const come = use(Arrival);
  const to = (parts: number[], values: number[]) => come?.interpolate({ inputRange: parts, outputRange: values, extrapolate: 'clamp' });
  const grows = come && {
    opacity: to([0, 0.35], [0, 1]),
    transform: [{ translateX: to([0, 1], [away.x * 0.85, 0])! }, { translateY: to([0, 1], [away.y * 0.85, 0])! }, { scale: to([0, 0.88, 1], [0.32, 1.012, 1])! }],
  };
  return (
    <View style={[styles.fill, inset && { paddingTop: inset.top + space.lg, paddingBottom: inset.bottom + space.lg }]}>
      {/* Over the search field and the clock as well: their edge would show. */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.above, shade ? styles.shade : styles.scrim, come && { opacity: come }]} />
      <Pressable accessibilityRole="button" accessibilityLabel="All groups" onPress={onClose} style={[StyleSheet.absoluteFill, styles.above]} />
      <Animated.View style={[styles.hold, grows]} pointerEvents="box-none">
      {/* Suggestions and Recently Added fill themselves: they keep their names. */}
      <Pressable
        disabled={!named}
        accessibilityRole="header"
        accessibilityLabel={named ? `Rename ${title}` : title}
        onPress={() => showRename(group.name)}
      >
        <Text numberOfLines={1} style={styles.title}>
          {named ? `${title} ✎` : title}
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
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: space.lg, paddingVertical: space.lg },
  hold: { flexShrink: 1 },
  // Dark whatever the phone's theme: the app names are white.
  above: { top: -240 },
  scrim: { backgroundColor: 'rgba(8,8,16,0.28)' },
  shade: { backgroundColor: 'rgba(8,8,16,0.8)' },
  title: { ...type.title, color: '#FFFFFF', textAlign: 'center', marginBottom: space.md },
  // As tall as its apps need, up to the screen; only then does it scroll.
  box: { flexShrink: 1, borderRadius: radius.large, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.17)', boxShadow: 'inset 0px 2px 3px -1.5px rgba(255,255,255,0.31), 0px 22px 60px rgba(0,0,0,0.2)' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: space.lg, paddingHorizontal: space.sm },
  item: { paddingVertical: space.sm },
  choices: { flexDirection: 'row', justifyContent: 'center', gap: space.sm, marginTop: space.md },
  choice: { minHeight: 46, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.16)' },
  chosen: { backgroundColor: '#FFFFFF' },
  choiceText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  chosenText: { color: '#111111' },
});
