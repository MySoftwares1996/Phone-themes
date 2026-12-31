import { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SoftPressable } from '../design/SoftPressable';
import { Text, TextInput } from '../design/systemFont';
import { noted } from '../support/errorLog';
import { keyOf, nameOf } from './logic';
import { Native, onBack, type Who } from './native';
import { Face, Glass, Icon } from './parts';
import { useColors } from './theme';

const typed = (text: string) => (/^[+\d][\d ()*#-]{2,}$/.test(text.trim()) ? text.trim() : null);

/** Whom to write to: a tap on somebody opens the chat; with the group sign, several are chosen first. */
export function NewMessage({ active, onOpen, onClose }: { active: boolean; onOpen: (who: Who[]) => void; onClose: () => void }) {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  const [people, setPeople] = useState<Who[]>([]);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<Who[] | null>(null);
  useEffect(() => void Native.people().then(setPeople, noted('Messages: contacts')), []);
  useEffect(() => {
    if (!active) return;
    const sub = onBack(() => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [active, onClose]);

  const shown = useMemo(() => {
    const low = query.trim().toLowerCase();
    const digits = query.replace(/\D/g, '');
    const list = low ? people.filter((p) => p.name?.toLowerCase().includes(low) || (digits.length > 1 && keyOf(p.number).includes(digits))) : people;
    // Those whose name begins with it stand first.
    const sorted = low ? [...list].sort((a, b) => Number(!a.name?.toLowerCase().startsWith(low)) - Number(!b.name?.toLowerCase().startsWith(low))) : list;
    const number = typed(query);
    return number && !sorted.some((p) => keyOf(p.number) === keyOf(number)) ? [{ number, name: null, photo: null, star: false }, ...sorted] : sorted;
  }, [people, query]);

  const pick = (who: Who) => {
    if (!group) return onOpen([who]);
    setGroup(group.some((g) => g.number === who.number) ? group.filter((g) => g.number !== who.number) : [...group, who]);
    setQuery('');
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <View style={[styles.top, { paddingTop: top + 4 }]}>
        <Glass icon="close" label="Close" onPress={onClose} />
        <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: '600', color: c.ink }}>{group ? 'New group' : 'New message'}</Text>
        {group?.length ? <Glass label="Write to them" words="Next" color={c.blue} onPress={() => onOpen(group)} /> : <Glass icon="people-outline" label={group ? 'One person only' : 'Write to several'} color={group ? c.blue : undefined} onPress={() => setGroup(group ? null : [])} />}
      </View>
      <View style={[styles.to, { backgroundColor: c.card, boxShadow: c.lift }]}>
        <Text style={{ fontSize: 17, color: c.dim }}>To:</Text>
        {group?.map((g) => (
          <SoftPressable key={g.number} accessibilityRole="button" accessibilityLabel={`${nameOf(g)}, take out`} onPress={() => pick(g)} style={[styles.chip, { backgroundColor: c.tint }]}>
            <Text style={{ fontSize: 15.5, color: c.blue }}>{nameOf(g)}</Text>
          </SoftPressable>
        ))}
        <TextInput accessibilityLabel="Name or number" autoFocus value={query} onChangeText={setQuery} placeholder="Name or number" placeholderTextColor={c.dim} autoCorrect={false} returnKeyType="next" onSubmitEditing={() => shown.length === 1 && pick(shown[0])} selectionColor={c.blue} cursorColor={c.blue} style={{ flex: 1, minWidth: 130, height: 48, fontSize: 17, color: c.ink, paddingVertical: 0 }} />
      </View>
      <FlatList
        data={shown}
        keyExtractor={(p) => p.number}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        ListEmptyComponent={<Text style={{ textAlign: 'center', marginTop: 40, fontSize: 16, color: c.dim }}>{query ? 'Nobody with that name' : 'No contacts'}</Text>}
        renderItem={({ item }) => (
          <SoftPressable accessibilityRole="button" onPress={() => pick(item)} style={[styles.row, { backgroundColor: c.card, boxShadow: c.lift }]}>
            <Face who={[item]} size={42} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 17, color: c.ink }}>{item.name ?? `Write to ${item.number}`}</Text>
              {item.name && <Text style={{ fontSize: 14, color: c.dim }}>{item.number}</Text>}
            </View>
            {group?.some((g) => g.number === item.number) && <Icon name="checkmark-circle" size={24} color={c.blue} />}
          </SoftPressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14 },
  to: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, paddingHorizontal: 16, marginHorizontal: 12, marginTop: 10, marginBottom: 10, borderRadius: 25 },
  chip: { height: 32, borderRadius: 16, paddingHorizontal: 12, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 12, minHeight: 62, marginHorizontal: 12, marginBottom: 7, borderRadius: 24 },
});
