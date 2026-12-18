import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentProps, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Glass } from '../../components/Glass';
import { type InstalledApp } from '../../../modules/launcher-kit';
import { widgetRadius, type PlacedWidget } from '../widgetLayout';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export type Colors = readonly [string, string, ...string[]];

export const TEXT = '#FFFFFF';

export const MUTED = 'rgba(255,255,255,0.74)';

export const INK = '#111114';

const INK_MUTED = '#6B6B70';

export const RED = '#FF3B30';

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
export const scaleOf = (unit: number) => Math.max(0.7, Math.min(1.1, unit / 160));

/**
 * The frame of every widget: lit glass by default, or a solid card (`bg`, a gradient) for the widgets that
 * look like what they show (the sky, a date page, a note). A soft shadow lifts it off the wallpaper.
 * `decor` is drawn behind the content (a sun glow, blurred album art).
 */
export function Shell({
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
export function Cap({ text, color = TEXT, s, icon }: { text: string; color?: string; s: number; icon?: IconName }) {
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
export function Action({ text, color, s, bg }: { text: string; color: string; s: number; bg?: string }) {
  return (
    <View style={[styles.action, { paddingVertical: 7 * s, borderRadius: 12 * s }, bg ? { backgroundColor: bg } : null]}>
      <Text numberOfLines={1} style={[styles.actionText, { color, fontSize: 12.5 * s }]}>
        {text}
      </Text>
    </View>
  );
}

// ---------- Analog dial (clock, world clock) ----------

export function EditorModal({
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

export const NOTE_INK = '#3A2E00';

export const styles = StyleSheet.create({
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
