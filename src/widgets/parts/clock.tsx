import { ScrollView, StyleSheet, View } from 'react-native';
import { SOFT_SCROLL } from '../../design/softScroll';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { ui } from '../../design/controls';
import { Text } from '../../design/systemFont';
import { openClockApp } from '../../launch';
import { shortTime, useMinute } from '../../hooks/useMinute';
import { ink, useLightScheme } from '../../pixel/md';
import { useStored } from '../personalData';
import { TEXT, INK, LOW, NARROW, padOf, type WidgetProps, scaleOf, Shell, styles, easy } from './shared';

function DialHand({ size, length, thick, angle, color }: { size: number; length: number; thick: number; angle: number; color: string }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: size / 2 - thick / 2,
        top: size / 2 - length,
        width: thick,
        height: length,
        borderRadius: thick / 2,
        backgroundColor: color,
        transformOrigin: '50% 100%',
        transform: [{ rotate: `${angle}deg` }],
      }}
    />
  );
}

const NUMERALS = [
  { n: '12', at: 0 },
  { n: '3', at: 3 },
  { n: '6', at: 6 },
  { n: '9', at: 9 },
];

/** A clean analog dial: white (or black at night), black hands, an orange centre, no seconds hand. */
function Dial({ size, hour, minute, dark, numerals }: { size: number; hour: number; minute: number; dark?: boolean; numerals?: boolean }) {
  const ink = dark ? TEXT : INK;
  const font = size * 0.1;
  const c = size / 2;
  return (
    <View
      style={[
        styles.dial,
        { width: size, height: size, borderRadius: c, backgroundColor: dark ? '#1C1C1E' : '#FFFFFF' },
        dark && styles.dialDark,
      ]}
    >
      {numerals &&
        NUMERALS.map(({ n, at }) => {
          const r = c - font * 1.05;
          const a = (at / 12) * Math.PI * 2;
          return (
            <Text
              key={n}
              style={[
                styles.numeral,
                { color: ink, fontSize: font, width: font * 2, left: c + r * Math.sin(a) - font, top: c - r * Math.cos(a) - font * 0.62 },
              ]}
            >
              {n}
            </Text>
          );
        })}
      {numerals &&
        [1, 2, 4, 5, 7, 8, 10, 11].map((h) => {
          const r = c - font * 0.9;
          const a = (h / 12) * Math.PI * 2;
          const dot = Math.max(1.5, size * 0.022);
          return (
            <View
              key={h}
              style={{
                position: 'absolute',
                width: dot,
                height: dot,
                borderRadius: dot,
                backgroundColor: dark ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.35)',
                left: c + r * Math.sin(a) - dot / 2,
                top: c - r * Math.cos(a) - dot / 2,
              }}
            />
          );
        })}
      <DialHand size={size} length={size * 0.26} thick={Math.max(3, size * 0.045)} angle={(hour % 12) * 30 + minute * 0.5} color={ink} />
      <DialHand size={size} length={size * 0.38} thick={Math.max(2, size * 0.03)} angle={minute * 6} color={ink} />
      <View style={[styles.dialCenter, { width: size * 0.075, height: size * 0.075, borderRadius: size, left: c - size * 0.0375, top: c - size * 0.0375 }]} />
    </View>
  );
}

// ---------- Clock ----------

export function ClockWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const now = useMinute(active);
  const s = scaleOf(height);
  const openClock = () => openClockApp();
  const weekday = now.toLocaleDateString([], { weekday: 'long' });
  const date = now.toLocaleDateString([], { day: 'numeric', month: 'long' });
  const dial = Math.min(height, width) - 26;
  if (widget.size === 'medium') {
    return (
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={openClock}
        label={`Clock ${shortTime(now)}`}
        editing={editing}
        style={styles.rowCenter}
      >
        <Dial size={dial} hour={now.getHours()} minute={now.getMinutes()} numerals />
        <View style={styles.flex}>
          {height >= 76 && (
            <Text numberOfLines={1} style={[styles.weekday, { color: '#FF9F0A', fontSize: easy(12 * s) }]}>
              {weekday}
            </Text>
          )}
          <Text numberOfLines={1} style={[styles.title, { fontSize: easy(16 * s) }]}>
            {date}
          </Text>
          <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.clockBig, { fontSize: Math.min(40 * s, (height - padOf(width) * 2) * 0.55), marginTop: 2 }]}>
            {shortTime(now)}
          </Text>
        </View>
      </Shell>
    );
  }
  return (
    <Shell
      onLongPress={onHold}
      width={width}
      height={height}
      onPress={openClock}
      label={`Clock ${shortTime(now)}`}
      editing={editing}
      style={styles.centerBoth}
    >
      <Dial size={dial} hour={now.getHours()} minute={now.getMinutes()} numerals />
    </Shell>
  );
}

// ---------- World clock ----------

