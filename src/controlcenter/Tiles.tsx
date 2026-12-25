import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import { ACCENT, Card, Heading, INK } from '../components/help/ui';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { useInstalledApps } from '../hooks/useInstalledApps';
import { Button, local, Note } from './parts';
import { CONTROLS, moveUp, searchControls } from './tiles';

/** Take shortcuts off, put others on (apps as well) and change their order. */
export function TileEditor({ tiles, onChange, onDone }: { tiles: string[]; onChange: (next: string[]) => void; onDone: () => void }) {
  const [query, setQuery] = useState('');
  const { apps } = useInstalledApps();
  const q = query.trim().toLowerCase();
  const name = (id: string) => CONTROLS.find((c) => c.id === id)?.name ?? apps.find((a) => `app:${a.packageName}` === id)?.label ?? 'App';
  const on = tiles.filter((id) => !q || name(id).toLowerCase().includes(q));
  const off = [
    ...searchControls(query).map((c) => c.id),
    ...apps.filter((a) => (q ? a.label.toLowerCase().includes(q) : false)).map((a) => `app:${a.packageName}`),
  ].filter((id) => !tiles.includes(id));

  const row = (id: string, added: boolean) => (
    <View key={id} style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${added ? 'Remove' : 'Add'} ${name(id)}`}
        hitSlop={8}
        onPress={() => onChange(added ? tiles.filter((t) => t !== id) : [...tiles, id])}
      >
        <Ionicons name={added ? 'remove-circle' : 'add-circle'} size={26} color={added ? '#D13438' : '#1E8E3E'} />
      </Pressable>
      <Text style={styles.name}>{name(id)}</Text>
      {added && !q && tiles.indexOf(id) > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Move ${name(id)} up`} hitSlop={8} onPress={() => onChange(moveUp(tiles, id))}>
          <Ionicons name="arrow-up" size={22} color={ACCENT} />
        </Pressable>
      )}
    </View>
  );

  return (
    <>
      <TextInput accessibilityLabel="Search tiles" placeholder="Search controls and apps" value={query} onChangeText={setQuery} style={local.field} />
      <Button title="Done" onPress={onDone} />
      {on.length > 0 && (
        <>
          <Heading>On your Control Center</Heading>
          <Card>{on.map((id) => row(id, true))}</Card>
        </>
      )}
      {off.length > 0 && (
        <>
          <Heading>Add</Heading>
          <Card>{off.map((id) => row(id, false))}</Card>
        </>
      )}
      {on.length + off.length === 0 && <Note>Nothing by that name.</Note>}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 50 },
  name: { flex: 1, color: INK, fontSize: 15 },
});
