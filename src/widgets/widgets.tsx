import Ionicons from '@expo/vector-icons/Ionicons';
import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { InstalledApp } from '../../modules/launcher-kit';
import { shortTime } from '../components/Clock';
import { Glass } from '../components/Glass';
import { InstalledAppIcon } from '../components/InstalledAppIcon';
import { getRecentApps } from '../recentApps';
import { describeWeather, useBattery, useNextEvent, useNowPlaying, useWeather } from './useWidgetData';
import type { PlacedWidget } from './widgetLayout';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import type { LauncherTheme } from '../theme/themes';

type IconName = ComponentProps<typeof Ionicons>['name'];


export type WidgetProps = {
  widget: PlacedWidget;
  width: number;
  height: number;
  /** Load and refresh live data (the page is on screen). */
  active: boolean;
  apps: InstalledApp[];
  /** In edit mode taps go to the editor, not the widget. */
  editing?: boolean;
  /** Touch and hold: enter edit mode. */
  onLongPress?: () => void;
};

/** Scale fonts with the widget: 1 at a 160 dp small widget. */
const scaleOf = (unit: number) => Math.max(0.7, Math.min(1.1, unit / 160));

function Shell({
  width,
  height,
  tint,
  onPress,
  label,
  editing,
  onLongPress,
  style,
  children,
}: {
  width: number;
  height: number;
  tint?: string;
  onPress?: () => void;
  label: string;
  editing?: boolean;
  onLongPress?: () => void;
  style?: object;
  children: ReactNode;
}) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const pad = Math.max(12, Math.min(16, width * 0.09));
  const body = (
    <Glass
      radius={Math.min(28, height * 0.2)}
      // Soft UI widgets are matte, like everything else; glass ones can be tinted.
      tint={theme.style === 'soft' ? undefined : tint}
      intensity={1.1}
      style={[{ width, height, padding: pad }, style]}
    >
      {children}
    </Glass>
  );
  if (editing)
    return (
      <View accessibilityLabel={label} pointerEvents="none">
        {body}
      </View>
    );
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      style={({ pressed }) => pressed && onPress && styles.pressed}
    >
      {body}
    </Pressable>
  );
}

function Hint({ icon, text, s }: { icon: IconName; text: string; s: number }) {
  const styles = useThemedStyles(makeStyles);
  const { colors: c } = useTheme();
  return (
    <View style={styles.hint}>
      <Ionicons name={icon} size={22 * s} color={c.text} />
      <Text numberOfLines={3} style={[styles.hintText, { fontSize: 13.5 * s, lineHeight: 18 * s }]}>
        {text}
      </Text>
    </View>
  );
}

// ---------- Clock ----------

function ClockWidget({ widget, width, height, editing, onLongPress: onHold }: WidgetProps) {
  const styles = useThemedStyles(makeStyles);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(id);
  }, []);
  const s = scaleOf(height);
  const openClock = () => IntentLauncher.startActivityAsync('android.intent.action.SHOW_ALARMS').catch(() => {});
  const weekday = now.toLocaleDateString([], { weekday: 'long' });
  const date = now.toLocaleDateString([], { day: 'numeric', month: 'long' });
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
        <Text style={[styles.clockBig, { fontSize: 58 * s }]}>{shortTime(now)}</Text>
        <View style={styles.flexEnd}>
          <Text style={[styles.weekday, { fontSize: 14 * s }]}>{weekday}</Text>
          <Text style={[styles.title, { fontSize: 17 * s }]}>{date}</Text>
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
      style={styles.between}
    >
      <Text style={[styles.weekday, { fontSize: 13 * s }]}>{weekday}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.clockBig, { fontSize: 50 * s }]}>
        {shortTime(now)}
      </Text>
      <Text numberOfLines={1} style={[styles.muted, { fontSize: 13 * s }]}>
        {date}
      </Text>
    </Shell>
  );
}

// ---------- Weather ----------

function WeatherWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors: c } = useTheme();
  const { state, request } = useWeather(active);
  const s = scaleOf(height);
  if (state.kind !== 'ready') {
    const text = {
      unavailable: 'Weather works in the Android build',
      'needs-permission': 'Tap to show local weather',
      loading: 'Loading weather…',
      'no-location': 'Location not found yet. Tap to try again',
      error: "Couldn't load weather. Tap to retry",
    }[state.kind];
    return (
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={request}
        label="Weather"
        tint="#2F6BFF"
        editing={editing}
      >
        <Hint icon="partly-sunny" text={text} s={s} />
      </Shell>
    );
  }
  const w = state.weather;
  const d = describeWeather(w.code);
  const label = `Weather: ${w.temp} degrees, ${d.label}`;
  if (widget.size === 'medium') {
    return (
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={request}
        label={label}
        tint="#2F6BFF"
        editing={editing}
        style={styles.rowCenter}
      >
        <View style={[styles.flex, styles.between]}>
          <Text numberOfLines={1} style={[styles.title, { fontSize: 15 * s }]}>
            {w.place ?? 'Here'}
          </Text>
          <Text style={[styles.bigNumber, { fontSize: 56 * s }]}>{w.temp}°</Text>
        </View>
        <View style={styles.flexEnd}>
          <Ionicons name={d.icon as IconName} size={34 * s} color={c.text} />
          <Text style={[styles.title, { fontSize: 15 * s }]}>{d.label}</Text>
          <Text style={[styles.muted, { fontSize: 13 * s }]}>
            H:{w.high}° L:{w.low}°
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
      onPress={request}
      label={label}
      tint="#2F6BFF"
      editing={editing}
      style={styles.between}
    >
      <Text numberOfLines={1} style={[styles.title, { fontSize: 14 * s }]}>
        {w.place ?? 'Here'}
      </Text>
      <Text style={[styles.bigNumber, { fontSize: 44 * s }]}>{w.temp}°</Text>
      <View>
        <Ionicons name={d.icon as IconName} size={18 * s} color={c.text} />
        <Text numberOfLines={1} style={[styles.title, { fontSize: 13 * s }]}>
          {d.label}
        </Text>
        <Text style={[styles.muted, { fontSize: 12 * s }]}>
          H:{w.high}° L:{w.low}°
        </Text>
      </View>
    </Shell>
  );
}

// ---------- Calendar ----------

function CalendarWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const styles = useThemedStyles(makeStyles);
  const { state, request } = useNextEvent(active);
  const s = scaleOf(height);
  const now = new Date();
  const openCalendar = () =>
    IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: `content://com.android.calendar/time/${Date.now()}`,
    }).catch(() => {});
  const event = state.kind === 'ready' ? state.event : null;
  const when = event
    ? event.allDay
      ? 'All day'
      : new Date(event.begin).toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        })
    : '';
  const sameDay = event && new Date(event.begin).toDateString() === now.toDateString();
  const day = event && !sameDay ? new Date(event.begin).toLocaleDateString([], { weekday: 'short' }) + ' ' : '';

  const eventView =
    state.kind === 'needs-permission' ? (
      <Text numberOfLines={2} style={[styles.muted, { fontSize: 12.5 * s }]}>
        Tap to show your next event
      </Text>
    ) : event ? (
      <View style={styles.event}>
        <Text numberOfLines={widget.size === 'medium' ? 2 : 1} style={[styles.title, { fontSize: 13.5 * s }]}>
          {event.title || 'Event'}
        </Text>
        <Text numberOfLines={1} style={[styles.muted, { fontSize: 12.5 * s }]}>
          {day}
          {when}
        </Text>
      </View>
    ) : state.kind === 'ready' ? (
      <Text numberOfLines={2} style={[styles.muted, { fontSize: 12.5 * s }]}>
        No events this week
      </Text>
    ) : null;

  const onPress = state.kind === 'needs-permission' ? request : openCalendar;
  if (widget.size === 'medium') {
    return (
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={onPress}
        label="Calendar"
        editing={editing}
        style={styles.row}
      >
        <View style={styles.calDate}>
          <Text style={[styles.weekday, { fontSize: 13 * s }]}>{now.toLocaleDateString([], { weekday: 'long' })}</Text>
          <Text style={[styles.dayNumber, { fontSize: 48 * s, lineHeight: 54 * s }]}>{now.getDate()}</Text>
        </View>
        <View style={[styles.flex, styles.center]}>{eventView}</View>
      </Shell>
    );
  }
  return (
    <Shell onLongPress={onHold} width={width} height={height} onPress={onPress} label="Calendar" editing={editing}>
      <Text style={[styles.weekday, { fontSize: 13 * s }]}>{now.toLocaleDateString([], { weekday: 'long' })}</Text>
      <Text style={[styles.dayNumber, { fontSize: 42 * s, lineHeight: 48 * s }]}>{now.getDate()}</Text>
      <View style={styles.bottom}>{eventView}</View>
    </Shell>
  );
}

// ---------- Music ----------

function MusicWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors: c } = useTheme();
  const music = useNowPlaying(active);
  const s = scaleOf(height);
  const p = music.playing;
  const progress = p && p.duration > 0 ? Math.min(1, p.position / p.duration) : 0;
  const artSize = widget.size === 'medium' ? Math.min(height - 28, 96 * s) : 52 * s;
  const art = p?.art ? (
    <Image
      source={{ uri: p.art }}
      style={[styles.art, { width: artSize, height: artSize, borderRadius: artSize * 0.22 }]}
    />
  ) : (
    <View style={[styles.art, styles.artEmpty, { width: artSize, height: artSize, borderRadius: artSize * 0.22 }]}>
      <Ionicons name="musical-notes" size={artSize * 0.45} color={c.text} />
    </View>
  );

  if (music.access === false) {
    return (
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={music.requestAccess}
        label="Music"
        editing={editing}
        style={widget.size === 'medium' ? styles.rowCenter : undefined}
      >
        {widget.size === 'medium' && art}
        <Hint icon={widget.size === 'medium' ? 'lock-open' : 'musical-notes'} text="Tap to show what's playing" s={s} />
      </Shell>
    );
  }

  const controls = p ? (
    <View style={[styles.transport, { gap: 16 * s }]}>
      {widget.size === 'medium' && (
        <Pressable
          accessibilityLabel="Previous"
          hitSlop={8}
          disabled={editing}
          onPress={() => music.control('previous')}
        >
          <Ionicons name="play-skip-back" size={22 * s} color={c.text} />
        </Pressable>
      )}
      <Pressable
        accessibilityLabel={p.playing ? 'Pause' : 'Play'}
        hitSlop={8}
        disabled={editing}
        onPress={() => music.control(p.playing ? 'pause' : 'play')}
      >
        <Ionicons name={p.playing ? 'pause' : 'play'} size={26 * s} color={c.text} />
      </Pressable>
      <Pressable accessibilityLabel="Next" hitSlop={8} disabled={editing} onPress={() => music.control('next')}>
        <Ionicons name="play-skip-forward" size={22 * s} color={c.text} />
      </Pressable>
    </View>
  ) : null;

  const titles = (
    <>
      <Text numberOfLines={1} style={[styles.title, { fontSize: 15 * s }]}>
        {p?.title || 'Not playing'}
      </Text>
      <Text numberOfLines={1} style={[styles.muted, { fontSize: 12.5 * s }]}>
        {p?.artist || (p ? '' : 'Play music in any app')}
      </Text>
    </>
  );

  if (widget.size === 'medium') {
    return (
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        label="Music"
        editing={editing}
        style={styles.rowCenter}
      >
        {art}
        <View style={styles.flex}>
          {titles}
          <View style={styles.track}>
            <View style={[styles.trackFill, { width: `${progress * 100}%` }]} />
          </View>
          <View style={styles.mt8}>{controls}</View>
        </View>
      </Shell>
    );
  }
  return (
    <Shell onLongPress={onHold} width={width} height={height} label="Music" editing={editing} style={styles.between}>
      <View style={styles.rowBetween}>
        {art}
        {controls}
      </View>
      <View>{titles}</View>
    </Shell>
  );
}

// ---------- Battery ----------

function BatteryWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors: c } = useTheme();
  const battery = useBattery(active);
  const s = scaleOf(height);
  const level = battery?.batteryLevel ?? null;
  const color = level != null && level <= 20 ? '#FF453A' : '#30D158';
  const badge = (
    <View
      style={[
        styles.batteryBadge,
        {
          backgroundColor: color,
          width: 30 * s,
          height: 30 * s,
          borderRadius: 15 * s,
        },
      ]}
    >
      <Ionicons name={battery?.charging ? 'battery-charging' : 'phone-portrait'} size={17 * s} color={c.text} />
    </View>
  );
  const bar = (
    <View style={styles.track}>
      <View style={[styles.trackFill, { width: `${level ?? 0}%`, backgroundColor: color }]} />
    </View>
  );
  const label = level != null ? `Battery ${level}%` : 'Battery';
  return (
    <Shell onLongPress={onHold} width={width} height={height} label={label} editing={editing} style={styles.between}>
      <View style={styles.rowCenterTight}>
        {badge}
        <Text style={[styles.title, { fontSize: 14 * s }]}>Phone</Text>
        {widget.size === 'medium' && (
          <Text style={[styles.muted, styles.flexRight, { fontSize: 13 * s }]}>
            {battery?.charging ? 'Charging' : ''}
          </Text>
        )}
      </View>
      <Text style={[styles.bigNumber, { fontSize: 44 * s }]}>{level != null ? `${level}%` : '–'}</Text>
      {bar}
    </Shell>
  );
}

