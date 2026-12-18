import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';
import { useMinute } from '../../hooks/useMinute';
import { describeWeather, useWeather, type Weather } from '../useWidgetData';
import { type IconName, type Colors, TEXT, type WidgetProps, scaleOf, Shell, Cap, Action, styles } from './shared';

/** The card is the sky outside: blue by day, indigo at night, grey under cloud and rain. */
function skyOf(code: number, day: boolean): Colors {
  const clear = code <= 2;
  const rain = code >= 51 && code !== 71 && code !== 73 && code !== 75 && code !== 77 && code !== 85 && code !== 86;
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  if (clear) return day ? ['#4C9BFF', '#2F6FE0', '#2A55B8'] : ['#1B2A5E', '#141F48', '#0F1838'];
  if (snow) return day ? ['#A9BCD3', '#7D95B4', '#6D86A3'] : ['#36435C', '#222B3E'];
  if (rain) return day ? ['#6B7A8F', '#4B586B', '#3B4759'] : ['#263042', '#181F2C', '#121822'];
  return day ? ['#8499B6', '#647A98', '#55677F'] : ['#2E3850', '#1F2638', '#171D2C'];
}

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
    <View pointerEvents="none" style={[styles.sun, { width: 100 * s, height: 100 * s, right: -26 * s, top: -26 * s }]}>
      {[1, 0.72, 0.46].map((k, i) => (
        <View
          key={k}
          style={{
            position: 'absolute',
            left: (100 * s * (1 - k)) / 2,
            top: (100 * s * (1 - k)) / 2,
            width: 100 * s * k,
            height: 100 * s * k,
            borderRadius: 100 * s,
            backgroundColor: `rgba(255,220,100,${[0.2, 0.32, 0.92][i]})`,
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

export function WeatherWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const { state, request } = useWeather(active);
  const now = useMinute(active);
  const s = scaleOf(height);
  if (state.kind !== 'ready') {
    const sub = {
      unavailable: 'Works in the Android app',
      'needs-permission': 'See the weather where you are',
      loading: 'Loading…',
      'no-location': "Location isn't found yet",
      error: "Couldn't load the weather",
    }[state.kind];
    const action = { 'needs-permission': 'Allow location', 'no-location': 'Try again', error: 'Try again' }[
      state.kind as 'needs-permission'
    ];
    return (
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={request}
        label="Weather"
        bg={skyOf(1, true)}
        decor={<SkyDecor code={0} day s={s} />}
        editing={editing}
        style={styles.between}
      >
        <View>
          <Ionicons name="partly-sunny" size={28 * s} color={TEXT} />
          <Text numberOfLines={1} style={[styles.title, { fontSize: 14 * s, marginTop: 4 }]}>
            Local weather
          </Text>
          <Text numberOfLines={2} style={[styles.muted, { fontSize: 12 * s }]}>
            {sub}
          </Text>
        </View>
        {action && <Action text={action} color="#2A55B8" s={s} />}
      </Shell>
    );
  }
  const w: Weather = state.weather;
  const hourNow = now.getHours();
  const day = w.day ?? (hourNow >= 6 && hourNow < 18);
  const d = describeWeather(w.code, day);
  const label = `Weather: ${w.temp} degrees, ${d.label}`;
  const place = (w.place ?? 'Here').toUpperCase();
  const hours = w.hours ?? [];
  const common = {
    onLongPress: onHold,
    width,
    height,
    onPress: request,
    label,
    bg: skyOf(w.code, day),
    decor: <SkyDecor code={w.code} day={day} s={s} />,
    editing,
  };

  if (widget.size === 'medium' && hours.length >= 3) {
    return (
      <Shell {...common} style={styles.between}>
        <View style={styles.rowEnd}>
          <View>
            <Cap text={place} s={s} icon="navigate" />
            <Text style={[styles.bigNumber, { fontSize: 36 * s, lineHeight: 40 * s }]}>{w.temp}°</Text>
          </View>
          <View style={styles.weatherSide}>
            <Text numberOfLines={1} style={[styles.title, { fontSize: 12.5 * s }]}>
              {d.label}
            </Text>
            <Text style={[styles.muted, { fontSize: 12 * s }]}>
              H:{w.high}° L:{w.low}°
            </Text>
          </View>
        </View>
        <View style={styles.hours}>
          {hours.map((h, i) => (
            <View key={`${h.hour}-${i}`} style={styles.hourCell}>
              <Text style={[styles.hourText, { fontSize: 11 * s }]}>{i === 0 ? 'Now' : hourLabel(h.hour)}</Text>
              <Ionicons name={describeWeather(h.code, h.day).icon as IconName} size={17 * s} color={TEXT} />
              <Text style={[styles.title, { fontSize: 12.5 * s }]}>{h.temp}°</Text>
            </View>
          ))}
        </View>
      </Shell>
    );
  }
  if (widget.size === 'medium') {
    return (
      <Shell {...common} style={styles.rowCenter}>
        <View style={[styles.flex, styles.between]}>
          <Cap text={place} s={s} icon="navigate" />
          <Text style={[styles.bigNumber, { fontSize: 52 * s }]}>{w.temp}°</Text>
        </View>
        <View style={styles.flexEnd}>
          <Ionicons name={d.icon as IconName} size={34 * s} color={TEXT} />
          <Text style={[styles.title, { fontSize: 14 * s }]}>{d.label}</Text>
          <Text style={[styles.muted, { fontSize: 12.5 * s }]}>
            H:{w.high}° L:{w.low}°
          </Text>
        </View>
      </Shell>
    );
  }
  return (
    <Shell {...common} style={styles.between}>
      <View>
        <Cap text={place} s={s} icon="navigate" />
        <Text style={[styles.bigNumber, { fontSize: 42 * s, lineHeight: 46 * s }]}>{w.temp}°</Text>
      </View>
      <View>
        <View style={styles.rowCenterTight}>
          <Ionicons name={d.icon as IconName} size={14 * s} color={TEXT} />
          <Text numberOfLines={1} style={[styles.title, styles.flex, { fontSize: 12 * s }]}>
            {d.label}
          </Text>
        </View>
        <Text style={[styles.muted, { fontSize: 11.5 * s }]}>
          H:{w.high}° L:{w.low}°
        </Text>
      </View>
    </Shell>
  );
}

// ---------- Calendar ----------
