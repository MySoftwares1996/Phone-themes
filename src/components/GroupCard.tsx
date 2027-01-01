import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import type { AppGroup } from '../appGroups';
import { appGrid, space, type } from '../design/tokens';
import { Text } from '../design/systemFont';
import { CORNER } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { useResting } from '../rest';
import { IconImage, InstalledAppIcon, useAppIcon } from './InstalledAppIcon';

/** The room between a box's edge and its icons, and between the icons themselves. */
const PAD = 11;
const GAP = 10;
const MINI_GAP = 5;
/** A box is no wider than this, on a wide or turned screen. */
const MAX_SIDE = 220;

/** How high a box is with its name, in a list this wide. */
export const groupCell = (width: number) => Math.min(MAX_SIDE, (width - appGrid.pad * 2) / 2 - space.sm * 2) + 32 + space.sm;

/** How big the icons of a box are: two by two, the same in every box however few apps it has. */
export const iconSide = (inner: number) => Math.floor((inner - GAP) / 2);

/** One of the four small icons in a full box: only a picture, the tap belongs to the cluster. */
function MiniIcon({ packageName, size }: { packageName: string; size: number }) {
  const corner = CORNER[useLauncherSettings().settings.iconShape];
  const uri = useAppIcon(packageName, corner);
  const resting = useResting(packageName);
  if (!uri) return <View key="empty" style={[styles.mini, { width: size, height: size }]} />;
  return (
    // A view of its own: the empty one's radius is not to be taken off it, forty times as the App Library fills.
    <View key="icon" style={resting && styles.resting}>
      <IconImage uri={uri} size={size} corner={corner} />
    </View>
  );
}

type Props = { group: AppGroup; onOpenGroup: (name: string) => void; onOpened: () => void };

/** The same box with the same apps: the groups are made again each time the App Library is left. */
const same = (a: Props, b: Props) =>
  a.onOpenGroup === b.onOpenGroup &&
  a.onOpened === b.onOpened &&
  a.group.name === b.group.name &&
  a.group.title === b.group.title &&
  a.group.locked === b.group.locked &&
  a.group.apps.length === b.group.apps.length &&
  a.group.apps.every((app, i) => app === b.group.apps[i]);

/**
 * One App Library box, iPhone style: up to four big icons that open their app, from the top left on. With more apps
 * than that, three big ones and a cluster of small ones that opens the whole group; so does the group's name.
 */
export const GroupCard = memo(function GroupCard({ group, onOpenGroup, onOpened }: Props) {
  const open = () => onOpenGroup(group.name);
  const window = useWindowDimensions();
  // Half the list's width, less the cell's own padding; measured once it is laid out.
  const [cell, setCell] = useState((window.width - appGrid.pad * 2) / 2);
  const side = Math.min(MAX_SIDE, Math.floor(cell - space.sm * 2));
  const more = group.apps.length > 4;
  const big = group.apps.slice(0, more ? 3 : 4);
  const size = iconSide(side - PAD * 2);
  const mini = Math.floor((size - MINI_GAP) / 2);
  const inner = size * 2 + GAP;
  const icon = (app: AppGroup['apps'][number]) => (
    <InstalledAppIcon key={app.packageName} app={app} showLabel={false} width={size} tileSize={size} onOpened={onOpened} />
  );
  return (
    <View style={styles.cell} onLayout={(e) => setCell(e.nativeEvent.layout.width)}>
      {group.locked ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Unlock your hidden apps" onPress={open} style={[styles.card, { width: side, height: side }]}>
          <Ionicons name="lock-closed" size={size * 0.62} color="rgba(255,255,255,0.8)" />
        </Pressable>
      ) : (
        <View style={[styles.card, { width: side, height: side }]}>
          <View style={[styles.grid, { width: inner, height: inner }]}>
            {big.map(icon)}
            {more && (
              <Pressable accessibilityRole="button" accessibilityLabel={`All of ${group.title ?? group.name}`} onPress={open} style={[styles.cluster, { width: mini * 2 + MINI_GAP, height: mini * 2 + MINI_GAP }]}>
                {group.apps.slice(3, 7).map((app) => (
                  <MiniIcon key={app.packageName} packageName={app.packageName} size={mini} />
                ))}
              </Pressable>
            )}
          </View>
        </View>
      )}
      <Pressable accessibilityRole="button" onPress={open} style={styles.nameArea}>
        <Text numberOfLines={1} style={styles.name}>
          {group.title ?? group.name}
        </Text>
      </Pressable>
    </View>
  );
}, same);

const styles = StyleSheet.create({
  cell: { alignItems: 'center', paddingHorizontal: space.sm, paddingBottom: space.sm },
  card: { alignItems: 'center', justifyContent: 'center', borderRadius: 30, backgroundColor: 'rgba(255,255,255,0.16)' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', gap: GAP },
  cluster: { flexDirection: 'row', flexWrap: 'wrap', gap: MINI_GAP },
  mini: { borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.12)' },
  resting: { opacity: 0.4 },
  nameArea: { alignSelf: 'stretch', minHeight: 32, justifyContent: 'center' },
  name: { ...type.label, color: '#FFFFFF', textAlign: 'center' },
});
