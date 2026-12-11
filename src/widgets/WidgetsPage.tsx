import Ionicons from '@expo/vector-icons/Ionicons';
import * as IntentLauncher from 'expo-intent-launcher';
import { useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import type { InstalledApp } from '../../modules/launcher-kit';
import { Glass } from '../components/Glass';
import { InstalledAppIcon } from '../components/InstalledAppIcon';
import { getRecentApps } from '../recentApps';
import { describeWeather, useBattery, useNextEvent, useNowPlaying, useWeather } from './useWidgetData';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TEXT = '#FFFFFF';
const MUTED = 'rgba(255,255,255,0.72)';
const GAP = 12;

function Widget({
  width,
  height,
  onPress,
  label,
  tint,
  children,
  style,
}: {
  width: number;
  height: number;
  onPress?: () => void;
  label?: string;
  tint?: string;
  children: ReactNode;
  style?: object;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Glass radius={28} tint={tint} intensity={1.1} style={[{ width, height, padding: 16 }, style]}>
        {children}
      </Glass>
    </Pressable>
  );
}

function Hint({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.hint}>
      <Ionicons name={icon} size={22} color={TEXT} />
      <Text style={styles.hintText}>{text}</Text>
    </View>
  );
}

function WeatherWidget({ size, active }: { size: number; active: boolean }) {
  const { state, request } = useWeather(active);
  if (state.kind !== 'ready') {
    const text = {
      unavailable: 'Weather works in the Android build',
      'needs-permission': 'Tap to show local weather',
      loading: 'Loading weather…',
      'no-location': 'Location not found yet. Tap to try again',
      error: "Couldn't load weather. Tap to retry",
    }[state.kind];
    return (
      <Widget width={size} height={size} onPress={request} label="Weather" tint="#2F6BFF">
        <Hint icon="partly-sunny" text={text} />
      </Widget>
    );
  }
  const w = state.weather;
  const d = describeWeather(w.code);
  return (
    <Widget width={size} height={size} onPress={request} label={`Weather: ${w.temp} degrees, ${d.label}`} tint="#2F6BFF" style={styles.between}>
      <Text numberOfLines={1} style={styles.small}>
        {w.place ?? 'Here'}
      </Text>
      <Text style={styles.bigNumber}>{w.temp}°</Text>
      <View>
        <Ionicons name={d.icon as IconName} size={18} color={TEXT} />
        <Text numberOfLines={1} style={styles.small}>
          {d.label}
        </Text>
        <Text style={styles.tiny}>
          H:{w.high}° L:{w.low}°
        </Text>
      </View>
    </Widget>
  );
}

function CalendarWidget({ size, active }: { size: number; active: boolean }) {
  const { state, request } = useNextEvent(active);
  const now = new Date();
  const openCalendar = () =>
    IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: `content://com.android.calendar/time/${Date.now()}`,
    }).catch(() => {});
  const event = state.kind === 'ready' ? state.event : null;
  const when = event
    ? event.allDay
      ? 'All day'
      : new Date(event.begin).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';
  const sameDay = event && new Date(event.begin).toDateString() === now.toDateString();
  const day = event && !sameDay ? new Date(event.begin).toLocaleDateString([], { weekday: 'short' }) + ' ' : '';

  return (
    <Widget
      width={size}
      height={size}
      onPress={state.kind === 'needs-permission' ? request : openCalendar}
      label="Calendar"
    >
      <Text style={styles.weekday}>{now.toLocaleDateString([], { weekday: 'long' })}</Text>
      <Text style={styles.dayNumber}>{now.getDate()}</Text>
      <View style={styles.eventBox}>
        {state.kind === 'needs-permission' ? (
          <Text style={styles.tiny}>Tap to show your next event</Text>
        ) : event ? (
          <View style={styles.event}>
            <Text numberOfLines={1} style={styles.eventTitle}>
              {event.title || 'Event'}
            </Text>
            <Text numberOfLines={1} style={styles.tiny}>
              {day}
              {when}
            </Text>
          </View>
        ) : state.kind === 'ready' ? (
          <Text style={styles.tiny}>No more events this week</Text>
        ) : null}
      </View>
    </Widget>
  );
}

function MusicWidget({ width, active }: { width: number; active: boolean }) {
  const music = useNowPlaying(active);
  const p = music.playing;
  const progress = p && p.duration > 0 ? Math.min(1, p.position / p.duration) : 0;

  if (music.access === false) {
    return (
      <Widget width={width} height={92} onPress={music.requestAccess} label="Music" style={styles.musicRow}>
        <View style={[styles.art, styles.artEmpty]}>
          <Ionicons name="musical-notes" size={26} color={TEXT} />
        </View>
        <Text style={[styles.hintText, styles.flex]}>Tap to show what&apos;s playing (needs notification access)</Text>
      </Widget>
    );
  }
  return (
    <Widget width={width} height={92} label="Music" style={styles.musicRow}>
      {p?.art ? (
        <Image source={{ uri: p.art }} style={styles.art} />
      ) : (
        <View style={[styles.art, styles.artEmpty]}>
          <Ionicons name="musical-notes" size={26} color={TEXT} />
        </View>
      )}
      <View style={styles.flex}>
        <Text numberOfLines={1} style={styles.songTitle}>
          {p?.title || 'Not playing'}
        </Text>
        <Text numberOfLines={1} style={styles.tiny}>
          {p?.artist || (p ? '' : 'Play music in any app')}
        </Text>
        <View style={styles.track}>
          <View style={[styles.trackFill, { width: `${progress * 100}%` }]} />
        </View>
      </View>
      {p && (
        <View style={styles.transport}>
          <Pressable accessibilityLabel="Previous" hitSlop={8} onPress={() => music.control('previous')}>
            <Ionicons name="play-skip-back" size={22} color={TEXT} />
          </Pressable>
          <Pressable accessibilityLabel={p.playing ? 'Pause' : 'Play'} hitSlop={8} onPress={() => music.control(p.playing ? 'pause' : 'play')}>
            <Ionicons name={p.playing ? 'pause' : 'play'} size={26} color={TEXT} />
          </Pressable>
          <Pressable accessibilityLabel="Next" hitSlop={8} onPress={() => music.control('next')}>
            <Ionicons name="play-skip-forward" size={22} color={TEXT} />
          </Pressable>
        </View>
      )}
    </Widget>
  );
}