// ---------- Suggested apps ----------

function SuggestedWidget({ widget, width, height, apps, editing, onLongPress: onHold }: WidgetProps) {
  const styles = useThemedStyles(makeStyles);
  const count = widget.size === 'large' ? 8 : 4;
  const suggested = useMemo(() => {
    const byPackage = new Map(apps.map((a) => [a.packageName, a]));
    const recent = getRecentApps()
      .map((p) => byPackage.get(p))
      .filter((a): a is InstalledApp => !!a);
    const rest = apps.filter((a) => !recent.includes(a));
    return [...recent, ...rest].slice(0, count);
  }, [apps, count]);

  const cols = widget.size === 'small' ? 2 : 4;
  const rows = Math.ceil(count / cols);
  const pad = 10;
  const header = 22;
  const cellW = (width - pad * 2) / cols;
  const cellH = (height - pad * 2 - header) / rows;
  const showLabels = widget.size !== 'small' && cellH >= 70;
  const tile = Math.max(28, Math.min(cellW - 14, cellH - (showLabels ? 26 : 8), 60));

  return (
    <Shell
      onLongPress={onHold}
      width={width}
      height={height}
      label="Suggested apps"
      editing={editing}
      style={{ padding: pad }}
    >
      <Text numberOfLines={1} style={[styles.suggestedTitle, { fontSize: width < 130 ? 11.5 : 13 }]}>
        Suggested
      </Text>
      <View style={styles.grid} pointerEvents={editing ? 'none' : 'auto'}>
        {suggested.map((a) => (
          <View key={a.packageName} style={{ width: cellW, height: cellH, justifyContent: 'center' }}>
            <InstalledAppIcon app={a} width="100%" tileSize={tile} showLabel={showLabels} />
          </View>
        ))}
      </View>
    </Shell>
  );
}

export function WidgetView(props: WidgetProps) {
  switch (props.widget.type) {
    case 'clock':
      return <ClockWidget {...props} />;
    case 'weather':
      return <WeatherWidget {...props} />;
    case 'calendar':
      return <CalendarWidget {...props} />;
    case 'music':
      return <MusicWidget {...props} />;
    case 'battery':
      return <BatteryWidget {...props} />;
    case 'suggested':
      return <SuggestedWidget {...props} />;
  }
}

const makeStyles = ({ colors: c, style }: LauncherTheme) =>
  StyleSheet.create({
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  flex: { flex: 1, minWidth: 0 },
  flexEnd: { alignItems: 'flex-end', justifyContent: 'center', gap: 2 },
  flexRight: { flex: 1, textAlign: 'right' },
  between: { justifyContent: 'space-between' },
  center: { justifyContent: 'center' },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  row: { flexDirection: 'row', gap: 16 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowCenterTight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  hint: { flex: 1, justifyContent: 'center', gap: 6 },
  hintText: { color: c.text, fontWeight: '600' },
  title: { color: c.text, fontWeight: '600' },
  muted: { color: c.textMuted },
  bigNumber: { color: c.text, fontWeight: '300', letterSpacing: -1 },
  clockBig: { color: c.text, fontWeight: '300', letterSpacing: -1.5 },
  weekday: { color: '#FF6B5E', fontWeight: '700', textTransform: 'uppercase' },
  dayNumber: { color: c.text, fontWeight: '300' },
  calDate: { justifyContent: 'center' },
  event: { borderLeftWidth: 3, borderLeftColor: '#0A84FF', paddingLeft: 8 },
  art: {},
  artEmpty: {
    backgroundColor: '#FF375F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  transport: { flexDirection: 'row', alignItems: 'center' },
  mt8: { marginTop: 8 },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: style === 'soft' ? c.fillStrong : 'rgba(255,255,255,0.25)',
    marginTop: 8,
    overflow: 'hidden',
  },
  trackFill: { height: 4, borderRadius: 2, backgroundColor: style === 'soft' ? c.accent : c.text },
  batteryBadge: { alignItems: 'center', justifyContent: 'center' },
  suggestedTitle: {
    color: c.text,
    fontSize: 13,
    fontWeight: '600',
    height: 22,
    paddingLeft: 4,
  },
  grid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
  },
});
