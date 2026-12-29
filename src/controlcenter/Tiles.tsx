import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';

import { SearchBox, SmallIcon } from '../components/help/AppList';
import { Card, Divider, Footer, Heading, Row } from '../components/help/ui';
import { FoldingRows } from '../design/Folding';
import { Text } from '../design/systemFont';
import { useGrowing } from '../hooks/useGrowing';
import { useInstalledApps } from '../hooks/useInstalledApps';
import { themed } from '../pixel/md';
import { EditGrid } from './EditGrid';
import type { TileLook } from './TileViews';
import { CONTROLS, searchControls } from './tiles';

/** Take buttons off, put others on (apps as well) and change their order. Each change counts at once. */
export function TileEditor({ tiles, look, onChange }: { tiles: string[]; look: (id: string) => TileLook; onChange: (next: string[]) => void }) {
  const [query, setQuery] = useState('');
  const { apps } = useInstalledApps();
  const q = query.trim().toLowerCase();
  const control = (id: string) => CONTROLS.find((c) => c.id === id);
  const name = (id: string) => control(id)?.name ?? apps.find((a) => `app:${a.packageName}` === id)?.label ?? 'App';
  const on = tiles.filter((id) => !q || name(id).toLowerCase().includes(q));
  const off = [
    ...searchControls(query).map((c) => c.id),
    ...apps.filter((a) => (q ? a.label.toLowerCase().includes(q) : false)).map((a) => `app:${a.packageName}`),
  ].filter((id) => !tiles.includes(id));
  const count = useGrowing(off.length, 12);

  const row = (id: string, added: boolean) => {
    const c = control(id);
    return (
      <Row
        key={id}
        title={name(id)}
        label={`${added ? 'Remove' : 'Add'} ${name(id)}`}
        icon={c?.icon}
        tint={c?.color}
        left={c ? undefined : <SmallIcon packageName={id.slice(4)} />}
        right={<Ionicons name={added ? 'remove-circle' : 'add-circle'} size={27} color={added ? '#FF3B30' : '#30B352'} />}
        onPress={() => onChange(added ? tiles.filter((t) => t !== id) : [...tiles, id])}
      />
    );
  };

  return (
    <>
      {/* Above the grid, so that what is found is not under the keyboard. */}
      <SearchBox value={query} onChange={setQuery} label="Find a control or an app" />
      {!q && on.length > 0 && (
        <View style={styles.dark}>
          <EditGrid tiles={on.map(look)} onChange={onChange} />
          <Text style={styles.hint}>Touch and hold to move. Tap − to remove.</Text>
        </View>
      )}
      {!!q && on.length > 0 && <Heading>On your Control Center</Heading>}
      {!!q && on.length > 0 && <Card icons>{on.map((id) => row(id, true))}</Card>}
      {off.length > 0 && <Heading>Tap to add</Heading>}
      {/* What is tapped folds up here while it appears in the grid above, and the other way round. */}
      {off.length > 0 && (
        <Card icons>
          <FoldingRows
            rows={off.slice(0, count).map((id, i) => ({
              key: id,
              node: (
                <>
                  {i > 0 && <Divider inset />}
                  {row(id, false)}
                </>
              ),
            }))}
          />
        </Card>
      )}
      {on.length + off.length === 0 && <Footer>Nothing by that name.</Footer>}
    </>
  );
}

const styles = themed(() => ({
  dark: { borderRadius: 26, padding: 10, backgroundColor: '#13293C' },
  hint: { color: 'rgba(255,255,255,0.75)', fontSize: 13.5, textAlign: 'center', marginTop: 4, marginBottom: 6 },
}));
