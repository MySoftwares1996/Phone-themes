import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ACCENT, Card, FILL, INK } from '../components/help/ui';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { useInstalledApps } from '../hooks/useInstalledApps';
import { Button, local, Note } from './parts';
import { CONTROLS, moveUp, place, searchControls, sizeOf, type Size } from './tiles';

const SIZES: [Size, string][] = [['large', 'Large'], ['small', 'Small'], ['off', 'Off']];

type Lists = { large: string[]; small: string[] };

/** Add, remove, resize and move tiles; the search also finds apps to add as tiles. */
export function TileEditor({ large, small, onChange, onDone }: Lists & { onChange: (next: Lists) => void; onDone: () => void }) {
  const [query, setQuery] = useState('');
  const { apps } = useInstalledApps();
  const q = query.trim().toLowerCase();
  const appName = (id: string) => apps.find((a) => `app:${a.packageName}` === id)?.label ?? 'App';
  const name = (id: string) => CONTROLS.find((c) => c.id === id)?.name ?? appName(id);
  const found = [
    ...searchControls(query).map((c) => c.id),
    ...apps.filter((a) => (q ? a.label.toLowerCase().includes(q) : false)).map((a) => `app:${a.packageName}`),
  ];
  // The ones in use first, in their order; an app already added shows even without a search.
  const used = [...large, ...small].filter((id) => !q || name(id).toLowerCase().includes(q) || found.includes(id));
  const listed = [...used, ...found.filter((id) => !used.includes(id))];

  return (
    <>
      <TextInput accessibilityLabel="Search tiles" placeholder="Search controls and apps" value={query} onChangeText={setQuery} style={local.field} />
      <Card>
        {listed.map((id) => {
          const size = sizeOf(large, small, id);
          const list = size === 'large' ? large : small;
          return (
            <View key={id} style={local.block}>
              <Text style={local.text}>{name(id)}</Text>
              <View style={styles.row}>
                {SIZES.map(([value, label]) => (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityLabel={`${name(id)}: ${label}`}
                    accessibilityState={{ selected: size === value }}
                    onPress={() => onChange(place(large, small, id, value))}
                    style={[styles.size, size === value && styles.sizeOn]}
                  >
                    <Text style={[styles.sizeText, size === value && styles.sizeTextOn]}>{label}</Text>
                  </Pressable>
                ))}
                {size !== 'off' && !q && list.indexOf(id) > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${name(id)} up`}
                    hitSlop={8}
                    onPress={() => onChange(size === 'large' ? { large: moveUp(large, id), small } : { large, small: moveUp(small, id) })}
                  >
                    <Ionicons name="arrow-up" size={22} color={ACCENT} />
                  </Pressable>
                )}
              </View>
            </View>
          );
        })}
      </Card>
      {listed.length === 0 && <Note>Nothing by that name.</Note>}
      <Button title="Done" onPress={onDone} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  size: { minHeight: 40, justifyContent: 'center', paddingHorizontal: space.lg, borderRadius: 20, backgroundColor: FILL },
  sizeOn: { backgroundColor: ACCENT },
  sizeText: { color: INK, fontSize: 13, fontWeight: '600' },
  sizeTextOn: { color: '#FFFFFF' },
});
