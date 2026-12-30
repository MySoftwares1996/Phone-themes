import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { Text } from '../../design/systemFont';
import { useSteps } from '../useWidgetData';
import { Ring } from './device';
import { Beside, fitsIn, grown, LINE, LineWidget, LOW, padOf, roomOf, Shell, TEXT, MUTED, scaleOf, styles, type WidgetProps, easy } from './shared';

/** A day's goal; the ring fills as the count nears it. */
const GOAL = 10000;
const GREEN = '#30D158';

/** Today's steps from the phone's step counter, with a ring toward the goal. */
export function StepsWidget({ widget, width, height, line, active, editing, onLongPress: onHold }: WidgetProps) {
  const steps = useSteps(active);
  const s = scaleOf(height);
  const medium = widget.size === 'medium';
  const count = steps.count;
  const text = count == null ? '–' : count.toLocaleString();
  const note = !steps.supported
    ? 'Needs the next app update'
    : steps.needsPermission
      ? 'Tap to allow'
      : count == null
        ? 'Counting…'
        : count >= GOAL
          ? 'Goal reached'
          : `${(GOAL - count).toLocaleString()} to go`;
  const label = `Steps today: ${count == null ? 'not known' : text}. ${note}`;
  const onPress = steps.supported && steps.needsPermission ? steps.requestAccess : undefined;
  const short = height < LOW;
  const low = !medium && short;
  const inner = width - padOf(width) * 2;
  const room = short ? roomOf(width, height) : height - padOf(width) * 2;
  // Beside the ring there has to be room for the number; on a small square one it stands under the ring.
  const alone = low && width < 124;
  const count1 = Math.min(17, (room - 26) / 1.19 / grown());
  const ringed = !alone || count1 >= 12.5;
  const ring = Math.min(alone ? Math.min(60, room - 2 - count1 * 1.19 * grown()) : low ? 44 : (medium ? 70 : 54) * s, medium && inner < 160 ? 44 : 99, short ? height - 18 : room);
  // Not counted yet: its name says more than a dash.
  const shown = count == null ? 'Steps' : text;
  const number = Math.min((medium ? 34 : 26) * s, (room / grown() - LINE) / 1.19);
  // Quieter words stand there whole or not at all.
  const told = fitsIn(note, inner - ring - (medium ? 12 : 10)) ? note : note === 'Tap to allow' ? 'Allow' : undefined;
  const stroke = Math.max(4, ring * 0.1);
  const icon = <Ionicons name="footsteps" size={ring * 0.38} color={TEXT} />;

  if (line) {
    return (
      <LineWidget
        icon={<Ionicons name="footsteps" size={22} color={GREEN} />}
        text={count == null ? 'Steps' : `${text} steps`}
        detail={note}
        width={width}
        height={height}
        label={label}
        onPress={onPress}
        onLongPress={onHold}
        editing={editing}
      />
    );
  }

  const pct = count == null ? 0 : count / GOAL;
  const round = (
    <Ring size={ring} stroke={stroke} pct={pct} color={GREEN}>
      {icon}
    </Ring>
  );
  if (low) {
    return (
      <Shell onLongPress={onHold} onPress={onPress} width={width} height={height} label={label} editing={editing} style={[styles.low, alone && styles.centerBoth, alone && styles.under]}>
        {alone ? (
          <>
            {ringed && round}
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.title, styles.bold, { fontSize: ringed ? count1 : 16 }]}>
              {shown}
            </Text>
          </>
        ) : (
          <Beside sign={round} title={shown} big text={told} room={room} />
        )}
      </Shell>
    );
  }
  return (
    <Shell onLongPress={onHold} onPress={onPress} width={width} height={height} label={label} editing={editing} style={medium ? styles.rowCenter : styles.between}>
      {round}
      <View style={medium ? [styles.flex, styles.flexEnd] : undefined}>
        <Text style={[styles.bigNumber, medium && styles.right, { fontSize: number }]} numberOfLines={1} adjustsFontSizeToFit>
          {shown}
        </Text>
        <Text numberOfLines={medium && !short ? 2 : 1} style={[styles.muted, medium && styles.right, { fontSize: easy(11.5 * s), color: MUTED }]}>
          {medium && short ? told : note}
        </Text>
      </View>
    </Shell>
  );
}
