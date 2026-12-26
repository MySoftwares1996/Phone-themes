import { useState } from 'react';
import { themed } from '../../pixel/md';
import { View, type KeyboardTypeOptions } from 'react-native';

import { allowCalls, loadEmergency, saveEmergency, useCallPermission, type Emergency } from '../../emergency';
import { TextInput } from '../../design/systemFont';
import { space } from '../../design/tokens';
import { Toggle } from '../Toggle';
import { Card, DIM, FILL, INK, Row, TINTS } from './ui';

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
    saveEmergency(next);
    setCard(next);
  };
  const { allowed, look } = useCallPermission();
  const turn = (on: boolean) => {
    change({ on });
    // Allowed now, while the phone is unlocked: a helper cannot be asked for it on the lock screen.
    if (on) allowCalls().then(look);
  };

  return (
    <Card>
      <Row
        title="Emergency card"
        subtitle="On the lock screen. Anyone holding the phone can read it and call that number."
        icon="medkit"
        tint={TINTS.orange}
        right={<Toggle label="Emergency card" value={card.on} onValueChange={turn} />}
      />
      {card.on && !allowed && (
        <Row
          title="Allow phone calls"
          subtitle="Without it, nobody can call your contact from the lock screen"
          icon="alert"
          tint={TINTS.orange}
          onPress={() => allowCalls({ orSettings: true }).then(look)}
          chevron
        />
      )}
      {card.on && (
        <View style={local.fields}>
          {FIELDS.map((f) => (
            <TextInput
              key={f.key}
              accessibilityLabel={f.label}
              placeholder={f.label}
              placeholderTextColor={DIM}
              value={card[f.key]}
              onChangeText={(v) => change({ [f.key]: v })}
              keyboardType={f.keyboard}
              maxLength={f.max}
              style={local.field}
            />
          ))}
        </View>
      )}
    </Card>
  );
}

const local = themed(() => ({
  fields: { gap: space.sm, paddingVertical: space.md },
  field: { minHeight: 44, borderRadius: 12, paddingHorizontal: space.md, backgroundColor: FILL, color: INK, fontSize: 16 },
}));