function BatteryWidget({ size, active }: { size: number; active: boolean }) {
  const battery = useBattery(active);
  const level = battery?.batteryLevel ?? null;
  const color = level != null && level <= 20 ? '#FF453A' : '#30D158';
  return (
    <Widget width={size} height={size} label={level != null ? `Battery ${level}%` : 'Battery'} style={styles.between}>
      <View style={styles.batteryTop}>
        <View style={[styles.batteryBadge, { backgroundColor: color }]}>
          <Ionicons name={battery?.charging ? 'battery-charging' : 'phone-portrait'} size={18} color={TEXT} />
        </View>
        <Text style={styles.small}>Phone</Text>
      </View>
      <Text style={styles.bigNumber}>{level != null ? `${level}%` : '–'}</Text>
      <View>
        <View style={styles.track}>
          <View style={[styles.trackFill, { width: `${level ?? 0}%`, backgroundColor: color }]} />
        </View>
        <Text style={[styles.tiny, styles.mt6]}>{battery?.charging ? 'Charging' : 'Battery'}</Text>
      </View>
    </Widget>
  );
}

function SuggestedApps({ size, apps }: { size: number; apps: InstalledApp[] }) {
  const suggested = useMemo(() => {
    const byPackage = new Map(apps.map((a) => [a.packageName, a]));
    const recent = getRecentApps()
      .map((p) => byPackage.get(p))
      .filter((a): a is InstalledApp => !!a);
    const rest = apps.filter((a) => !recent.includes(a));
    return [...recent, ...rest].slice(0, 4);
    // Recompute when the app list changes (recents are read fresh each time).
  }, [apps]);
  return (
    <Widget width={size} height={size} label="Suggested apps" style={styles.suggested}>
      <Text style={styles.small}>Suggested</Text>
      <View style={styles.suggestedGrid}>
        {suggested.map((a) => (
          <View key={a.packageName} style={styles.suggestedCell}>
            <InstalledAppIcon app={a} width="100%" showLabel={false} />
          </View>
        ))}
      </View>
    </Widget>
  );
}

/**
 * The widgets page, left of the first home page (or the home screen itself in
 * the Drawer layout): weather, calendar, music, battery and suggested apps on
 * clear glass, sized to fit the space without scrolling.
 */
export function WidgetsPage({ apps, active }: { apps: InstalledApp[]; active: boolean }) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const onLayout = (e: LayoutChangeEvent) => setBox(e.nativeEvent.layout);

  const width = box.width - 40;
  const square = Math.max(110, Math.min((width - GAP) / 2, (box.height - 92 - GAP * 2 - 16) / 2, 170));

  return (
    <View style={styles.page} onLayout={onLayout}>
      {box.width > 0 && (
        <View style={{ width: square * 2 + GAP, gap: GAP }}>
          <View style={styles.row}>
            <WeatherWidget size={square} active={active} />
            <CalendarWidget size={square} active={active} />
          </View>
          <MusicWidget width={square * 2 + GAP} active={active} />
          <View style={styles.row}>
            <BatteryWidget size={square} active={active} />
            <SuggestedApps size={square} apps={apps} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  row: { flexDirection: 'row', gap: GAP },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between' },
  hint: { flex: 1, justifyContent: 'center', gap: 8 },
  hintText: { color: TEXT, fontSize: 13.5, fontWeight: '600', lineHeight: 18 },
  small: { color: TEXT, fontSize: 14, fontWeight: '600' },
  tiny: { color: MUTED, fontSize: 12.5 },
  mt6: { marginTop: 6 },
  bigNumber: { color: TEXT, fontSize: 44, fontWeight: '300', letterSpacing: -1 },
  weekday: { color: '#FF6B5E', fontSize: 13, fontWeight: '700', textTransform: 'uppercase' },
  dayNumber: { color: TEXT, fontSize: 44, fontWeight: '300', lineHeight: 50 },
  eventBox: { flex: 1, justifyContent: 'flex-end' },
  event: { borderLeftWidth: 3, borderLeftColor: '#0A84FF', paddingLeft: 8 },
  eventTitle: { color: TEXT, fontSize: 13.5, fontWeight: '600' },
  musicRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  art: { width: 64, height: 64, borderRadius: 16 },
  artEmpty: { backgroundColor: '#FF375F', alignItems: 'center', justifyContent: 'center' },
  songTitle: { color: TEXT, fontSize: 15, fontWeight: '600' },
  track: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 8, overflow: 'hidden' },
  trackFill: { height: 4, borderRadius: 2, backgroundColor: TEXT },
  transport: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  batteryTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  batteryBadge: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  suggested: { paddingHorizontal: 8, paddingTop: 12, paddingBottom: 8 },
  suggestedGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'space-around' },
  suggestedCell: { width: '50%', alignItems: 'center' },
});
