import { useState } from 'react';
import { View, type KeyboardTypeOptions } from 'react-native';

import { Text, TextInput } from '../../design/systemFont';
import { allowCalls, loadEmergency, useCallPermission, type Emergency } from '../../emergency';
import { themed } from '../../pixel/md';
import { setKept } from '../../settings/kept';
import { OneMoreStep } from './service';
import { Card, DIM, Footer, INK, SwitchRow, TINTS } from './ui';

const FIELDS: { key: 'name' | 'blood' | 'contact' | 'phone'; label: string; keyboard?: KeyboardTypeOptions; max: number }[] = [
  { key: 'name', label: 'Your name', max: 40 },
  { key: 'blood', label: 'Blood group', max: 12 },
  { key: 'contact', label: 'Who to call', max: 40 },
  { key: 'phone', label: 'Their number', keyboard: 'phone-pad', max: 20 },
];

/** Settings → Lock screen → Emergency card: what the lock screen may show to whoever finds the phone. */
export function EmergencySettings() {
  const [card, setCard] = useState(loadEmergency);
  const change = (patch: Partial<Emergency>) => {
    const next = { ...card, ...patch };
    setKept('emergencyCard', JSON.stringify(next));
    setCard(next);
  };
  const { allowed, look } = useCallPermission();
  return (
    <>
      <Card icons>
        <SwitchRow
          title="Emergency card"
          subtitle="Shown on the lock screen"
          icon="medkit"
          tint={TINTS.red}
          value={card.on}
          onValueChange={(on) => {
            change({ on });
            // Allowed now, while the phone is unlocked: a helper cannot be asked for it on the lock screen.
            if (on) allowCalls().then(look);
          }}
        />
        {card.on && !allowed && <OneMoreStep subtitle="Tap to allow phone calls, or nobody can call your contact" onPress={() => allowCalls({ orSettings: true }).then(look)} />}
      </Card>
      {card.on && (
        <Card>
          {FIELDS.map((f) => (
            <View key={f.key} style={local.row}>
              <Text style={local.label}>{f.label}</Text>
              <TextInput
                accessibilityLabel={f.label}
                placeholder="Tap to type"
                placeholderTextColor={DIM}
                value={card[f.key]}
                onChangeText={(v) => change({ [f.key]: v })}
                keyboardType={f.keyboard}
                maxLength={f.max}
                style={local.field}
              />
            </View>
          ))}
        </Card>
      )}
      <Footer>Anyone holding your phone can read it and call that number.</Footer>
    </>
  );
}

const local = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  label: { width: 118, color: DIM, fontSize: 16 },
  field: { flex: 1, color: INK, fontSize: 17, paddingVertical: 14 },
}));
