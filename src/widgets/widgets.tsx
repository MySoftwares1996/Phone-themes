import Ionicons from '@expo/vector-icons/Ionicons';
import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { InstalledApp } from '../../modules/launcher-kit';
import { shortTime } from '../components/Clock';
import { Glass } from '../components/Glass';
import { InstalledAppIcon } from '../components/InstalledAppIcon';
import { getRecentApps } from '../recentApps';
import { describeWeather, useBattery, useNextEvent, useNowPlaying, useWeather } from './useWidgetData';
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
import type { PlacedWidget } from './widgetLayout';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TEXT = '#FFFFFF';
const MUTED = 'rgba(255,255,255,0.74)';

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
  const pad = Math.max(12, Math.min(16, width * 0.09));
  const body = (
    <Glass
      radius={Math.min(28, height * 0.2)}
      tint={tint}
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
  return (
    <View style={styles.hint}>
      <Ionicons name={icon} size={22 * s} color={TEXT} />
      <Text numberOfLines={3} style={[styles.hintText, { fontSize: 13.5 * s, lineHeight: 18 * s }]}>
        {text}
      </Text>
    </View>
  );
}

// ---------- Clock ----------

function ClockWidget({ widget, width, height, editing, onLongPress: onHold }: WidgetProps) {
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
          <Ionicons name={d.icon as IconName} size={34 * s} color={TEXT} />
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
        <Ionicons name={d.icon as IconName} size={18 * s} color={TEXT} />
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
      <Ionicons name="musical-notes" size={artSize * 0.45} color={TEXT} />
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
          <Ionicons name="play-skip-back" size={22 * s} color={TEXT} />
        </Pressable>
      )}
      <Pressable
        accessibilityLabel={p.playing ? 'Pause' : 'Play'}
        hitSlop={8}
        disabled={editing}
        onPress={() => music.control(p.playing ? 'pause' : 'play')}
      >
        <Ionicons name={p.playing ? 'pause' : 'play'} size={26 * s} color={TEXT} />
      </Pressable>
      <Pressable accessibilityLabel="Next" hitSlop={8} disabled={editing} onPress={() => music.control('next')}>
        <Ionicons name="play-skip-forward" size={22 * s} color={TEXT} />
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
      <Ionicons name={battery?.charging ? 'battery-charging' : 'phone-portrait'} size={17 * s} color={TEXT} />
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

function NotesWidget({ widget, width, height, editing, onLongPress: onHold }: WidgetProps) {
  const [note, setNote] = useStored<string>(noteKey(widget.id), '');
  const [open, setOpen] = useState(false);
  const s = scaleOf(height);
  const lines = widget.size === 'small' ? 4 : widget.size === 'medium' ? 5 : 14;
  return (
    <>
      <Shell
        onLongPress={onHold}
        width={width}
        height={height}
        onPress={() => setOpen(true)}
        label="Notes"
        editing={editing}
      >
        <View style={styles.rowCenterTight}>
          <Ionicons name="document-text" size={16 * s} color="#FFD60A" />
          <Text style={[styles.title, { fontSize: 14 * s }]}>Notes</Text>
        </View>
        <Text
          numberOfLines={lines}
          style={[note ? styles.title : styles.muted, styles.noteText, { fontSize: 14 * s, lineHeight: 19 * s }]}
        >
          {note || 'Tap to write a note'}
        </Text>
      </Shell>
      <EditorModal visible={open} title="Notes" onClose={() => setOpen(false)}>
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          autoFocus
          placeholder="Write a note or a list…"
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

function WeightWidget({ widget, width, height, editing, onLongPress: onHold }: WidgetProps) {
  const [log, setLog] = useStored<WeightEntry[]>(WEIGHT_KEY, []);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const pounds = usesPounds();
  const unit = pounds ? 'lb' : 'kg';
  const s = scaleOf(height);
  const last = log[log.length - 1];
  const before = log[log.length - 2];
  const delta = last && before ? toDisplay(last.kg, pounds) - toDisplay(before.kg, pounds) : null;
  const recent = log.slice(-7);
  const low = Math.min(...recent.map((e) => e.kg));
  const high = Math.max(...recent.map((e) => e.kg));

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
        style={widget.size === 'medium' ? styles.rowCenter : styles.between}
      >
        <View style={widget.size === 'medium' ? styles.flex : undefined}>
          <View style={styles.rowCenterTight}>
            <Ionicons name="barbell" size={16 * s} color="#32ADE6" />
            <Text style={[styles.title, { fontSize: 14 * s }]}>Weight</Text>
          </View>
          {last ? (
            <>
              <Text style={[styles.bigNumber, { fontSize: 38 * s, marginTop: 6 }]}>
                {formatWeight(last.kg, pounds)}
                <Text style={[styles.muted, { fontSize: 15 * s }]}> {unit}</Text>
              </Text>
              <Text style={[styles.muted, { fontSize: 13 * s }]}>
                {delta == null || Math.abs(delta) < 0.05
                  ? 'Tap to update'
                  : `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(1)} ${unit} since last`}
              </Text>
            </>
          ) : (
            <Text style={[styles.muted, { fontSize: 14 * s, marginTop: 8 }]}>Tap to log your weight</Text>
          )}
        </View>
        {widget.size === 'medium' && recent.length > 1 && (
          <View style={styles.bars}>
            {recent.map((e) => (
              <View
                key={e.day}
                style={[
                  styles.bar,
                  { height: 14 + (high === low ? 0.5 : (e.kg - low) / (high - low)) * 36 * s },
                ]}
              />
            ))}
          </View>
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
  }
}

const styles = StyleSheet.create({
  noteText: { marginTop: 8 },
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
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 56 },
  bar: { width: 8, borderRadius: 4, backgroundColor: '#32ADE6' },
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
  hintText: { color: TEXT, fontWeight: '600' },
  title: { color: TEXT, fontWeight: '600' },
  muted: { color: MUTED },
  bigNumber: { color: TEXT, fontWeight: '300', letterSpacing: -1 },
  clockBig: { color: TEXT, fontWeight: '300', letterSpacing: -1.5 },
  weekday: { color: '#FF6B5E', fontWeight: '700', textTransform: 'uppercase' },
  dayNumber: { color: TEXT, fontWeight: '300' },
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
    backgroundColor: 'rgba(255,255,255,0.25)',
    marginTop: 8,
    overflow: 'hidden',
  },
  trackFill: { height: 4, borderRadius: 2, backgroundColor: TEXT },
  batteryBadge: { alignItems: 'center', justifyContent: 'center' },
  suggestedTitle: {
    color: TEXT,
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
