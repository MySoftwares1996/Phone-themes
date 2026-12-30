import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { ui } from '../../design/controls';
import { Text, TextInput } from '../../design/systemFont';
import { ink } from '../../pixel/md';
import { useNow } from '../../scenery';
import { daysUntil, isoDate, type Countdown, type Repeat } from '../countdown';
import { noteKey, useStored } from '../personalData';
import { Beside, Cap, EditorModal, LOW, MUTED, NARROW, padOf, roomOf, fitsIn, grown, wordsWidth, Shell, scaleOf, styles, type WidgetProps, easy } from './shared';

const EMPTY: Countdown = { title: '', date: '', repeat: 'none' };
const REPEATS: { id: Repeat; label: string }[] = [
  { id: 'none', label: 'Once' },
  { id: 'month', label: 'Every month' },
  { id: 'year', label: 'Every year' },
];

/** A month to pick a day from. */
function Days({ value, onPick }: { value: string; onPick: (date: string) => void }) {
  const [shown, setShown] = useState(() => (value ? new Date(`${value}T12:00:00`) : new Date()));
  const y = shown.getFullYear();
  const m = shown.getMonth();
  const blank = new Date(y, m, 1).getDay();
  const count = new Date(y, m + 1, 0).getDate();
  const arrow = (by: number, icon: 'chevron-back' | 'chevron-forward', label: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setShown(new Date(y, m + by, 1))} style={local.arrow}>
      <Ionicons name={icon} size={20} color={ink.text} />
    </Pressable>
  );
  return (
    <View>
      <View style={local.month}>
        {arrow(-1, 'chevron-back', 'Month before')}
        <Text style={ui.item}>{shown.toLocaleDateString([], { month: 'long', year: 'numeric' })}</Text>
        {arrow(1, 'chevron-forward', 'Month after')}
      </View>
      <View style={local.grid}>
        {Array.from({ length: blank + count }, (_, i) => {
          if (i < blank) return <View key={i} style={local.cell} />;
          const day = i - blank + 1;
          const date = isoDate(y, m, day);
          const on = date === value;
          return (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Day ${day}`} accessibilityState={{ selected: on }} onPress={() => onPick(date)} style={local.cell}>
              <View style={[local.dot, on && local.dotOn]}>
                <Text style={[ui.body, on && local.dayOn]}>{day}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function CountdownWidget({ widget, width, height, editing, onLongPress: onHold }: WidgetProps) {
  const [saved, save] = useStored<Countdown>(noteKey(widget.id), EMPTY);
  const countdown = { ...EMPTY, ...saved };
  const [open, setOpen] = useState(false);
  const now = useNow();
  const s = scaleOf(height);
  const days = countdown.date ? daysUntil(countdown, now) : null;
  const name = countdown.title.trim() || 'the day';
  const line = days === null ? 'Tap to set a date' : days === 0 ? `Today: ${name}` : days > 0 ? `${days === 1 ? 'day' : 'days'} to ${name}` : `${days === -1 ? 'day' : 'days'} since ${name}`;
  const low = height < LOW;
  const narrow = low && width < NARROW;
  // As large as the card and its own digits allow.
  const number = Math.min(32, (height - 10) / 1.19 / grown(), narrow ? ((width - 16) * 32) / wordsWidth(`${Math.abs(days ?? 0)}`, 32, true) : 32);
  const sign = days === null ? <Ionicons name="hourglass" size={26} color="#D9A8FF" /> : <Text style={[styles.bigNumber, styles.bold, { fontSize: number }]}>{Math.abs(days)}</Text>;
  return (
    <>
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={() => setOpen(true)}
        label={days === null ? 'Countdown' : `${days} ${line}`}
        editing={editing}
        style={narrow ? styles.centerBoth : low ? styles.low : styles.between}
      >
        {narrow ? (
          sign
        ) : low ? (
          <Beside sign={sign} text={days === null && !fitsIn(line, width - padOf(width) * 2 - 36) ? 'Set a date' : line} room={roomOf(width, height)} />
        ) : (
          <>
            <Cap text="Countdown" color="#D9A8FF" s={s} icon="hourglass" />
            {days !== null && <Text style={[styles.bigNumber, styles.bold, { fontSize: 34 * s }]}>{Math.abs(days)}</Text>}
            <Text numberOfLines={2} style={[days === null ? { color: MUTED } : styles.title, { fontSize: easy(13 * s) }]}>
              {line}
            </Text>
          </>
        )}
      </Shell>
      <EditorModal visible={open} title="Countdown" onClose={() => setOpen(false)}>
        <TextInput
          accessibilityLabel="Countdown name"
          value={countdown.title}
          onChangeText={(title) => save({ ...countdown, title })}
          maxLength={30}
          placeholder="Name, such as Salary day"
          placeholderTextColor={ink.muted}
          style={ui.field}
        />
        <Days value={countdown.date} onPick={(date) => save({ ...countdown, date })} />
        <View style={local.repeats}>
          {REPEATS.map((r) => (
            <Pressable
              key={r.id}
              accessibilityRole="button"
              accessibilityState={{ selected: countdown.repeat === r.id }}
              onPress={() => save({ ...countdown, repeat: r.id })}
              style={[ui.button, local.repeat, countdown.repeat !== r.id && ui.quietButton]}
            >
              <Text style={[ui.buttonText, countdown.repeat !== r.id && { color: ink.text }]}>{r.label}</Text>
            </Pressable>
          ))}
        </View>
      </EditorModal>
    </>
  );
}

const local = StyleSheet.create({
  month: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 36, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: '#BF5AF2' },
  dayOn: { color: '#FFFFFF', fontWeight: '800' },
  repeats: { flexDirection: 'row', gap: 6 },
  repeat: { flex: 1, paddingHorizontal: 4 },
});
