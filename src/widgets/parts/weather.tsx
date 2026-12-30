import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { Text } from '../../design/systemFont';
import { useMinute } from '../../hooks/useMinute';
import { describeWeather, useWeather, weatherAge, type Weather } from '../useWidgetData';
import { type IconName, TEXT, type WidgetProps, Beside, BOLD_LINE, fitsIn, grown, LINE, LOW, NARROW, padOf, roomOf, scaleOf, Shell, Cap, Action, LineWidget, smallText, styles, easy, wordsWidth } from './shared';
import { useAskRow } from '../askRows';

/** How far the sun or the moon in the corner reaches into the first line. */
const skyRoom = (code: number, day: boolean, s: number) => (code > 2 ? 0 : (day ? 44 : 32) * s);

function SkyDecor({ code, day, s }: { code: number; day: boolean; s: number }) {
  if (code > 2) return null;
  if (!day)
    return (
      <View pointerEvents="none" style={[styles.moon, { right: 14 * s, top: 12 * s }]}>
        <Ionicons name="moon" size={24 * s} color="#F4F0D8" />
      </View>
    );
  // A soft sun glow in the corner: rings that fade out, as no radial gradient is available.
  return (
    <View pointerEvents="none" style={[styles.sun, { width: 72 * s, height: 72 * s, right: -20 * s, top: -20 * s }]}>
      {[1, 0.72, 0.46].map((k, i) => (
        <View
          key={k}
          style={{
            position: 'absolute',
            left: (72 * s * (1 - k)) / 2,
            top: (72 * s * (1 - k)) / 2,
            width: 72 * s * k,
            height: 72 * s * k,
            borderRadius: 72 * s,
            backgroundColor: `rgba(255,220,100,${[0.14, 0.24, 0.8][i]})`,
          }}
        />
      ))}
    </View>
  );
}

const hourLabel = (h: number) => {
  try {
    return new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' });
  } catch {
    return `${h}:00`;
  }
};

