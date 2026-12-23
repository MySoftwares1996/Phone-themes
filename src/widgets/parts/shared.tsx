import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { type InstalledApp } from '../../../modules/launcher-kit';
import { radius, type } from '../../design/tokens';
import { widgetRadius, type PlacedWidget } from '../widgetLayout';
import { useWidgetLook } from '../widgetLook';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export type Colors = readonly [string, string, ...string[]];

export const TEXT = '#FFFFFF';

export const MUTED = 'rgba(255,255,255,0.74)';

export const INK = '#111114';

export const RED = '#FF3B30';

/** Red text and accents on the faint glass (the plain red is too dark on a dark wallpaper). */
export const RED_SOFT = '#FF8A80';

export type WidgetProps = {
  widget: PlacedWidget;
  width: number;
  height: number;
  /** Drawn as one line across the page: an icon, a few words and at most one button. */
  line?: boolean;
  /** Load and refresh live data (the page is on screen). */
  active: boolean;
  apps: InstalledApp[];
  /** In edit mode taps go to the editor, not the widget. */
  editing?: boolean;
  /** Touch and hold: enter edit mode. */
  onLongPress?: () => void;
};

/** Scale fonts with the widget: 1 at a 160 dp small widget. */
export const scaleOf = (unit: number) => Math.max(0.8, Math.min(1.1, unit / 160));

/** Small text on a widget: the type scale's label size, a little less only on the shortest cards. */
export const smallText = (s: number) => (s > 0.8 ? type.label.fontSize : 11.5);

/**
 * The frame of every widget: faint glass. Almost see-through (a 5% white tint and a hairline outline, no blur and
 * no shadow), so the wallpaper shows through and the outline only marks where the widget ends.
 * `decor` is drawn behind the content (a sun glow).
 */
export function Shell({
  width,
  height,
  decor,
  onPress,
  label,
  editing,
  onLongPress,
  style,
  fixed,
  children,
}: {
  width: number;
  height: number;
  decor?: ReactNode;
  onPress?: () => void;
  label: string;
  editing?: boolean;
  onLongPress?: () => void;
  style?: object;
  /** Always drawn the same, whatever the widget look (the music player has its own dark card). */
  fixed?: boolean;
  children: ReactNode;
}) {
  const look = useWidgetLook();
  const pad = Math.max(12, Math.min(15, width * 0.09));
  const corner = widgetRadius(height);
  const body = (
    <View
      style={[
        styles.glass,
        !fixed && look !== 'clear' && styles.glassSoft,
        // Light is Soft turned inside out: dark tint and white text become milky glass and dark text.
        !fixed && look === 'light' && styles.glassLight,
        { width, height, padding: pad, borderRadius: corner },
        style,
      ]}
    >
      {decor}
      {children}
    </View>
  );
  const framed = body;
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

/** One line across the page: an icon, a few words and at most one button. The whole line is the button. */
export function LineWidget({
  icon,
  text,
  detail,
  action,
  trailing,
  width,
  height,
  label,
  onPress,
  onLongPress,
  editing,
}: {
  icon: ReactNode;
  text: string;
  /** Quieter words after the text. */
  detail?: string;
  /** What tapping does ("Allow access"), as a small outlined button. */
  action?: string;
  /** Anything else at the end of the line (the earbuds' charge). */
  trailing?: ReactNode;
  width: number;
  height: number;
  label: string;
  onPress?: () => void;
  onLongPress?: () => void;
  editing?: boolean;
}) {
  return (
    <Shell
      width={width}
      height={height}
      label={label}
      onPress={onPress}
      onLongPress={onLongPress}
      editing={editing}
      style={styles.line}
    >
      {icon}
      <Text numberOfLines={1} style={[styles.flex, styles.lineText]}>
        {text}
        {!!detail && <Text style={styles.lineDetail}> · {detail}</Text>}
      </Text>
      {!!action && (
        <View style={styles.lineAction}>
          <Text numberOfLines={1} style={styles.lineActionText}>
            {action}
          </Text>
        </View>
      )}
      {trailing}
    </Shell>
  );
}

/** The small title line on top of a widget. */
export function Cap({ text, color = TEXT, s, icon }: { text: string; color?: string; s: number; icon?: IconName }) {
  return (
    <View style={styles.capRow}>
      {icon && <Ionicons name={icon} size={smallText(s)} color={color} />}
      <Text numberOfLines={1} style={[styles.cap, { color, fontSize: smallText(s) }]}>
        {text}
      </Text>
    </View>
  );
}

/** A faint pill at the bottom of an empty widget: the one thing to do. */
export function Action({ text, color = TEXT, s }: { text: string; color?: string; s: number }) {
  return (
    <View style={[styles.action, { paddingVertical: 7 * s, borderRadius: 12 * s }]}>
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

export const NOTE_INK = TEXT;

/** The note's yellow, light enough for the faint glass. */
export const NOTE_ACCENT = '#FFE680';

export const styles = StyleSheet.create({
  glass: { overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  glassSoft: { backgroundColor: 'rgba(18,22,34,0.46)', borderColor: 'rgba(255,255,255,0.28)' },
  glassLight: { filter: [{ invert: 1 }, { hueRotate: '180deg' }] },
  capRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cap: { fontWeight: '600', flexShrink: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 0, borderRadius: radius.medium },
  lineText: { color: TEXT, fontSize: type.body.fontSize, fontWeight: '600' },
  lineDetail: { color: MUTED, fontWeight: '400' },
  lineAction: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)', borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 6 },
  lineActionText: { color: TEXT, fontSize: type.label.fontSize, fontWeight: '700' },
  lineIcon: { width: 34, height: 34, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
  action: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', alignSelf: 'stretch' },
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
  pageNumber: { color: TEXT, fontWeight: '300' },
  eventRow: { flexDirection: 'row', gap: 7, alignItems: 'stretch' },
  eventBar: { width: 3, borderRadius: 2, backgroundColor: '#5E5CE6' },
  eventTitle: { color: TEXT, fontWeight: '700' },
  inkMuted: { color: MUTED },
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
  weekday: { fontWeight: '600' },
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
