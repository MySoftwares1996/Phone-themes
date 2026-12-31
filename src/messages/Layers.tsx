import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { feel } from '../design/feel';
import { SoftPressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { toast } from '../dialer/toast';
import type { Line } from './logic';
import { Native } from './native';
import { Come, Menu, Over } from './parts';
import { setHeart } from './store';
import { SEND, useColors } from './theme';

export const HEARTS = ['❤️', '👍', '👎', '😂', '‼️', '❓'];
const ROW = 46;

/** A message held: a heart for it over it, what can be done with it under it. */
export function Hold({ line, y, top, heart, onAnswer, onRemind, onDelete, onClose }: { line: Line; y: number; top: number; heart?: string; onAnswer?: () => void; onRemind: () => void; onDelete: () => void; onClose: () => void }) {
  const c = useColors();
  const { height } = useWindowDimensions();
  const rows = onAnswer ? 4 : 3;
  const tall = rows * ROW + 14;
  const copy = Math.min(Math.max(y, top + 74), height - tall - 190);
  const side = line.mine ? { right: 14 } : { left: 14 };
  const from = line.mine ? 'right' : 'left';
  const words = Math.min(4, Math.floor(line.text.length / 28)) * 22;
  return (
    <Over onClose={onClose}>
      <Come from={0} scale={0.4} origin={`bottom ${from}`} style={[styles.hearts, side, { top: copy - 62, backgroundColor: c.pop }]}>
        {HEARTS.map((h) => (
          <SoftPressable key={h} accessibilityRole="button" accessibilityLabel={h} onPress={() => { feel('tap'); setHeart(line.id, h); onClose(); }} style={[styles.one, heart === h && { backgroundColor: c.blue }]}>
            <Text allowFontScaling={false} style={{ fontSize: 26 }}>{h}</Text>
          </SoftPressable>
        ))}
      </Come>
      <View pointerEvents="none" style={[styles.copy, side, { top: copy, backgroundColor: line.mine ? SEND : c.bubble }]}>
        <Text numberOfLines={5} style={{ fontSize: 17, lineHeight: 22, color: line.mine ? '#fff' : c.ink }}>{line.text || 'Picture'}</Text>
      </View>
      <Come from={0} scale={0.5} origin={`top ${from}`} style={[{ position: 'absolute', top: Math.min(height - tall - 24, copy + 50 + words) }, side]}>
        <Menu items={[
          ...(onAnswer ? [{ icon: 'arrow-undo-outline' as const, label: 'Reply', onPress: onAnswer }] : []),
          { icon: 'copy-outline', label: 'Copy', onPress: () => { Native.copy(line.text); toast('Copied'); onClose(); } },
          { icon: 'time-outline', label: 'Remind me', onPress: onRemind },
          { icon: 'trash-outline', label: 'Delete', red: true, onPress: onDelete },
        ]} />
      </Come>
    </Over>
  );
}

/** One that goes out later. */
export function Planned({ onSend, onChange, onDelete, onClose }: { onSend: () => void; onChange: () => void; onDelete: () => void; onClose: () => void }) {
  return (
    <Over dim onClose={onClose}>
      <Come from={40} style={{ position: 'absolute', bottom: 90, right: 14 }}>
        <Menu items={[
          { icon: 'arrow-up-circle-outline', label: 'Send now', onPress: onSend },
          { icon: 'create-outline', label: 'Change', onPress: onChange },
          { icon: 'trash-outline', label: 'Delete', red: true, onPress: onDelete },
        ]} />
      </Come>
    </Over>
  );
}

const styles = StyleSheet.create({
  hearts: { position: 'absolute', height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, boxShadow: '0px 5px 22px rgba(0,0,0,0.18)' },
  one: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  copy: { position: 'absolute', maxWidth: '78%', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 21 },
});
