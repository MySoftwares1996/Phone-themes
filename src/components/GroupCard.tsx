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

/** How big the icons of a box are, so that they fill it: one, two corner to corner, or two by two. */
export function iconSide(count: number, inner: number) {
  if (count === 1) return inner;
  if (count === 2) return Math.round(inner * 0.6);
  return Math.floor((inner - GAP) / 2);
}

/** One of the four small icons in a full box: only a picture, the tap belongs to the cluster. */
function MiniIcon({ packageName, size }: { packageName: string; size: number }) {
  const corner = CORNER[useLauncherSettings().settings.iconShape];
  const uri = useAppIcon(packageName, corner);
  const resting = useResting(packageName);
  if (!uri) return <View style={[styles.mini, { width: size, height: size }]} />;
  return (
    <View style={resting && styles.resting}>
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
  a.group.apps.length === b.group.apps.length &&
  a.group.apps.every((app, i) => app === b.group.apps[i]);

/**
 * One App Library box, iPhone style: up to four big icons that open their app, filling the box. With more apps than
 * that, three big ones and a cluster of small ones that opens the whole group; so does the group's name.
 */
export const GroupCard = memo(function GroupCard({ group, onOpenGroup, onOpened }: Props) {
  const open = () => onOpenGroup(group.name);
  const window = useWindowDimensions();
  // Half the list's width, less the cell's own padding; measured once it is laid out.
  const [cell, setCell] = useState((window.width - appGrid.pad * 2) / 2);
  const side = Math.min(MAX_SIDE, Math.floor(cell - space.sm * 2));
  const count = group.apps.length;
  const more = count > 4;
  const big = group.apps.slice(0, more ? 3 : 4);
  const size = iconSide(count, side - PAD * 2);
  const mini = Math.floor((size - MINI_GAP) / 2);
  const inner = count > 2 ? size * 2 + GAP : side - PAD * 2;
  const icon = (app: AppGroup['apps'][number]) => (
    <InstalledAppIcon app={app} showLabel={false} width={size} tileSize={size} onOpened={onOpened} />
  );
  return (
    <View style={styles.cell} onLayout={(e) => setCell(e.nativeEvent.layout.width)}>
      <View style={[styles.card, { width: side, height: side }]}>
        <View style={[styles.grid, { width: inner, height: inner }]}>
          {big.map((app, i) => (
            // Two apps sit in opposite corners; more follow each other, a third one in the middle of its row.
            <View key={app.packageName} style={count === 2 && [styles.corner, i === 0 ? styles.first : styles.second]}>
              {icon(app)}
            </View>
          ))}
          {more && (
            <Pressable accessibilityRole="button" accessibilityLabel={`All of ${group.title ?? group.name}`} onPress={open} style={[styles.cluster, { width: mini * 2 + MINI_GAP, height: mini * 2 + MINI_GAP }]}>
              {group.apps.slice(3, 7).map((app) => (
                <MiniIcon key={app.packageName} packageName={app.packageName} size={mini} />
              ))}
            </Pressable>
          )}
        </View>
      </View>
      <Pressable accessibilityRole="button" onPress={open} style={styles.nameArea}>
        <Text numberOfLines={1} style={styles.name}>
          {group.title ?? group.name}
        </Text>
      </Pressable>
    </View>
  );
}, same);

const styles = StyleSheet.create({
  cell: { width: '50%', alignItems: 'center', paddingHorizontal: space.sm, paddingBottom: space.sm },
  card: { alignItems: 'center', justifyContent: 'center', borderRadius: 30, backgroundColor: 'rgba(255,255,255,0.16)' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignContent: 'center', gap: GAP },
  corner: { position: 'absolute' },
  first: { left: 0, top: 0 },
  second: { right: 0, bottom: 0 },
  cluster: { flexDirection: 'row', flexWrap: 'wrap', gap: MINI_GAP },
  mini: { borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.12)' },
  resting: { opacity: 0.4 },
  nameArea: { alignSelf: 'stretch', minHeight: 32, justifyContent: 'center' },
  name: { ...type.label, color: '#FFFFFF', textAlign: 'center' },
});
