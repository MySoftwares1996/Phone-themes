import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ACCENT, Card, Row } from '../components/help/ui';
import { Toggle } from '../components/Toggle';
import { TextInput } from '../design/systemFont';
import { space } from '../design/tokens';
import { searchTiles, TILE_NAMES, type TileId } from './logic';
import { Button, local, Note } from './parts';

/** Choose which tiles show and in what order; the search narrows the list. */
export function TileEditor({ tiles, onChange, onDone }: { tiles: TileId[]; onChange: (tiles: TileId[]) => void; onDone: () => void }) {
  const [query, setQuery] = useState('');
  const found = searchTiles(query);
  // The ones in use first, in their order.
  const listed = [...tiles.filter((t) => found.includes(t)), ...found.filter((t) => !tiles.includes(t))];
  return (
    <>
      <TextInput accessibilityLabel="Search tiles" placeholder="Search tiles" value={query} onChangeText={setQuery} style={local.field} />
      <Card>
        {listed.map((t) => {
          const at = tiles.indexOf(t);
          return (
            <Row
              key={t}
              title={TILE_NAMES[t]}
              right={
                <View style={styles.right}>
                  {at > 0 && !query && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Move ${TILE_NAMES[t]} up`}
                      hitSlop={8}
                      onPress={() => {
                        const next = [...tiles];
                        [next[at - 1], next[at]] = [next[at], next[at - 1]];
                        onChange(next);
                      }}
                    >
                      <Ionicons name="arrow-up" size={20} color={ACCENT} />
                    </Pressable>
                  )}
                  <Toggle label={`Tile ${TILE_NAMES[t]}`} value={at >= 0} onValueChange={(on) => onChange(on ? [...tiles, t] : tiles.filter((x) => x !== t))} />
                </View>
              }
            />
          );
        })}
      </Card>
      {listed.length === 0 && <Note>No tile by that name.</Note>}
      <Button title="Done" onPress={onDone} />
    </>
  );
}

const styles = StyleSheet.create({ right: { flexDirection: 'row', alignItems: 'center', gap: space.md } });
