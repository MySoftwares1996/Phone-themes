import Ionicons from '@expo/vector-icons/Ionicons';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { PopIn } from '../../design/PopIn';
import { Popup } from '../../design/Popup';
import { type ComponentProps, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { CARD_TEXT_CAP, ON_GLASS, Text, TextCap, TextShade } from '../../design/systemFont';
import { type InstalledApp } from '../../../modules/launcher-kit';
import { ui } from '../../design/controls';
import { hitSlopFor, radius, type } from '../../design/tokens';
import { useLightScheme } from '../../pixel/md';
import { useLauncherSettings } from '../../settings/LauncherSettings';
import { widgetRadius, type PlacedWidget } from '../widgetLayout';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export const TEXT = '#FFFFFF';

export const MUTED = 'rgba(255,255,255,0.74)';

export const INK = '#111114';

const RED = '#FF3B30';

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
export const smallText = (_s: number) => type.label.fontSize;

/** Words on a widget, whatever its size: never smaller than is easily read. */
export const easy = (size: number) => Math.max(13, size);

/** The width of the hairline around a widget. */
export const OUTLINE = 1;

/** The room left free inside a widget's edge. */
export const padOf = (width: number) => Math.max(12, Math.min(15, width * 0.09));

/** Below this height there is no room for one thing under the other: they go side by side. */
export const LOW = 104;
/** Below this width there is room for one thing only, without words. */
export const NARROW = 104;

/** The room of a low card from top to bottom: words may come nearer to its edge there than on a large one. */
export const roomOf = (width: number, height: number) => height - 2 * Math.min(padOf(width), Math.max(6, height * 0.13));

/** How large a sign (a ring, a cover, an app's icon) stands on a low card. */
export const signOf = (height: number) => Math.min(44, height - 18);

/** How much larger than usual words are drawn on a card (the phone's own setting). */
export const grown = () => Math.min(CARD_TEXT_CAP, Math.max(1, PixelRatio.getFontScale()));

/** How high one line of small words is, and a bold one. */
export const LINE = 15.4;
export const BOLD_LINE = 16.5;

/** About how wide words are (rather too wide than too narrow), in letters of `size`. */
export function wordsWidth(words: string, size = 13, bold = false) {
  let w = 0;
  for (const c of words) w += /[iljI.,:;'!|]/.test(c) ? 0.26 : /[ ftr()/°·-]/.test(c) ? 0.35 : /[mwMW%]/.test(c) ? 0.86 : /[A-Z]/.test(c) ? 0.66 : 0.565;
  return w * size * (bold ? 1.05 : 1) * grown();
}

/** Whether these words stand on one line of that width. */
export const fitsIn = (words: string, width: number, bold = false, size = 13) => wordsWidth(words, size, bold) <= width;

/** What a low widget shows: a sign, and beside it one or two lines. */
export function Beside({ sign, title, big, text, lines = 1, room }: { sign: ReactNode; title?: string; /** A number, as large as there is room for it. */ big?: boolean; text?: string; lines?: number; /** Inside height, for how many lines of text fit. */ room: number }) {
  const r = room / grown();
  const size = big ? Math.max(15, Math.min(21, (r - (text ? LINE : 0)) / 1.19)) : 13;
  const rows = Math.max(1, Math.min(lines, Math.floor(r / BOLD_LINE)));
  const left = Math.floor((r - (title ? (big ? size * 1.19 : BOLD_LINE * rows) : 0)) / LINE);
  return (
    <>
      {sign}
      {/* A sign alone stands in the middle: no room is held for words. */}
      {(!!title || (!!text && left > 0)) && (
        <View style={styles.flex}>
          {!!title && (
            // Only a number is made smaller to fit: a name would end up too small to read, so it ends in dots.
            <Text numberOfLines={rows} adjustsFontSizeToFit={big} style={[styles.title, styles.bold, { fontSize: size }]}>
              {title}
            </Text>
          )}
          {!!text && left > 0 && (
            <Text numberOfLines={Math.min(3, left)} style={[styles.muted, { fontSize: 13 }]}>
              {text}
            </Text>
          )}
        </View>
      )}
    </>
  );
}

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
  style?: StyleProp<ViewStyle>;
  /** Without the dark tint (the music player has its own dark card). */
  fixed?: boolean;
  children: ReactNode;
}) {
  const pad = padOf(width);
  const corner = widgetRadius(height);
  const { widgetStyle, widgetShade } = useLauncherSettings().settings;
  const surface = widgetStyle === 'solid' ? styles.glassSolid : widgetStyle === 'clear' ? styles.glassClear : { backgroundColor: `rgba(30,20,28,${(widgetShade * 0.88).toFixed(2)})` };
  const body = (
    <View
      style={[
        styles.glass,
        !fixed && styles.glassSoft,
        !fixed && surface,
        // The outline is part of the padding, so what a widget measures as `width - 2 * pad` really fits.
        { width, height, padding: pad - OUTLINE, borderRadius: corner },
        style,
      ]}
    >
      {decor}
      <TextCap.Provider value={CARD_TEXT_CAP}>
        <TextShade.Provider value={fixed || widgetStyle === 'solid' || (widgetStyle === 'glass' && widgetShade > 0.6) ? undefined : ON_GLASS}>{children}</TextShade.Provider>
      </TextCap.Provider>
    </View>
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
  // On a very full home screen the line is short: the button takes the place of the words then, whose icon says the same.
  const short = !!action && width < 250;
  // The quieter words stand there whole or not at all: half of them say nothing.
  const room = width - padOf(width) * 2 - 42 - (trailing ? 64 : 0);
  const more = !!detail && (width >= 250 || fitsIn(`${text} · ${detail}`, room, true, type.item.fontSize));
  return (
    <Shell
      width={width}
      height={height}
      label={label}
      onPress={onPress}
      onLongPress={onLongPress}
      editing={editing}
      style={[styles.line, width < 250 && styles.tight]}
    >
      {icon}
      {!short && (
        <Text numberOfLines={1} style={[styles.flex, styles.lineText]}>
          {text}
          {more && <Text style={styles.lineDetail}> · {detail}</Text>}
        </Text>
      )}
      {!!action && (
        <View style={[styles.lineAction, short && styles.lineActionShort]}>
          <Text numberOfLines={1} adjustsFontSizeToFit={short} minimumFontScale={0.8} style={styles.lineActionText}>
            {action}
          </Text>
        </View>
      )}
      {trailing}
    </Shell>
  );
}

/** The small title line on top of a widget. */
export function Cap({ text, color = TEXT, s, icon, clear = 0 }: { text: string; color?: string; s: number; icon?: IconName; /** Kept free at its right end, for what is drawn in the corner. */ clear?: number }) {
  return (
    <View style={[styles.capRow, clear > 0 && { paddingRight: clear }]}>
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
      <Text numberOfLines={1} style={[styles.actionText, { color, fontSize: easy(12.5 * s) }]}>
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
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <Popup visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={[styles.editorWrap, ui.scrim]}>
        <Pressable accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
        <PopIn style={[ui.dialog, styles.editor]}>
          <View style={styles.editorHead}>
            <Text style={ui.title}>{title}</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={hitSlopFor(20)} style={[ui.button, ui.quietButton, styles.done]}>
              <Text style={ui.link}>Done</Text>
            </Pressable>
          </View>
          {children}
        </PopIn>
      </View>
    </Popup>
  );
}

// ---------- Notes ----------

/** The note's yellow, light enough for the faint glass. */
export const NOTE_ACCENT = '#FFE680';

export const styles = StyleSheet.create({
  glass: { overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: OUTLINE, borderColor: 'rgba(255,255,255,0.1)' },
  glassSoft: { backgroundColor: 'rgba(30,20,28,0.42)', borderColor: 'transparent', experimental_backgroundImage: 'linear-gradient(168deg, rgba(255,255,255,0.17) 0%, rgba(255,255,255,0.05) 52%, rgba(255,255,255,0.09) 100%)', boxShadow: 'inset 0px 2px 3px -1.5px rgba(255,255,255,0.31), 0px 14px 38px rgba(0,0,0,0.13)' },
  glassSolid: { backgroundColor: '#2A2230' },
  // A breath of shade, so that white words stay readable over a pale wallpaper.
  glassClear: { backgroundColor: 'rgba(18,22,34,0.16)' },
  capRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cap: { fontWeight: '600', flexShrink: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 0, borderRadius: radius.medium },
  lineText: { color: TEXT, fontSize: type.item.fontSize, fontWeight: '600' },
  lineDetail: { color: MUTED, fontWeight: '400' },
  lineAction: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 9 },
  lineActionShort: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 8 },
  lineActionText: { color: TEXT, fontSize: type.button.fontSize, fontWeight: '600' },
  lineIcon: { width: 34, height: 34, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
  action: { backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', alignSelf: 'stretch' },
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
  dayCell: { alignItems: 'center', minWidth: 34 },
  eventRow: { flexDirection: 'row', gap: 7, alignItems: 'stretch' },
  eventBar: { width: 3, borderRadius: 2, backgroundColor: '#5E5CE6' },
  eventTitle: { color: TEXT, fontWeight: '700' },
  inkMuted: { color: MUTED },
  monthRow: { flexDirection: 'row' },
  monthHead: { color: MUTED, fontWeight: '700', textAlign: 'center' },
  monthDay: { color: TEXT, fontWeight: '500' },
  todayDot: { backgroundColor: RED, alignItems: 'center', justifyContent: 'center' },
  todayText: { color: '#FFFFFF', fontWeight: '800' },
  art: { boxShadow: '0px 6px 14px rgba(0,0,0,0.35)' },
  artBlur: { transform: [{ scale: 1.4 }] },
  playCircle: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  playNudge: { marginLeft: 2 },
  musicCol: { alignSelf: 'stretch', justifyContent: 'space-between', paddingVertical: 2 },
  bold: { fontWeight: '700' },
  right: { textAlign: 'right' },
  mid: { textAlign: 'center' },
  ringClip: { position: 'absolute', top: 0, overflow: 'hidden' },
  ringRow: { flexDirection: 'row' },
  ringCell: { alignItems: 'center' },
  worldGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'space-around' },
  worldCell: { alignItems: 'center' },
  noFoot: { paddingVertical: 0 },
  under: { flexDirection: 'column', gap: 2 },
  favGrid: { rowGap: 6 },
  avatarShadow: { boxShadow: '0px 4px 10px rgba(0,0,0,0.3)' },
  avatarText: { color: TEXT, fontWeight: '700' },
  callList: { flex: 1, justifyContent: 'space-evenly' },
  callName: { fontWeight: '700' },
  noteText: { marginTop: 8 },
  noteBody: { marginTop: 6, gap: 1 },
  noteLow: { marginTop: 0 },
  lowColumn: { justifyContent: 'center' },
  noteTitle: { color: TEXT, fontWeight: '800', marginBottom: 2 },
  noteLine: { color: TEXT },
  noteDone: { textDecorationLine: 'line-through', opacity: 0.6 },
  editorWrap: { flex: 1, justifyContent: 'center', padding: 24 },
  editor: { alignSelf: 'stretch', padding: 20, gap: 16 },
  done: { minHeight: 36, paddingHorizontal: 16 },
  editorHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  noteInput: { minHeight: 180, maxHeight: 360 },
  weightRow: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch' },
  weightInput: { flex: 1, minWidth: 0, fontSize: 32, lineHeight: 40, fontWeight: '300', paddingVertical: 8 },
  saveOff: { opacity: 0.38 },
  history: { gap: 12 },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  flex: { flex: 1, minWidth: 0 },
  flexEnd: { alignItems: 'flex-end', justifyContent: 'center', gap: 2 },
  between: { justifyContent: 'space-between' },
  low: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tight: { gap: 8 },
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
