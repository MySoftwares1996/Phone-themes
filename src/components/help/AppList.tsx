import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState, type ReactNode } from 'react';
import { FlatList, Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { InstalledApp } from '../../../modules/launcher-kit';
import { SOFT_SCROLL } from '../../design/softScroll';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text, TextInput } from '../../design/systemFont';
import { space } from '../../design/tokens';
import { useInstalledApps } from '../../hooks/useInstalledApps';
import { themed } from '../../pixel/md';
import { CORNER } from '../../settings/homeOptions';
import { useAppIcon } from '../InstalledAppIcon';
import { ACCENT, CARD, DIM, INK, LINE } from './ui';

export function SearchBox({ value, onChange, label, autoFocus }: { value: string; onChange: (v: string) => void; label: string; autoFocus?: boolean }) {
  return (
    <View style={styles.box}>
      <Ionicons name="search" size={19} color={DIM} />
      <TextInput
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={DIM}
        value={value}
        onChangeText={onChange}
        autoCorrect={false}
        autoFocus={autoFocus}
        returnKeyType="search"
        style={styles.input}
      />
      {!!value && (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={12} onPress={() => onChange('')}>
          <Ionicons name="close-circle" size={19} color={DIM} />
        </Pressable>
      )}
    </View>
  );
}

export function SmallIcon({ packageName }: { packageName: string }) {
  const icon = useAppIcon(packageName, CORNER.rounded);
  return icon ? <Image source={{ uri: icon }} style={styles.icon} /> : <View style={styles.icon} />;
}

function AppRow({ app, on, ticks, last, first, onPress }: { app: InstalledApp; on: boolean; ticks: boolean; first: boolean; last: boolean; onPress: () => void }) {
  return (
    <View style={[styles.row, first ? styles.top : styles.flatTop, last ? styles.end : styles.flatEnd]}>
      <Pressable
        accessibilityRole={ticks ? 'checkbox' : 'button'}
        accessibilityState={ticks ? { checked: on } : { selected: on }}
        accessibilityLabel={app.label}
        onPress={onPress}
        style={styles.press}
      >
        <SmallIcon packageName={app.packageName} />
        <Text numberOfLines={1} style={styles.name}>{app.label}</Text>
        {ticks ? (
          <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={on ? ACCENT : LINE} />
        ) : (
          on && <Ionicons name="checkmark" size={22} color={ACCENT} />
        )}
      </Pressable>
      {!last && <View style={styles.line} />}
    </View>
  );
}

const keyOf = (a: InstalledApp) => a.packageName;

/**
 * Every app on the phone, as a page of its own: a search box, then the apps. With `ticks` any number can be chosen;
 * without, one. Only the rows in view are drawn, with their icons.
 */
export function AppList({ chosen, onPress, ticks, note, before }: { chosen: readonly string[]; onPress: (packageName: string) => void; ticks?: boolean; note?: string; before?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { apps } = useInstalledApps();
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLowerCase();
  const shown = useMemo(() => apps.filter((a) => a.label.toLowerCase().includes(wanted)), [apps, wanted]);
  return (
    <FlatList
      {...SOFT_SCROLL}
      data={shown}
      extraData={chosen}
      keyExtractor={keyOf}
      initialNumToRender={12}
      maxToRenderPerBatch={8}
      windowSize={7}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.list}
      contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      ListHeaderComponent={
        <View style={styles.header}>
          <SearchBox value={query} onChange={setQuery} label="Find an app" />
          {!!note && <Text style={styles.note}>{note}</Text>}
          {!wanted && before}
        </View>
      }
      ListEmptyComponent={<Text style={styles.note}>No app by that name.</Text>}
      renderItem={({ item, index }) => (
        <AppRow app={item} on={chosen.includes(item.packageName)} ticks={!!ticks} first={index === 0} last={index === shown.length - 1} onPress={() => onPress(item.packageName)} />
      )}
    />
  );
}

const styles = themed(() => ({
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: CARD, borderRadius: 28, minHeight: 56, paddingHorizontal: 20, boxShadow: '0px 10px 34px rgba(60,40,70,0.05)' },
  input: { flex: 1, color: INK, fontSize: 17, paddingVertical: 11 },
  list: { flex: 1, paddingHorizontal: space.lg },
  header: { gap: space.lg, paddingTop: space.sm, paddingBottom: space.lg },
  note: { color: DIM, fontSize: 13.5, lineHeight: 19, marginHorizontal: space.lg, marginTop: -space.xs },
  row: { backgroundColor: CARD, paddingHorizontal: space.lg },
  top: { borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  end: { borderBottomLeftRadius: 26, borderBottomRightRadius: 26 },
  flatTop: { borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  flatEnd: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  press: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58 },
  icon: { width: 36, height: 36 },
  name: { flex: 1, color: INK, fontSize: 17, fontWeight: '500' },
  line: { height: 1, marginLeft: 50, marginRight: -space.lg, backgroundColor: LINE },
}));
