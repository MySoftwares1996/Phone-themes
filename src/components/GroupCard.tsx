import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../design/systemFont';

import type { AppGroup } from '../appGroups';
import { radius, space, type } from '../design/tokens';
import { ink } from '../pixel/md';
import { useLightScheme } from '../pixel/scheme';
import { InstalledAppIcon } from './InstalledAppIcon';

/** Icons a card shows. With more apps than this, the last place opens the whole group. */
const PLACES = 4;

/** One App Library group: up to four icons that open their app, and the group's name that opens the group. */
export function GroupCard({ group, onOpenGroup, onOpened }: { group: AppGroup; onOpenGroup: () => void; onOpened: () => void }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  const more = group.apps.length > PLACES;
  const shown = group.apps.slice(0, more ? PLACES - 1 : PLACES);
  return (
    <View style={styles.cell}>
      <View style={[styles.card, { backgroundColor: ink.a(0.08) }]}>
        {shown.map((app) => (
          <View key={app.packageName} style={styles.place}>
            <InstalledAppIcon app={app} showLabel={false} width="100%" tileSize={48} onOpened={onOpened} />
          </View>
        ))}
        {more && (
          <Pressable accessibilityRole="button" accessibilityLabel={`All of ${group.name}`} onPress={onOpenGroup} style={styles.place}>
            <Text style={[styles.more, { color: ink.text }]}>+{group.apps.length - shown.length}</Text>
          </Pressable>
        )}
      </View>
      <Pressable accessibilityRole="button" onPress={onOpenGroup} style={styles.nameArea}>
        <Text numberOfLines={1} style={[styles.name, { color: ink.text }]}>
          {group.name}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: { width: '50%', paddingHorizontal: space.xs, paddingBottom: space.sm },
  card: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: radius.large, padding: space.sm, minHeight: 136 },
  place: { width: '50%', height: 60, alignItems: 'center', justifyContent: 'center' },
  more: { ...type.item },
  nameArea: { minHeight: 32, justifyContent: 'center' },
  name: { ...type.label, textAlign: 'center' },
});
