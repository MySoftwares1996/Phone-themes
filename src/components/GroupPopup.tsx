import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { AppGroup } from '../appGroups';
import { radius, space, type } from '../design/tokens';
import { Text } from '../design/systemFont';
import { ink } from '../pixel/md';
import { useLightScheme } from '../pixel/scheme';
import { ICON_DP } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { InstalledAppIcon } from './InstalledAppIcon';

const COLUMNS = 3;

/**
 * An opened App Library group, like an iPhone folder: its name and a box of its apps over the faded library. A tap
 * outside the box closes it. `onScrolled` tells the drawer whether the box is at its top, where a swipe down is the
 * drawer's own.
 */
export function GroupPopup({ group, onClose, onOpened, onScrolled }: { group: AppGroup; onClose: () => void; onOpened: () => void; onScrolled: (y: number) => void }) {
  const light = useLightScheme();
  const { width, height } = useWindowDimensions();
  const { settings } = useLauncherSettings();
  const color = light ? ink.text : '#FFFFFF';
  const tile = Math.min(ICON_DP[settings.iconSize], Math.floor((width - space.xl * 2) / COLUMNS) - space.lg);
  return (
    <View style={styles.fill}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="All groups"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, { backgroundColor: light ? 'rgba(255,255,255,0.35)' : 'rgba(8,8,16,0.35)' }]}
      />
      <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color }]}>
        {group.name}
      </Text>
      <View style={[styles.box, { maxHeight: height * 0.6, backgroundColor: light ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.18)' }]}>
        <ScrollView
          contentContainerStyle={styles.grid}
          keyboardShouldPersistTaps="handled"
          onScrollEndDrag={(e) => onScrolled(e.nativeEvent.contentOffset.y)}
          onMomentumScrollEnd={(e) => onScrolled(e.nativeEvent.contentOffset.y)}
        >
          {group.apps.map((app) => (
            <View key={app.packageName} style={styles.item}>
              <InstalledAppIcon app={app} width="100%" tileSize={tile} onOpened={onOpened} />
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: space.lg },
  title: { ...type.title, textAlign: 'center', marginBottom: space.md },
  box: { borderRadius: radius.large, overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: space.lg, paddingHorizontal: space.sm },
  item: { width: `${100 / COLUMNS}%`, paddingVertical: space.sm },
});
