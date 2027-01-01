import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Text } from '../../design/systemFont';
import { Native, openMessages } from '../../messages/native';
import { useMoney, useMoneySettings } from '../../money/money';
import { rupees } from '../../money/read';
import { Ring } from './device';
import { Beside, Cap, easy, fitsIn, grown, LINE, LineWidget, LOW, padOf, roomOf, scaleOf, Shell, styles, type WidgetProps } from './shared';

const GREEN = '#30D158';
const ORANGE = '#FF9F0A';
const RED = '#FF453A';
const DOTS = '₹ ••••';

/** What was spent this month, out of the bank's messages. A tap opens the newest of them, or shows the numbers where they are hidden. */
export function MoneyWidget({ widget, width, height, line, active, editing, onLongPress: onHold }: WidgetProps) {
  const { first, limit, hide } = useMoneySettings();
  const money = useMoney(active, first);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setOpen(false), 8000);
    return () => clearTimeout(t);
  }, [open]);

  const s = scaleOf(height);
  const there = money.state === 'there';
  const hidden = hide && !open;
  const sum = (n: number) => (hidden ? DOTS : rupees(n));
  const part = limit ? money.spent / limit : 0;
  const color = !limit ? GREEN : part >= 1 ? RED : part >= 0.8 ? ORANGE : GREEN;
  const big = there ? sum(money.spent) : 'Money';
  const left = limit - money.spent;
  const note = money.state === 'none' ? 'Needs the next app update'
    : money.state === 'ask' ? 'Tap to set up'
      : money.state === 'reading' ? 'Reading…'
        : !limit ? 'Spent this month'
          : hidden ? 'Spent this month' : left >= 0 ? `${rupees(left)} left` : `${rupees(-left)} over`;
  const label = there ? (hidden ? 'Money: numbers hidden. Tap to show them' : `Spent this month: ${rupees(money.spent)}. Today ${rupees(money.today)}. Came in ${rupees(money.came)}`) : `Money. ${note}`;
  const onPress = editing || money.state === 'none' || money.state === 'reading' ? undefined
    : money.state === 'ask' ? () => void Native.openSettings()
      : hidden ? () => setOpen(true) : () => void openMessages(money.list[0]?.thread);

  const sign = (size: number) => <Ionicons name="wallet" size={size} color={limit && there ? color : GREEN} />;
  if (line) return <LineWidget icon={sign(22)} text={there ? `${big} spent` : big} detail={there ? `Today ${sum(money.today)}` : note} width={width} height={height} label={label} onPress={onPress} onLongPress={onHold} editing={editing} />;

  const medium = widget.size === 'medium';
  const inner = width - padOf(width) * 2;
  const ring = (size: number) => (limit && there ? <Ring size={size} stroke={Math.max(4, size * 0.1)} pct={part} color={color}>{sign(size * 0.4)}</Ring> : sign(size * 0.6));
  if (height < LOW) {
    const room = roomOf(width, height);
    const size = Math.min(44, room);
    return (
      <Shell onLongPress={onHold} onPress={onPress} width={width} height={height} label={label} editing={editing} style={styles.low}>
        <Beside sign={ring(size)} title={big} big={there} text={fitsIn(note, inner - size - 12) ? note : undefined} room={room} />
      </Shell>
    );
  }
  const room = height - padOf(width) * 2;
  const number = Math.min((medium ? 32 : 26) * s, (room / grown() - 2 * LINE - 20) / 1.19);
  const lineOf = (name: string, n: number, tint?: string) => (
    <View style={medium ? undefined : styles.rowBetween}>
      <Text numberOfLines={1} style={[styles.muted, { fontSize: easy(11.5 * s) }]}>{name}</Text>
      <Text numberOfLines={1} style={[styles.title, { fontSize: easy(13 * s) }, tint ? { color: tint } : null]}>{sum(n)}</Text>
    </View>
  );
  // On a small square there is room for one more line besides the sum and what it is.
  return (
    <Shell onLongPress={onHold} onPress={onPress} width={width} height={height} label={label} editing={editing} style={styles.between}>
      <Cap text="Money" color={GREEN} s={s} icon="wallet" />
      <View style={medium ? styles.rowBetween : undefined}>
        <View style={styles.flex}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.bigNumber, { fontSize: number }]}>{big}</Text>
          <Text numberOfLines={1} style={[styles.muted, { fontSize: easy(11.5 * s) }]}>{note}</Text>
        </View>
        {medium && !!limit && there && ring(Math.min(56, room * 0.4))}
      </View>
      {there && (medium ? (
        <View style={styles.rowBetween}>
          {lineOf('Today', money.today)}
          {lineOf('Came in', money.came, GREEN)}
        </View>
      ) : (
        lineOf('Today', money.today)
      ))}
    </Shell>
  );
}