export const CITIES: { name: string; zone: string }[] = [
  { name: 'New York', zone: 'America/New_York' },
  { name: 'London', zone: 'Europe/London' },
  { name: 'Dubai', zone: 'Asia/Dubai' },
  { name: 'Tokyo', zone: 'Asia/Tokyo' },
  { name: 'India', zone: 'Asia/Kolkata' },
  { name: 'Singapore', zone: 'Asia/Singapore' },
  { name: 'Hong Kong', zone: 'Asia/Hong_Kong' },
  { name: 'Riyadh', zone: 'Asia/Riyadh' },
  { name: 'Paris', zone: 'Europe/Paris' },
  { name: 'Sydney', zone: 'Australia/Sydney' },
  { name: 'Toronto', zone: 'America/Toronto' },
  { name: 'Los Angeles', zone: 'America/Los_Angeles' },
];

/** The home screen widget's cities, at most four: the first four of the list until others are picked. */
const WORLD_KEY = 'worldCities';
const FIRST_FOUR = CITIES.slice(0, 4).map((c) => c.zone);

function useWorldCities() {
  const [zones, save] = useStored<string[]>(WORLD_KEY, FIRST_FOUR);
  const picked = zones.flatMap((z) => CITIES.find((c) => c.zone === z) ?? []);
  /** Tapping a picked city drops it (never the last one); a fifth takes the place of the earliest. */
  const toggle = (zone: string) =>
    save(zones.includes(zone) ? (zones.length > 1 ? zones.filter((z) => z !== zone) : zones) : [...zones, zone].slice(-4));
  return { cities: picked.length ? picked : CITIES.slice(0, 4), zones, toggle };
}

/** In the widget's menu: which cities the world clock shows. */
export function CityChoices() {
  const { zones, toggle } = useWorldCities();
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <View style={cityStyles.block}>
      <Text style={ui.label}>Cities (up to 4)</Text>
      {/* A short scrolling box, so the menu never runs off the screen. */}
      <ScrollView {...SOFT_SCROLL} style={cityStyles.scroll} contentContainerStyle={cityStyles.chips} nestedScrollEnabled>
        {CITIES.map((c) => {
          const on = zones.includes(c.zone);
          return (
            <Pressable
              key={c.zone}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={c.name}
              onPress={() => toggle(c.zone)}
              style={[cityStyles.chip, { backgroundColor: on ? ink.pick('#1C1C1E', '#FFFFFF') : ink.a(0.1) }]}
            >
              <Text style={[cityStyles.name, { color: on ? ink.pick('#FFFFFF', '#000000') : ink.text }]}>{c.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const cityStyles = StyleSheet.create({
  block: { gap: 8 },
  scroll: { maxHeight: 130, flexGrow: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, justifyContent: 'center' },
  name: { fontSize: 13, fontWeight: '600' },
});

/** The time in a zone as numbers, and how far it is from here ("Today", "−5:30", "Yesterday"). */
function zoneClock(now: Date, zone: string) {
  try {
    const n = new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
      timeZone: zone,
    })
      .format(now)
      .match(/\d+/g)
      ?.map(Number);
    if (!n || n.length < 5) return null;
    const [m, d, y, h, min] = n;
    const hour = h % 24;
    const there = y * 10000 + m * 100 + d;
    const here = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    const dayDiff = there === here ? 0 : there > here ? 1 : -1;
    const diff = hour * 60 + min - (now.getHours() * 60 + now.getMinutes()) + dayDiff * 1440;
    const abs = Math.abs(diff);
    const offset =
      dayDiff > 0
        ? 'Tomorrow'
        : dayDiff < 0
          ? 'Yesterday'
          : diff === 0
            ? 'Today'
            : `${diff < 0 ? '−' : '+'}${Math.floor(abs / 60)}:${String(abs % 60).padStart(2, '0')}`;
    return { hour, minute: min, offset, night: hour < 6 || hour >= 18 };
  } catch {
    return null;
  }
}

export function WorldClockWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const now = useMinute(active);
  const { cities } = useWorldCities();
  const s = scaleOf(height);
  const wide = widget.size !== 'small';
  const pad = padOf(width);
  // A low small one has room for one row, a narrow one for one name in it.
  const rows = wide || height < LOW ? 1 : 2;
  const across = wide ? 4 : width < NARROW ? 1 : 2;
  const room = (height - pad * 2) / rows;
  const offsets = wide && room >= 46;
  const dial = Math.max(14, Math.min((width - pad * 2) / across - (wide ? 14 : 16), room - (offsets ? 34 : 18) * s));
  return (
    <Shell
      width={width}
      height={height}
      label="World clock"
      editing={editing}
      onLongPress={onHold}
      onPress={() => openClockApp()}
      style={styles.worldGrid}
    >
      {cities.slice(0, across * rows).map((c) => {
        const t = zoneClock(now, c.zone);
        return (
          <View key={c.name} style={[styles.worldCell, { width: `${100 / across}%` }]}>
            <Dial size={dial} hour={t?.hour ?? 0} minute={t?.minute ?? 0} dark={t?.night} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.title, styles.bold, { fontSize: easy(11 * s), marginTop: 4 }]}>
              {c.name}
            </Text>
            {offsets && (
              <Text numberOfLines={1} style={[styles.muted, { fontSize: easy(10 * s) }]}>
                {t?.offset ?? ''}
              </Text>
            )}
          </View>
        );
      })}
    </Shell>
  );
}
