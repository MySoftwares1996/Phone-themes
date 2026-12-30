import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { Text } from '../../design/systemFont';
import { useSteps } from '../useWidgetData';
import { Ring } from './device';
import { Beside, LineWidget, LOW, NARROW, padOf, Shell, TEXT, MUTED, scaleOf, styles, type WidgetProps, easy } from './shared';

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
  const low = !medium && height < LOW;
  const room = height - padOf(width) * 2;
  const ring = Math.min(low ? 44 : (medium ? 70 : 54) * s, room);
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
  if (low) {
    const narrow = width < NARROW;
    return (
      <Shell onLongPress={onHold} onPress={onPress} width={width} height={height} label={label} editing={editing} style={[styles.low, narrow && styles.centerBoth]}>
        <Beside
          sign={<Ring size={ring} stroke={stroke} pct={pct} color={GREEN}>{icon}</Ring>}
          title={narrow ? undefined : text}
          big
          text={narrow ? undefined : note}
          room={room}
        />
      </Shell>
    );
  }
  return (
    <Shell onLongPress={onHold} onPress={onPress} width={width} height={height} label={label} editing={editing} style={medium ? styles.rowCenter : styles.between}>
      <Ring size={ring} stroke={stroke} pct={pct} color={GREEN}>
        {icon}
      </Ring>
      <View style={medium ? [styles.flex, styles.flexEnd] : undefined}>
        <Text style={[styles.bigNumber, medium && styles.right, { fontSize: (medium ? 34 : 26) * s }]} numberOfLines={1} adjustsFontSizeToFit>
          {text}
        </Text>
        <Text numberOfLines={medium ? 2 : 1} style={[styles.muted, medium && styles.right, { fontSize: easy(11.5 * s), color: MUTED }]}>
          {note}
        </Text>
      </View>
    </Shell>
  );
}
