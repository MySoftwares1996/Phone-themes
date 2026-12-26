import Ionicons from '@expo/vector-icons/Ionicons';
import { themed } from '../pixel/md';
import { useState } from 'react';
import { View } from 'react-native';

import { SoftPressable as Pressable } from '../design/SoftPressable';
import { EditBar } from '../components/editParts';
import { Card, Heading, INK } from '../components/help/ui';
import { Text, TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { useInstalledApps } from '../hooks/useInstalledApps';
import { EditGrid } from './EditGrid';
import { local, Note } from './parts';
import type { TileLook } from './TileViews';
import { CONTROLS, searchControls } from './tiles';

/** Take shortcuts off, put others on (apps as well) and change their order. */
export function TileEditor({ tiles, look, onChange, onCancel, onDone }: {
  tiles: string[];
  look: (id: string) => TileLook;
  onChange: (next: string[]) => void;
  onCancel: () => void;
  onDone: () => void;
}) {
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
    </View>
  );

  return (
    <>
      <EditBar onCancel={onCancel} onDone={onDone} />
      {/* Above the grid, so that what is found is not under the keyboard. */}
      <TextInput accessibilityLabel="Search tiles" placeholder="Add shortcuts: search controls and apps" value={query} onChangeText={setQuery} style={local.field} />
      {!q && on.length > 0 && (
        <View style={styles.dark}>
          <EditGrid tiles={on.map(look)} onChange={onChange} />
          <Text style={styles.hint}>Drag to move. Tap − to remove.</Text>
        </View>
      )}
      {!!q && on.length > 0 && (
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

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 50 },
  name: { flex: 1, color: INK, fontSize: 15 },
  dark: { borderRadius: 28, padding: 10, backgroundColor: '#13293C' },
  hint: { color: 'rgba(255,255,255,0.7)', fontSize: 12, textAlign: 'center' },
}));