export function WeatherWidget({ widget, width, height, line, active, editing, onLongPress: onHold }: WidgetProps) {
  const { state, request } = useWeather(active);
  const now = useMinute(active);
  const s = scaleOf(height);
  useAskRow(widget.id, !editing && widget.size === 'medium' && state.kind === 'needs-permission');
  if (line) {
    return (
      <LineWidget
        icon={
          <View style={[styles.lineIcon, { backgroundColor: '#0A84FF' }]}>
            <Ionicons name="partly-sunny" size={18} color={TEXT} />
          </View>
        }
        text="Weather"
        action="Allow location"
        width={width}
        height={height}
        label="Weather. Allow location to see the weather where you are"
        onPress={request}
        onLongPress={onHold}
        editing={editing}
      />
    );
  }
  const medium = widget.size === 'medium';
  const narrow = width < NARROW;
  if (state.kind !== 'ready') {
    // One line then, as while widgets are moved: the button under two would be cut off.
    const tight = height < 120;
    const sub = {
      unavailable: 'Works in the Android app',
      'needs-permission': 'See the weather where you are',
      loading: 'Loading…',
      'no-location': tight ? 'No location yet' : "Location isn't found yet",
      error: tight ? 'Not loaded yet' : "Couldn't load the weather",
    }[state.kind];
    const action = { 'needs-permission': 'Allow location', 'no-location': 'Try again', error: 'Try again' }[
      state.kind as 'needs-permission'
    ];
    // A small one has room for the button under the words only a little higher up.
    if (height < (medium ? LOW : 120)) {
      const sign = <Ionicons name="partly-sunny" size={Math.min(30, height - 18)} color={TEXT} />;
      const frame = { onLongPress: onHold, width, height, onPress: request, label: 'Weather', editing };
      const todo = state.kind === 'needs-permission' ? 'Tap to allow' : state.kind === 'loading' ? 'Loading…' : state.kind === 'unavailable' ? sub : 'Try again';
      if (!medium && !narrow)
        return (
          <Shell {...frame} style={styles.between}>
            {sign}
            <View>
              {height >= 96 && <Text style={[styles.title, { fontSize: 13 }]}>Weather</Text>}
              <Text numberOfLines={2} style={[styles.muted, { fontSize: 13 }]}>
                {todo}
              </Text>
            </View>
          </Shell>
        );
      return (
        <Shell {...frame} style={[styles.low, narrow && styles.centerBoth]}>
          <Beside sign={sign} title={narrow ? undefined : 'Weather'} text={narrow ? undefined : state.kind === 'needs-permission' && width >= 230 ? 'Tap to allow location' : todo} room={roomOf(width, height)} />
        </Shell>
      );
    }
    return (
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={request}
        label="Weather"
        decor={<SkyDecor code={0} day s={s} />}
        editing={editing}
        style={styles.between}
      >
        <View>
          <Ionicons name="partly-sunny" size={28 * s} color={TEXT} />
          <Text numberOfLines={1} style={[styles.title, { fontSize: easy(14 * s), marginTop: 4 }]}>
            Local weather
          </Text>
          <Text numberOfLines={tight ? 1 : 2} style={[styles.muted, { fontSize: easy(12 * s) }]}>
            {sub}
          </Text>
        </View>
        {action && <Action text={action} s={s} />}
      </Shell>
    );
  }
  const w: Weather = state.weather;
  const hourNow = now.getHours();
  // A reading that could not be renewed says how old it is, and its hours gone by are dropped.
  const age = weatherAge(w.at, now.getTime());
  const day = (age ? undefined : w.day) ?? (hourNow >= 6 && hourNow < 18);
  const d = describeWeather(w.code, day);
  const words = age ? `Updated ${age}` : d.label;
  const label = `Weather: ${w.temp} degrees, ${d.label}${age ? `, updated ${age}` : ''}`;
  const place = w.place ?? 'Here';
  const gone = Math.max(0, Math.round((new Date(now).setMinutes(0, 0, 0) - new Date(w.at).setMinutes(0, 0, 0)) / 3600_000)) || 0;
  const hours = (w.hours ?? []).slice(gone);
  const common = {
    onLongPress: onHold,
    width,
    height,
    onPress: request,
    label,
    decor: <SkyDecor code={w.code} day={day} s={s} />,
    editing,
  };

  const range = `${w.high}° / ${w.low}°`;
  if (height < LOW && (medium || narrow)) {
    // The number alone may reach nearer to the edge.
    const room = narrow ? height - 10 : roomOf(width, height);
    const size = Math.min(32, room / grown() / 1.19);
    const number = `${w.temp}°`;
    const icon = medium && width >= 200;
    const across = width - padOf(width) * 2 - wordsWidth(number, size) - (icon ? 50 : 10);
    // Under the place: the words and then high and low, as far as there is room for them.
    const lines = Math.floor((room / grown() - BOLD_LINE) / LINE);
    const say = age && !fitsIn(words, across) ? age : words;
    const both = lines > (fitsIn(say, across) ? 1 : 2);
    return (
      <Shell {...common} decor={undefined} style={[styles.low, narrow && styles.centerBoth]}>
        <Beside
          sign={<Text style={[styles.bigNumber, { fontSize: size }]}>{number}</Text>}
          title={narrow ? undefined : place}
          text={narrow ? undefined : both ? `${say}\n${range}` : age ? say : range}
          room={room}
        />
        {icon && <Ionicons name={d.icon as IconName} size={Math.min(30, height - 18)} color={TEXT} />}
      </Shell>
    );
  }
  if (medium && hours.length >= 3) {
    return (
      <Shell {...common} style={styles.between}>
        <View style={styles.rowEnd}>
          <View>
            <Cap text={place} s={s} icon="navigate" />
            <Text style={[styles.bigNumber, { fontSize: 36 * s, lineHeight: 40 * s }]}>{w.temp}°</Text>
          </View>
          <View style={styles.weatherSide}>
            <Text numberOfLines={1} style={[styles.title, { fontSize: easy(12.5 * s) }]}>
              {words}
            </Text>
            <Text style={[styles.muted, { fontSize: easy(12 * s) }]}>
              H:{w.high}° L:{w.low}°
            </Text>
          </View>
        </View>
        <View style={styles.hours}>
          {hours.map((h, i) => (
            <View key={`${h.hour}-${i}`} style={styles.hourCell}>
              <Text style={[styles.hourText, { fontSize: easy(11 * s) }]}>{i === 0 ? 'Now' : hourLabel(h.hour)}</Text>
              <Ionicons name={describeWeather(h.code, h.day).icon as IconName} size={17 * s} color={TEXT} />
              <Text style={[styles.title, { fontSize: easy(12.5 * s) }]}>{h.temp}°</Text>
            </View>
          ))}
        </View>
      </Shell>
    );
  }
  if (medium) {
    return (
      <Shell {...common} style={styles.rowCenter}>
        <View style={[styles.flex, styles.between]}>
          <Cap text={place} s={s} icon="navigate" />
          <Text style={[styles.bigNumber, { fontSize: 52 * s }]}>{w.temp}°</Text>
        </View>
        <View style={styles.flexEnd}>
          <Ionicons name={d.icon as IconName} size={34 * s} color={TEXT} />
          <Text style={[styles.title, { fontSize: easy(14 * s) }]}>{words}</Text>
          <Text style={[styles.muted, { fontSize: easy(12.5 * s) }]}>
            H:{w.high}° L:{w.low}°
          </Text>
        </View>
      </Shell>
    );
  }
  // The words, then high and low: on one line when they fit, else high and low go under. Where there is no room for a
  // second line, high and low alone (or how old they are).
  const inside = width - padOf(width) * 2;
  const r = (height - padOf(width) * 2) / grown();
  const one = fitsIn(`${words} ${range}`, inside);
  const both = one || r >= BOLD_LINE + 2 * LINE + 30;
  const big = Math.min(44 * s, (r - BOLD_LINE - (both && !one ? 2 : 1) * LINE) / 1.09);
  // On the smallest the sun would leave no room for the place's name.
  const sky = width >= 125;
  return (
    <Shell {...common} decor={sky ? common.decor : undefined} style={styles.between}>
      <View>
        {/* A long name ends before the sun. */}
        <Cap text={place} s={s} icon="navigate" clear={sky ? skyRoom(w.code, day, s) : 0} />
        <Text style={[styles.bigNumber, { fontSize: big, lineHeight: big * 1.09 }]}>{w.temp}°</Text>
      </View>
      <View style={styles.wrapRow}>
        {(both || !!age) && (
          <Text numberOfLines={1} style={[styles.title, { fontSize: smallText(s) }]}>
            {both || fitsIn(words, inside) ? words : age}
          </Text>
        )}
        {(both || !age) && (
          <Text accessibilityLabel={`High ${w.high}, low ${w.low}`} style={[styles.muted, { fontSize: smallText(s) }]}>
            {range}
          </Text>
        )}
      </View>
    </Shell>
  );
}

// ---------- Calendar ----------
