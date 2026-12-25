import { StyleSheet, View } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import type { AppGroup } from '../appGroups';
import { radius, space, type } from '../design/tokens';
import { Text } from '../design/systemFont';
import { CORNER } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { useResting } from '../rest';
import { IconImage, InstalledAppIcon, useAppIcon } from './InstalledAppIcon';

const BIG = 52;
const SMALL = 24;

/** One of the four small icons in a full box: only a picture, the tap belongs to the cluster. */
function MiniIcon({ packageName }: { packageName: string }) {
  const corner = CORNER[useLauncherSettings().settings.iconShape];
  const uri = useAppIcon(packageName, corner);
  const resting = useResting(packageName);
  if (!uri) return <View style={styles.mini} />;
  return (
    <View style={resting && styles.resting}>
      <IconImage uri={uri} size={SMALL} corner={corner} />
    </View>
  );
}

/**
 * One App Library box, iPhone style: up to four big icons that open their app. With more apps than that, three
 * big ones and a cluster of small ones that opens the whole group; so does the group's name.
 */
export function GroupCard({ group, onOpenGroup, onOpened }: { group: AppGroup; onOpenGroup: () => void; onOpened: () => void }) {
  const more = group.apps.length > 4;
  const big = group.apps.slice(0, more ? 3 : 4);
  return (
    <View style={styles.cell}>
      <View style={styles.card}>
        <View style={styles.grid}>
          {big.map((app) => (
            <InstalledAppIcon key={app.packageName} app={app} showLabel={false} width={BIG} tileSize={BIG} onOpened={onOpened} />
          ))}
          {more && (
            <Pressable accessibilityRole="button" accessibilityLabel={`All of ${group.title ?? group.name}`} onPress={onOpenGroup} style={styles.cluster}>
              {group.apps.slice(3, 7).map((app) => (
                <MiniIcon key={app.packageName} packageName={app.packageName} />
              ))}
            </Pressable>
          )}
        </View>
      </View>
      <Pressable accessibilityRole="button" onPress={onOpenGroup} style={styles.nameArea}>
        <Text numberOfLines={1} style={styles.name}>
          {group.title ?? group.name}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { width: '50%', paddingHorizontal: space.sm, paddingBottom: space.sm },
  card: { alignItems: 'center', borderRadius: radius.large, paddingVertical: space.lg, backgroundColor: 'rgba(255,255,255,0.18)' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', width: BIG * 2 + space.md, height: BIG * 2 + space.md, gap: space.md },
  cluster: { width: BIG, height: BIG, flexDirection: 'row', flexWrap: 'wrap', gap: BIG - SMALL * 2 },
  mini: { width: SMALL, height: SMALL, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.12)' },
  resting: { opacity: 0.4 },
  nameArea: { minHeight: 32, justifyContent: 'center' },
  name: { ...type.label, color: '#FFFFFF', textAlign: 'center' },
});
