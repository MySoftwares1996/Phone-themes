import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { launchIntent, openClockApp } from '../launch';
import { shortTime } from '../components/Clock';
import { Glass } from '../components/Glass';
import { InstalledAppIcon, openApp } from '../components/InstalledAppIcon';
import { LauncherKit, type Contact, type InstalledApp, type RecentCall } from '../../modules/launcher-kit';
import { avatarColors, formatWhen, initials, placeCall } from '../dialer/useCalls';
import { useMinute } from '../hooks/useMinute';
import { useNotifications } from '../hooks/useNotifications';
import { getRecentApps } from '../recentApps';
import { describeWeather, lastMusic, useBattery, useNextEvent, useNowPlaying, useWeather, type Weather } from './useWidgetData';
import {
  WEIGHT_KEY,
  fromDisplay,
  formatWeight,
  noteKey,
  toDisplay,
  useStored,
  usesPounds,
  withEntry,
  type WeightEntry,
} from './personalData';
import { widgetRadius, type PlacedWidget } from './widgetLayout';
import { HostedWidget } from './HostedWidget';
import { noted } from '../support/errorLog';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Colors = readonly [string, string, ...string[]];

const TEXT = '#FFFFFF';
const MUTED = 'rgba(255,255,255,0.74)';
const INK = '#111114';
const INK_MUTED = '#6B6B70';
const RED = '#FF3B30';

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


/**
 * The frame of every widget: lit glass by default, or a solid card (`bg`, a gradient) for the widgets that
 * look like what they show (the sky, a date page, a note). A soft shadow lifts it off the wallpaper.
 * `decor` is drawn behind the content (a sun glow, blurred album art).
 */
function Shell({
  width,
  height,
  bg,
  light,
  decor,
  onPress,
  label,
  editing,
  onLongPress,
  style,
  children,
}: {
  width: number;
  height: number;
  bg?: Colors;
  /** A light card (calendar, notes): a darker rim. */
  light?: boolean;
  decor?: ReactNode;
  onPress?: () => void;
  label: string;
  editing?: boolean;
  onLongPress?: () => void;
  style?: object;
  children: ReactNode;
}) {
  const pad = Math.max(12, Math.min(15, width * 0.09));
  const radius = widgetRadius(height);
  const body = bg ? (
    <View style={[{ width, height, padding: pad, borderRadius: radius, overflow: 'hidden', backgroundColor: bg[bg.length - 1] }, style]}>
      <LinearGradient
        pointerEvents="none"
        colors={bg}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {decor}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, light ? styles.rimLight : styles.rim, { borderRadius: radius }]} />
      {children}
    </View>
  ) : (
    <Glass radius={radius} intensity={1.1} style={[{ width, height, padding: pad }, style]}>
      {decor}
      {children}
    </Glass>
  );
  const framed = <View style={[styles.shadow, { borderRadius: radius }]}>{body}</View>;
  if (editing)
    return (
      <View accessibilityLabel={label} pointerEvents="none">
        {framed}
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
      {framed}
    </Pressable>
  );
}

/** The small title line on top of a widget. */
function Cap({ text, color = TEXT, s, icon }: { text: string; color?: string; s: number; icon?: IconName }) {
  return (
    <View style={styles.capRow}>
      {icon && <Ionicons name={icon} size={11 * s} color={color} />}
      <Text numberOfLines={1} style={[styles.cap, { color, fontSize: 11 * s }]}>
        {text}
      </Text>
    </View>
  );
}

/** A white pill at the bottom of an empty widget: the one thing to do. */
function Action({ text, color, s, bg }: { text: string; color: string; s: number; bg?: string }) {
  return (
    <View style={[styles.action, { paddingVertical: 7 * s, borderRadius: 12 * s }, bg ? { backgroundColor: bg } : null]}>
      <Text numberOfLines={1} style={[styles.actionText, { color, fontSize: 12.5 * s }]}>
        {text}
      </Text>
    </View>
  );
}

// ---------- Analog dial (clock, world clock) ----------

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

function ClockWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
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
          <Text numberOfLines={1} style={[styles.weekday, { color: '#FF9F0A', fontSize: 12 * s }]}>
            {weekday}
          </Text>
          <Text numberOfLines={1} style={[styles.title, { fontSize: 16 * s }]}>
            {date}
          </Text>
          <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.clockBig, { fontSize: 40 * s, marginTop: 2 }]}>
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

// ---------- Weather ----------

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

function WeatherWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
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

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** This month as a small grid, today in a red circle. */
function MiniMonth({ now, width, height, s }: { now: Date; width: number; height: number; s: number }) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array.from({ length: first }, () => null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const rows = Math.ceil(cells.length / 7);
  const cellW = width / 7;
  const head = 14 * s;
  const cellH = Math.min(16 * s, (height - head * 2) / rows);
  const font = Math.min(9.5 * s, cellH * 0.62);
  const today = now.getDate();
  return (
    <View style={{ width }}>
      <Text numberOfLines={1} style={[styles.weekday, { color: RED, fontSize: 10 * s, height: head }]}>
        {now.toLocaleDateString([], { month: 'long' })}
      </Text>
      <View style={styles.monthGrid}>
        {DAY_LETTERS.map((l, i) => (
          <Text key={`h${i}`} style={[styles.monthHead, { width: cellW, height: head, fontSize: font }]}>
            {l}
          </Text>
        ))}
        {cells.map((n, i) => (
          <View key={i} style={[styles.centerBoth, { width: cellW, height: cellH }]}>
            {n != null &&
              (n === today ? (
                <View style={[styles.todayDot, { width: cellH * 0.95, height: cellH * 0.95, borderRadius: cellH }]}>
                  <Text style={[styles.todayText, { fontSize: font }]}>{n}</Text>
                </View>
              ) : (
                <Text style={[styles.monthDay, { fontSize: font }]}>{n}</Text>
              ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const timeOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function CalendarWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const { state, request } = useNextEvent(active);
  const now = useMinute(active);
  const s = scaleOf(height);
  const openCalendar = () =>
    launchIntent('android.intent.action.VIEW', {
      data: `content://com.android.calendar/time/${now.getTime()}`,
    }).catch(noted('widgets'));
  const event = state.kind === 'ready' ? state.event : null;
  const today = !!event && new Date(event.begin).toDateString() === now.toDateString();
  const when = event ? (event.allDay ? 'All day' : event.end > event.begin && today ? `${timeOf(event.begin)} – ${timeOf(event.end)}` : timeOf(event.begin)) : '';

  const eventView =
    state.kind === 'needs-permission' ? (
      <Action text="Show events" color={RED} s={s} bg="#EFEFF3" />
    ) : event && today ? (
      <View style={styles.eventRow}>
        <View style={styles.eventBar} />
        <View style={styles.flex}>
          <Text numberOfLines={widget.size === 'medium' ? 2 : 1} style={[styles.eventTitle, { fontSize: 12.5 * s }]}>
            {event.title || 'Event'}
          </Text>
          <Text numberOfLines={1} style={[styles.inkMuted, { fontSize: 11.5 * s }]}>
            {when}
          </Text>
        </View>
      </View>
    ) : state.kind === 'ready' ? (
      <View>
        <Text numberOfLines={1} style={[styles.inkMuted, { fontSize: 11.5 * s }]}>
          No more events today
        </Text>
        {event && (
          <Text numberOfLines={1} style={[styles.inkMuted, { fontSize: 11 * s, marginTop: 2 }]}>
            {new Date(event.begin).toLocaleDateString([], { weekday: 'short' })} · {event.title || 'Event'}
          </Text>
        )}
      </View>
    ) : null;

  const onPress = state.kind === 'needs-permission' ? request : openCalendar;
  const shell = {
    onLongPress: onHold,
    width,
    height,
    onPress,
    label: 'Calendar',
    editing,
    bg: ['#FFFFFF', '#F5F5F7'] as const,
    light: true,
  };
  const page = (big: number) => (
    <>
      <Text numberOfLines={1} style={[styles.weekday, { color: RED, fontSize: 11 * s }]}>
        {now.toLocaleDateString([], { weekday: 'long' })}
      </Text>
      <Text style={[styles.pageNumber, { fontSize: big * s, lineHeight: big * 1.08 * s }]}>{now.getDate()}</Text>
    </>
  );
  if (widget.size === 'medium') {
    const pad = Math.max(12, Math.min(15, width * 0.09));
    const half = (width - pad * 2) / 2;
    return (
      <Shell {...shell} style={styles.row}>
        <View style={[styles.flex, styles.between]}>
          <View>{page(38)}</View>
          {eventView}
        </View>
        <MiniMonth now={now} width={half - 8} height={height - pad * 2} s={s} />
      </Shell>
    );
  }
  return (
    <Shell {...shell} style={styles.between}>
      <View>{page(44)}</View>
      {eventView}
    </Shell>
  );
}

// ---------- Music ----------

function MusicWidget({ widget, width, height, active, apps, editing, onLongPress: onHold }: WidgetProps) {
  const music = useNowPlaying(active);
  const s = scaleOf(height);
  const p = music.playing;
  const medium = widget.size === 'medium';
  const artSize = medium ? height - 26 : 54 * s;
  const radius = artSize * 0.16;
  const appLabel = (pkg?: string) => apps.find((a) => a.packageName === pkg)?.label;

  const artTile = (uri?: string | null) =>
    uri ? (
      <Image source={{ uri }} style={[styles.art, { width: artSize, height: artSize, borderRadius: radius }]} />
    ) : (
      <View style={[styles.art, { width: artSize, height: artSize, borderRadius: radius, overflow: 'hidden' }]}>
        <LinearGradient colors={['#FF375F', '#FF6A3D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.centerBoth]}>
          <Ionicons name="musical-notes" size={artSize * 0.42} color={TEXT} />
        </LinearGradient>
      </View>
    );

  const playCircle = (playing: boolean, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={playing ? 'Pause' : 'Play'}
      hitSlop={8}
      disabled={editing}
      onPress={onPress}
      style={({ pressed }) => [styles.playCircle, { width: 40 * s, height: 40 * s, borderRadius: 20 * s }, pressed && styles.pressed]}
    >
      <Ionicons name={playing ? 'pause' : 'play'} size={18 * s} color={INK} style={!playing && styles.playNudge} />
    </Pressable>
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
        style={medium ? styles.rowCenter : styles.between}
      >
        {artTile(null)}
        <View style={medium ? styles.flex : undefined}>
          <Text numberOfLines={2} style={[styles.title, { fontSize: 13.5 * s, marginBottom: 8 }]}>
            {"See what's playing"}
          </Text>
          <Action text="Allow access" color="#C2308A" s={s} />
        </View>
      </Shell>
    );
  }

  if (!p) {
    const last = lastMusic();
    const name = appLabel(last?.packageName);
    const resume = () => (last?.packageName ? openApp(last.packageName) : undefined);
    return (
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={resume}
        label="Music"
        editing={editing}
        style={medium ? styles.rowCenter : styles.between}
      >
        {medium ? (
          artTile(null)
        ) : (
          <View style={styles.rowBetween}>
            {artTile(null)}
            {name && playCircle(false, resume)}
          </View>
        )}
        <View style={medium ? styles.flex : undefined}>
          <Cap text="NOT PLAYING" color="rgba(255,255,255,0.7)" s={s} />
          <Text numberOfLines={1} style={[styles.title, { fontSize: 14.5 * s, marginTop: 3 }]}>
            {name ? `Resume ${name}` : 'Nothing playing'}
          </Text>
          <Text numberOfLines={1} style={[styles.muted, { fontSize: 12 * s }]}>
            {last?.title && name ? `Last played: ${last.title}` : 'Play music in any app'}
          </Text>
          {medium && name && <View style={styles.mt8}>{playCircle(false, resume)}</View>}
        </View>
      </Shell>
    );
  }

  // The card takes the album's colours: the art itself, blurred and dimmed, fills the background.
  const decor = p.art ? (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={{ uri: p.art }} blurRadius={28} style={[StyleSheet.absoluteFill, styles.artBlur]} />
      <LinearGradient colors={['rgba(0,0,0,0.18)', 'rgba(0,0,0,0.5)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
    </View>
  ) : undefined;
  const caption = (appLabel(p.packageName) ?? 'Music').toUpperCase();
  const toggle = () => music.control(p.playing ? 'pause' : 'play');
  const shell = {
    onLongPress: onHold,
    width,
    height,
    onPress: () => openApp(p.packageName),
    label: `Music: ${p.title || 'playing'}`,
    editing,
    bg: ['#7A2140', '#3B1D5C', '#1E2A52'] as const,
    decor,
  };
  const titles = (
    <>
      <Text numberOfLines={1} style={[styles.title, styles.bold, { fontSize: 14.5 * s }]}>
        {p.title || 'Unknown'}
      </Text>
      <Text numberOfLines={1} style={[styles.muted, { fontSize: 12 * s }]}>
        {p.artist}
      </Text>
    </>
  );
  if (medium) {
    return (
      <Shell {...shell} style={styles.rowCenter}>
        {artTile(p.art)}
        <View style={[styles.flex, styles.musicCol]}>
          <View>
            <Cap text={caption} color="rgba(255,255,255,0.75)" s={s} icon={p.playing ? 'play' : 'pause'} />
            <View style={styles.mt4}>{titles}</View>
          </View>
          <View style={styles.transport}>
            <Pressable accessibilityLabel="Previous" hitSlop={10} disabled={editing} onPress={() => music.control('previous')}>
              <Ionicons name="play-skip-back" size={21 * s} color={TEXT} />
            </Pressable>
            {playCircle(p.playing, toggle)}
            <Pressable accessibilityLabel="Next" hitSlop={10} disabled={editing} onPress={() => music.control('next')}>
              <Ionicons name="play-skip-forward" size={21 * s} color={TEXT} />
            </Pressable>
          </View>
        </View>
      </Shell>
    );
  }
  return (
    <Shell {...shell} style={styles.between}>
      <View style={styles.rowBetween}>
        {artTile(p.art)}
        {playCircle(p.playing, toggle)}
      </View>
      <View>{titles}</View>
    </Shell>
  );
}

// ---------- Battery ----------

/**
 * A progress ring without SVG: each half of the circle shows a half-ring (a circle bordered on two sides),
 * rotated and clipped to that half.
 */
function Ring({ size, stroke, pct, color, children }: { size: number; stroke: number; pct: number; color: string; children?: ReactNode }) {
  const p = Math.max(0, Math.min(1, pct));
  const half = (side: 'right' | 'left', rotation: number) => (
    <View style={[styles.ringClip, { width: size / 2, height: size, left: side === 'right' ? size / 2 : 0 }]}>
      <View
        style={{
          position: 'absolute',
          left: side === 'right' ? -size / 2 : 0,
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: stroke,
          borderTopColor: color,
          borderRightColor: color,
          borderBottomColor: 'transparent',
          borderLeftColor: 'transparent',
          transform: [{ rotate: `${rotation}deg` }],
        }}
      />
    </View>
  );
  return (
    <View style={{ width: size, height: size }}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: stroke, borderColor: 'rgba(255,255,255,0.16)' }]} />
      {p > 0 && half('right', p >= 0.5 ? 45 : 360 * p - 135)}
      {p > 0.5 && half('left', 360 * p - 135)}
      <View style={[StyleSheet.absoluteFill, styles.centerBoth]}>{children}</View>
    </View>
  );
}

const ringColor = (level: number | null, charging?: boolean) =>
  level != null && level <= 20 && !charging ? '#FF453A' : '#30D158';

function BatteryWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const battery = useBattery(active);
  const s = scaleOf(height);
  const level = battery?.batteryLevel ?? null;
  const buds = battery?.buds ?? null;
  const medium = widget.size === 'medium';
  const status = battery?.charging
    ? level === 100
      ? 'Fully charged'
      : 'Charging'
    : battery?.hoursLeft != null
      ? battery.hoursLeft >= 1
        ? `About ${battery.hoursLeft} h left`
        : 'Less than 1 h left'
      : level != null && level <= 20
        ? 'Low battery'
        : 'Phone battery';
  const ring = (medium ? 62 : 52) * s;
  const stroke = Math.max(4, ring * 0.1);
  const devices: { key: string; icon: IconName; name: string; level: number | null; charging?: boolean }[] = [
    { key: 'phone', icon: battery?.charging ? 'flash' : 'phone-portrait', name: 'Phone', level, charging: battery?.charging },
  ];
  if (buds != null) devices.push({ key: 'buds', icon: 'headset', name: 'Earbuds', level: buds });
  const label = `Battery ${level ?? '–'}%${buds != null ? `, earbuds ${buds}%` : ''}. ${status}`;

  if (devices.length === 1 && !medium) {
    return (
      <Shell onLongPress={onHold} width={width} height={height} label={label} editing={editing} style={styles.between}>
        <View style={styles.rowCenter}>
          <Ring size={ring} stroke={stroke} pct={(level ?? 0) / 100} color={ringColor(level, battery?.charging)}>
            <Ionicons name={devices[0].icon} size={ring * 0.36} color={TEXT} />
          </Ring>
        </View>
        <View>
          <Text style={[styles.bigNumber, styles.bold, { fontSize: 30 * s }]}>{level != null ? `${level}%` : '–'}</Text>
          <Text numberOfLines={1} style={[styles.muted, { fontSize: 11.5 * s }]}>
            {status}
          </Text>
        </View>
      </Shell>
    );
  }
  return (
    <Shell onLongPress={onHold} width={width} height={height} label={label} editing={editing} style={medium ? styles.rowCenter : styles.between}>
      <View style={[styles.ringRow, { gap: (medium ? 18 : 10) * s }]}>
        {devices.map((d) => (
          <View key={d.key} style={styles.ringCell}>
            <Ring size={ring} stroke={stroke} pct={(d.level ?? 0) / 100} color={ringColor(d.level, d.charging)}>
              <Ionicons name={d.icon} size={ring * 0.36} color={TEXT} />
            </Ring>
            <Text style={[styles.title, styles.bold, { fontSize: 15 * s, marginTop: 5 }]}>{d.level != null ? `${d.level}%` : '–'}</Text>
            {medium && <Text style={[styles.muted, { fontSize: 11 * s }]}>{d.name}</Text>}
          </View>
        ))}
      </View>
      {medium ? (
        <View style={[styles.flex, styles.flexEnd]}>
          <Text style={[styles.bigNumber, { fontSize: 34 * s }]}>{level != null ? `${level}%` : '–'}</Text>
          <Text numberOfLines={2} style={[styles.muted, styles.right, { fontSize: 12 * s }]}>
            {status}
          </Text>
        </View>
      ) : (
        <Text numberOfLines={1} style={[styles.muted, { fontSize: 11 * s }]}>
          {status}
        </Text>
      )}
    </Shell>
  );
}

// ---------- Suggested apps ----------

function SuggestedWidget({ widget, width, height, apps, editing, onLongPress: onHold }: WidgetProps) {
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
  const pad = 12;
  const header = 18;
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
      <View style={{ height: header, paddingLeft: 2 }}>
        <Cap text="SUGGESTIONS" s={1} />
      </View>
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



// ---------- App, world clock, favourites, recent calls ----------

/** Any installed app: its icon, its latest notification, and one tap to open it. */
function AppWidget({ widget, width, height, active, apps, editing, onLongPress: onHold }: WidgetProps) {
  const app = apps.find((a) => a.packageName === widget.app);
  const { items } = useNotifications(active);
  if (!app) {
    return (
      <Shell width={width} height={height} label="App" editing={editing} onLongPress={onHold}>
        <View style={styles.hint}>
          <Ionicons name="grid" size={26} color={MUTED} />
          <Text style={styles.hintText}>App not installed</Text>
        </View>
      </Shell>
    );
  }
  const mine = items.filter((n) => n.packageName === app.packageName).sort((a, b) => b.postTime - a.postTime);
  const latest = mine[0];
  const wide = widget.size !== 'small';
  const tile = Math.min(64, height - 40);
  return (
    <Shell
      width={width}
      height={height}
      label={app.label}
      editing={editing}
      onLongPress={onHold}
      onPress={() => openApp(app.packageName)}
    >
      <View style={wide ? styles.rowCenter : styles.between}>
        <View pointerEvents="none">
          <InstalledAppIcon app={app} width={tile} tileSize={tile} showLabel={false} />
        </View>
        {wide ? (
          <View style={styles.flex}>
            <Text numberOfLines={1} style={[styles.title, { fontSize: 16 }]}>
              {app.label}
            </Text>
            {latest ? (
              <>
                <Text numberOfLines={1} style={[styles.title, { fontSize: 13, marginTop: 4 }]}>
                  {latest.title}
                </Text>
                <Text numberOfLines={2} style={[styles.muted, { fontSize: 13 }]}>
                  {latest.text}
                </Text>
              </>
            ) : (
              <Text numberOfLines={2} style={[styles.muted, { fontSize: 13, marginTop: 4 }]}>
                No new notifications
              </Text>
            )}
          </View>
        ) : (
          <View>
            <Text numberOfLines={1} style={[styles.title, { fontSize: 14 }]}>
              {app.label}
            </Text>
            <Text numberOfLines={1} style={[styles.muted, { fontSize: 12 }]}>
              {mine.length > 0 ? `${mine.length} new` : 'Tap to open'}
            </Text>
          </View>
        )}
      </View>
    </Shell>
  );
}

export const CITIES: { name: string; zone: string }[] = [
  { name: 'New York', zone: 'America/New_York' },
  { name: 'London', zone: 'Europe/London' },
  { name: 'Dubai', zone: 'Asia/Dubai' },
  { name: 'Tokyo', zone: 'Asia/Tokyo' },
];

export function cityTime(now: Date, zone: string) {
  try {
    // The phone's own way of writing the time (its language, 12 or 24 hours), not always the American one.
    const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: zone }).format(now);
    // Whole dates compared (year, month, day), so a month's end ("31st there, 1st here") isn't read as tomorrow.
    const [m, d, y] = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: zone })
      .format(now)
      .split('/')
      .map(Number);
    const there = y * 10000 + m * 100 + d;
    const here = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    const offset = !there || there === here ? 'Today' : there > here ? 'Tomorrow' : 'Yesterday';
    return { time, offset };
  } catch {
    return { time: '—', offset: '' };
  }
}

/** The time in a zone as numbers, and how far it is from here ("Today", "−5:30", "Yesterday"). */
export function zoneClock(now: Date, zone: string) {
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

function WorldClockWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const now = useMinute(active);
  const s = scaleOf(height);
  const wide = widget.size !== 'small';
  const list = CITIES;
  const pad = Math.max(12, Math.min(15, width * 0.09));
  const dial = wide
    ? Math.min((width - pad * 2) / 4 - 14, height - pad * 2 - 34 * s)
    : Math.min((width - pad * 2) / 2 - 16, (height - pad * 2) / 2 - 16 * s);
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
      {list.map((c) => {
        const t = zoneClock(now, c.zone);
        return (
          <View key={c.name} style={[styles.worldCell, { width: wide ? '25%' : '50%' }]}>
            <Dial size={dial} hour={t?.hour ?? 0} minute={t?.minute ?? 0} dark={t?.night} />
            <Text numberOfLines={1} style={[styles.title, styles.bold, { fontSize: 11 * s, marginTop: 4 }]}>
              {c.name}
            </Text>
            {wide && (
              <Text numberOfLines={1} style={[styles.muted, { fontSize: 10 * s }]}>
                {t?.offset ?? ''}
              </Text>
            )}
          </View>
        );
      })}
    </Shell>
  );
}

/** Starred contacts as round coloured avatars: tap to call. Needs the Contacts permission the Phone app asks for. */
function FavouritesWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const [people, setPeople] = useState<Contact[]>([]);
  const s = scaleOf(height);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    LauncherKit?.getContactsAsync()
      .then((all) => {
        if (!alive) return;
        const starred = all.filter((c) => c.starred);
        setPeople((starred.length ? starred : all).slice(0, 4));
      })
      .catch(noted('widgets'));
    return () => {
      alive = false;
    };
  }, [active]);
  const wide = widget.size !== 'small';
  const cols = wide ? 4 : 2;
  const pad = Math.max(12, Math.min(15, width * 0.09));
  const size = Math.max(30, Math.min(wide ? 58 : 44, (width - pad * 2) / cols - 12, (height - pad * 2) / (wide ? 1 : 2) - (wide ? 22 : 8)));
  return (
    <Shell width={width} height={height} label="Favourites" editing={editing} onLongPress={onHold}>
      {people.length === 0 ? (
        <View style={styles.hint}>
          <Cap text="FAVOURITES" color="#FFD60A" s={s} icon="star" />
          <Text style={[styles.muted, { fontSize: 12.5 * s }]}>Open Phone once and allow Contacts</Text>
        </View>
      ) : (
        <View style={[styles.grid, styles.favGrid]} pointerEvents={editing ? 'none' : 'auto'}>
          {people.map((c) => {
            const [from, to] = avatarColors(c.name);
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`Call ${c.name}`}
                onPress={() => c.numbers[0] && placeCall(c.numbers[0].number)}
                style={({ pressed }) => [{ width: (width - pad * 2) / cols, alignItems: 'center', gap: 4 }, pressed && styles.pressed]}
              >
                <View style={[styles.avatarShadow, { width: size, height: size, borderRadius: size / 2 }]}>
                  <LinearGradient
                    colors={[from, to]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.centerBoth, { width: size, height: size, borderRadius: size / 2 }]}
                  >
                    <Text style={[styles.avatarText, { fontSize: size * 0.38 }]}>{initials(c.name)}</Text>
                  </LinearGradient>
                </View>
                {wide && (
                  <Text numberOfLines={1} style={[styles.title, { fontSize: 11 * s, fontWeight: '500' }]}>
                    {c.name.split(' ')[0]}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </Shell>
  );
}

const CALL_MARK: Record<RecentCall['type'], string> = {
  incoming: '↙',
  outgoing: '↗',
  missed: '✕ missed ·',
  declined: '✕ declined ·',
};

/** The latest calls; missed ones in red. Tap a row to call back. Needs the Call log permission the Phone app asks for. */
function CallsWidget({ widget, width, height, active, editing, onLongPress: onHold }: WidgetProps) {
  const [calls, setCalls] = useState<RecentCall[]>([]);
  const s = scaleOf(widget.size === 'large' ? 160 : height);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    LauncherKit?.getRecentCallsAsync(8)
      .then((r) => alive && setCalls(r))
      .catch(noted('widgets'));
    return () => {
      alive = false;
    };
  }, [active]);
  const twoLine = widget.size !== 'medium';
  const rows = widget.size === 'large' ? 7 : widget.size === 'medium' ? 4 : 3;
  const missed = calls.filter((c) => c.type === 'missed').length;
  return (
    <Shell width={width} height={height} label="Recent calls" editing={editing} onLongPress={onHold}>
      <View style={styles.rowBetween}>
        <Cap text="RECENTS" color="#30D158" s={s} icon="call" />
        {missed > 0 && <Text style={[styles.title, { fontSize: 11 * s, color: '#FF453A' }]}>{missed} missed</Text>}
      </View>
      {calls.length === 0 ? (
        <View style={styles.hint}>
          <Text style={[styles.muted, { fontSize: 12.5 * s }]}>No calls yet, or open Phone once and allow Call log</Text>
        </View>
      ) : (
        <View style={styles.callList} pointerEvents={editing ? 'none' : 'auto'}>
          {calls.slice(0, rows).map((c) => {
            const bad = c.type === 'missed' || c.type === 'declined';
            const name = c.name || c.number || 'Unknown';
            const when = `${CALL_MARK[c.type]} ${formatWhen(c.date)}`;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={`Call ${name}`}
                onPress={() => c.number && placeCall(c.number)}
                style={({ pressed }) => [twoLine ? undefined : styles.rowCenter, pressed && styles.pressed]}
              >
                <Text numberOfLines={1} style={[twoLine ? undefined : styles.flex, styles.callName, { color: bad ? '#FF453A' : TEXT, fontSize: 13 * s }]}>
                  {name}
                </Text>
                <Text numberOfLines={1} style={[styles.muted, { fontSize: 10.5 * s }]}>
                  {when}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </Shell>
  );
}


// ---------- Editor popup (notes, weight) ----------

function EditorModal({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.editorWrap}>
        <Pressable accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.editor}>
          <View style={styles.editorHead}>
            <Text style={styles.editorTitle}>{title}</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
              <Text style={styles.editorDone}>Done</Text>
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- Notes ----------

const CHECK = /^\s*(?:[-*]\s*)?(?:\[( |x|X)?\]|(☐|☑|✓))\s?(.*)$/;

type NoteLine = { text: string; check: null | boolean; index: number };

/** A note's lines; "[ ] milk" and "[x] bread" (or ☐ ☑) become checkboxes. */
function parseNote(note: string): NoteLine[] {
  return note.split('\n').map((line, index) => {
    const m = CHECK.exec(line);
    if (!m) return { text: line, check: null, index };
    const done = m[1] === 'x' || m[1] === 'X' || m[2] === '☑' || m[2] === '✓';
    return { text: m[3], check: done, index };
  });
}

function toggleLine(note: string, index: number) {
  const lines = note.split('\n');
  const m = CHECK.exec(lines[index] ?? '');
  if (!m) return note;
  const done = m[1] === 'x' || m[1] === 'X' || m[2] === '☑' || m[2] === '✓';
  lines[index] = `${done ? '[ ]' : '[x]'} ${m[3]}`;
  return lines.join('\n');
}

const NOTE_INK = '#3A2E00';

function NotesWidget({ widget, width, height, editing, onLongPress: onHold }: WidgetProps) {
  const [note, setNote] = useStored<string>(noteKey(widget.id), '');
  const [open, setOpen] = useState(false);
  const s = scaleOf(widget.size === 'large' ? 160 : height);
  const maxLines = widget.size === 'large' ? 13 : 4;
  const lines = parseNote(note).filter((l) => l.text.trim() || l.check != null);
  // The first plain line is the title when more follows it.
  const title = lines.length > 1 && lines[0].check == null ? lines[0] : null;
  const body = (title ? lines.slice(1) : lines).slice(0, maxLines - (title ? 1 : 0));
  return (
    <>
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={() => setOpen(true)}
        label="Notes"
        editing={editing}
        bg={['#FFE680', '#FFDF66', '#FFD84D']}
        light
      >
        <Cap text="NOTES" color="#A07A00" s={s} />
        {!note.trim() ? (
          <Text style={[styles.noteText, { color: 'rgba(58,46,0,0.6)', fontSize: 13 * s }]}>Tap to write a note</Text>
        ) : (
          <View style={styles.noteBody}>
            {title && (
              <Text numberOfLines={1} style={[styles.noteTitle, { fontSize: 13.5 * s }]}>
                {title.text}
              </Text>
            )}
            {body.map((l) =>
              l.check == null ? (
                <Text key={l.index} numberOfLines={1} style={[styles.noteLine, { fontSize: 12.5 * s, lineHeight: 17 * s }]}>
                  {l.text}
                </Text>
              ) : (
                <Pressable
                  key={l.index}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: l.check }}
                  accessibilityLabel={l.text}
                  disabled={editing}
                  hitSlop={4}
                  onPress={() => setNote(toggleLine(note, l.index))}
                  style={styles.rowCenterTight}
                >
                  <Ionicons name={l.check ? 'checkbox' : 'square-outline'} size={14 * s} color={l.check ? '#A07A00' : NOTE_INK} />
                  <Text
                    numberOfLines={1}
                    style={[styles.noteLine, styles.flex, l.check && styles.noteDone, { fontSize: 12.5 * s, lineHeight: 17 * s }]}
                  >
                    {l.text}
                  </Text>
                </Pressable>
              ),
            )}
          </View>
        )}
      </Shell>
      <EditorModal visible={open} title="Notes" onClose={() => setOpen(false)}>
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          autoFocus
          placeholder={'Write a note or a list…\nStart a line with [ ] for a checkbox.'}
          placeholderTextColor="rgba(255,255,255,0.4)"
          style={styles.noteInput}
          textAlignVertical="top"
          accessibilityLabel="Note"
        />
      </EditorModal>
    </>
  );
}

// ---------- Weight ----------

/** A trend line from rotated thin bars, one per step (no SVG here). */
function TrendLine({ values, width, height, color }: { values: number[]; width: number; height: number; color: string }) {
  if (values.length < 2) return null;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const thick = 2.5;
  const pts = values.map((v, i) => ({
    x: (i / (values.length - 1)) * (width - thick) + thick / 2,
    // Higher weight sits higher; a flat log draws a line through the middle.
    y: high === low ? height / 2 : thick / 2 + (1 - (v - low) / (high - low)) * (height - thick),
  }));
  return (
    <View pointerEvents="none" style={{ width, height }}>
      {pts.slice(1).map((b, i) => {
        const a = pts[i];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: (a.x + b.x) / 2 - len / 2 - thick / 2,
              top: (a.y + b.y) / 2 - thick / 2,
              width: len + thick,
              height: thick,
              borderRadius: thick,
              backgroundColor: color,
              transform: [{ rotate: `${angle}deg` }],
            }}
          />
        );
      })}
      <View
        style={{
          position: 'absolute',
          width: 7,
          height: 7,
          borderRadius: 4,
          backgroundColor: color,
          left: pts[pts.length - 1].x - 3.5,
          top: pts[pts.length - 1].y - 3.5,
        }}
      />
    </View>
  );
}

const DAY_MS = 86_400_000;
const dayTime = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).getTime();
};

