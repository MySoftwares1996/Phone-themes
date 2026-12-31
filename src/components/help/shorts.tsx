import { useState } from 'react';
import { ToastAndroid, View } from 'react-native';

import { Text, TextInput } from '../../design/systemFont';
import { FULL_MAX, readShorts, saveShorts, SHORT_MAX, shortWord } from '../../keyboard';
import { themed } from '../../pixel/md';
import { Go } from './Go';
import { useClosePage } from './nav';
import { Card, DIM, Footer, INK, Row, TINTS } from './ui';

/** Settings → Keyboard → Short words. */
export function ShortWords() {
  return (
    <>
      <Card icons>
        {readShorts().map((s, i) => (
          <Go key={s.short} page="short" at={i + 1} title={s.short} subtitle={s.full.length > 70 ? `${s.full.slice(0, 70)}…` : s.full} icon="text" tint={TINTS.blue} />
        ))}
        <Go page="short" title="New short word" icon="add" tint={TINTS.green} />
      </Card>
      <Footer>For your address, e-mail or UPI ID. Type the short word and the full one stands over the keys. A space writes it too.</Footer>
    </>
  );
}

/** One of them; `at` 0 is a new one. */
export function ShortWord({ at }: { at: number }) {
  const close = useClosePage();
  const [all] = useState(readShorts);
  const was = all[at - 1];
  const [short, setShort] = useState(was?.short ?? '');
  const [full, setFull] = useState(was?.full ?? '');
  const ready = !!short && !!full.trim();
  const save = () => {
    const next = { short: short.toLowerCase(), full: full.trim() };
    if (all.some((s) => s !== was && s.short === next.short)) return ToastAndroid.show(`“${next.short}” is there already.`, ToastAndroid.SHORT);
    saveShorts(was ? all.map((s) => (s === was ? next : s)) : [...all, next]);
    close();
  };
  return (
    <>
      <Card>
        <View style={local.row}>
          <Text style={local.label}>You type</Text>
          <TextInput
            accessibilityLabel="Short word"
            placeholder="adr"
            placeholderTextColor={DIM}
            value={short}
            onChangeText={(v) => setShort(shortWord(v))}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={SHORT_MAX}
            style={local.field}
          />
        </View>
        <View style={local.row}>
          <Text style={local.label}>You get</Text>
          <TextInput accessibilityLabel="Full words" placeholder="Flat 402, Station Road …" placeholderTextColor={DIM} value={full} onChangeText={setFull} multiline maxLength={FULL_MAX} style={local.field} />
        </View>
      </Card>
      <Card>
        <Row title={ready ? 'Save' : 'Fill in both to save'} onPress={ready ? save : undefined} />
        {was && (
          <Row
            title="Remove"
            danger
            onPress={() => {
              saveShorts(all.filter((s) => s !== was));
              close();
            }}
          />
        )}
      </Card>
      <Footer>Pick a word you never write by itself. Back right after it brings the short word again.</Footer>
    </>
  );
}

const local = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 56 },
  label: { width: 86, color: DIM, fontSize: 16, paddingTop: 17 },
  field: { flex: 1, color: INK, fontSize: 17, paddingVertical: 14 },
}));