function WeightWidget({ widget, width, height, editing, onLongPress: onHold }: WidgetProps) {
  const [log, setLog] = useStored<WeightEntry[]>(WEIGHT_KEY, []);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const pounds = usesPounds();
  const unit = pounds ? 'lb' : 'kg';
  const s = scaleOf(height);
  const medium = widget.size === 'medium';
  const last = log[log.length - 1];
  // The change this week: against the earliest entry of the 7 days before the latest one.
  const weekBase = last ? log.find((e) => dayTime(last.day) - dayTime(e.day) <= 7 * DAY_MS) : undefined;
  const base = weekBase && weekBase !== last ? weekBase : log[log.length - 2];
  const sinceWeek = !!weekBase && weekBase !== last;
  const delta = last && base ? toDisplay(last.kg, pounds) - toDisplay(base.kg, pounds) : null;
  const recent = log.slice(-7);
  const pad = Math.max(12, Math.min(15, width * 0.09));

  const openEditor = () => {
    setDraft(last ? formatWeight(last.kg, pounds) : '');
    setOpen(true);
  };
  const value = parseFloat(draft.replace(',', '.'));
  const valid = Number.isFinite(value) && value > 0 && fromDisplay(value, pounds) < 700;
  const save = () => {
    if (!valid) return;
    setLog(withEntry(log, fromDisplay(value, pounds)));
    setOpen(false);
  };

  return (
    <>
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={openEditor}
        label={last ? `Weight ${formatWeight(last.kg, pounds)} ${unit}` : 'Weight tracker'}
        editing={editing}
        style={medium ? styles.rowCenter : styles.between}
      >
        <View style={medium ? styles.flex : undefined}>
          <Cap text="WEIGHT" color="#FF9F0A" s={s} icon="barbell" />
          {last ? (
            <>
              <Text style={[styles.bigNumber, styles.bold, { fontSize: 30 * s, marginTop: 2, letterSpacing: -0.5 }]}>
                {formatWeight(last.kg, pounds)}
                <Text style={[styles.muted, { fontSize: 13 * s, fontWeight: '400' }]}> {unit}</Text>
              </Text>
              <Text style={[{ fontSize: 11 * s, color: delta != null && delta > 0.05 ? '#FF9F0A' : delta != null && delta < -0.05 ? '#30D158' : MUTED }]}>
                {delta == null || Math.abs(delta) < 0.05
                  ? 'Tap to update'
                  : `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(1)} ${sinceWeek ? 'this week' : 'since last'}`}
              </Text>
            </>
          ) : (
            <Text style={[styles.muted, { fontSize: 13 * s, marginTop: 8 }]}>Tap to log your weight</Text>
          )}
        </View>
        {recent.length > 1 && (
          <TrendLine
            values={recent.map((e) => e.kg)}
            width={medium ? (width - pad * 2) * 0.45 : width - pad * 2}
            height={(medium ? 54 : 28) * s}
            color="#FF9F0A"
          />
        )}
      </Shell>
      <EditorModal visible={open} title="Weight" onClose={() => setOpen(false)}>
        <View style={styles.weightRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            keyboardType="decimal-pad"
            autoFocus
            selectTextOnFocus
            placeholder="0.0"
            placeholderTextColor="rgba(255,255,255,0.4)"
            style={styles.weightInput}
            accessibilityLabel={`Weight in ${unit}`}
            onSubmitEditing={save}
          />
          <Text style={styles.weightUnit}>{unit}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={!valid}
            onPress={save}
            style={[styles.saveButton, !valid && styles.saveOff]}
          >
            <Text style={styles.saveText}>Save</Text>
          </Pressable>
        </View>
        {log.length > 0 && (
          <View style={styles.history}>
            {log
              .slice(-5)
              .reverse()
              .map((e) => (
                <View key={e.day} style={styles.historyRow}>
                  <Text style={styles.muted}>{e.day}</Text>
                  <Text style={styles.title}>
                    {formatWeight(e.kg, pounds)} {unit}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${e.day}`}
                    hitSlop={10}
                    onPress={() => setLog(log.filter((x) => x.day !== e.day))}
                  >
                    <Ionicons name="trash-outline" size={18} color={MUTED} />
                  </Pressable>
                </View>
              ))}
          </View>
        )}
      </EditorModal>
    </>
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
    case 'notes':
      return <NotesWidget {...props} />;
    case 'weight':
      return <WeightWidget {...props} />;
    case 'app':
      return <AppWidget {...props} />;
    case 'worldclock':
      return <WorldClockWidget {...props} />;
    case 'favourites':
      return <FavouritesWidget {...props} />;
    case 'calls':
      return <CallsWidget {...props} />;
    case 'android':
      return <HostedWidget {...props} />;
  }
}

const styles = StyleSheet.create({
  shadow: { boxShadow: '0px 8px 20px rgba(0,0,0,0.26)' },
  rim: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  rimLight: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.08)' },
  capRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cap: { fontWeight: '800', letterSpacing: 0.4, flexShrink: 1 },
  action: { backgroundColor: '#FFFFFF', alignItems: 'center', alignSelf: 'stretch' },
  actionText: { fontWeight: '700' },
  dial: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.12)', boxShadow: '0px 3px 8px rgba(0,0,0,0.25)' },
  dialDark: { borderColor: 'rgba(255,255,255,0.18)' },
  numeral: { position: 'absolute', textAlign: 'center', fontWeight: '700', includeFontPadding: false },
  dialCenter: { position: 'absolute', backgroundColor: '#FF9500' },
  sun: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  moon: { position: 'absolute' },
  rowEnd: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  weatherSide: { paddingBottom: 6, flexShrink: 1 },
  hours: { flexDirection: 'row', justifyContent: 'space-between' },
  hourCell: { alignItems: 'center', gap: 2 },
  hourText: { color: 'rgba(255,255,255,0.85)', fontWeight: '600' },
  pageNumber: { color: INK, fontWeight: '300' },
  eventRow: { flexDirection: 'row', gap: 7, alignItems: 'stretch' },
  eventBar: { width: 3, borderRadius: 2, backgroundColor: '#5E5CE6' },
  eventTitle: { color: INK, fontWeight: '700' },
  inkMuted: { color: INK_MUTED },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  monthHead: { color: '#9A9AA0', fontWeight: '700', textAlign: 'center' },
  monthDay: { color: '#333338', fontWeight: '500' },
  todayDot: { backgroundColor: RED, alignItems: 'center', justifyContent: 'center' },
  todayText: { color: '#FFFFFF', fontWeight: '800' },
  art: { boxShadow: '0px 6px 14px rgba(0,0,0,0.35)' },
  artBlur: { transform: [{ scale: 1.4 }] },
  playCircle: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  playNudge: { marginLeft: 2 },
  musicCol: { alignSelf: 'stretch', justifyContent: 'space-between', paddingVertical: 2 },
  bold: { fontWeight: '700' },
  right: { textAlign: 'right' },
  ringClip: { position: 'absolute', top: 0, overflow: 'hidden' },
  ringRow: { flexDirection: 'row' },
  ringCell: { alignItems: 'center' },
  worldGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'space-around' },
  worldCell: { alignItems: 'center' },
  favGrid: { rowGap: 6 },
  avatarShadow: { boxShadow: '0px 4px 10px rgba(0,0,0,0.3)' },
  avatarText: { color: TEXT, fontWeight: '700' },
  callList: { flex: 1, justifyContent: 'space-evenly' },
  callName: { fontWeight: '700' },
  noteText: { marginTop: 8 },
  noteBody: { marginTop: 6, gap: 1 },
  noteTitle: { color: NOTE_INK, fontWeight: '800', marginBottom: 2 },
  noteLine: { color: NOTE_INK },
  noteDone: { textDecorationLine: 'line-through', opacity: 0.6 },
  editorWrap: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.5)' },
  editor: { alignSelf: 'stretch', backgroundColor: 'rgba(24,27,40,0.98)', borderRadius: 24, padding: 18, gap: 14, overflow: 'hidden' },
  editorHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  editorTitle: { color: TEXT, fontSize: 18, fontWeight: '700' },
  editorDone: { color: '#0A84FF', fontSize: 17, fontWeight: '600' },
  noteInput: {
    color: TEXT,
    fontSize: 16,
    lineHeight: 22,
    minHeight: 180,
    maxHeight: 360,
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  weightRow: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  weightInput: {
    flex: 1,
    minWidth: 0,
    color: TEXT,
    fontSize: 30,
    fontWeight: '300',
    padding: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  weightUnit: { color: MUTED, fontSize: 18 },
  saveButton: { backgroundColor: '#0A84FF', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 14 },
  saveOff: { backgroundColor: 'rgba(255,255,255,0.12)' },
  saveText: { color: TEXT, fontWeight: '700', fontSize: 16 },
  history: { gap: 10 },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  flex: { flex: 1, minWidth: 0 },
  flexEnd: { alignItems: 'flex-end', justifyContent: 'center', gap: 2 },
  between: { justifyContent: 'space-between' },
  centerBoth: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 16 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowCenterTight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  hint: { flex: 1, justifyContent: 'center', gap: 6 },
  hintText: { color: TEXT, fontWeight: '600' },
  title: { color: TEXT, fontWeight: '600' },
  muted: { color: MUTED },
  bigNumber: { color: TEXT, fontWeight: '300', letterSpacing: -1 },
  clockBig: { color: TEXT, fontWeight: '300', letterSpacing: -1.5 },
  weekday: { fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  grid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
  },
});
