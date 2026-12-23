import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type IconStyle } from '../../../modules/launcher-kit';
import { radius, space, touch, type as text } from '../../design/tokens';
import { haptic } from '../../haptics';
import { md, useLightScheme, ink, themed } from '../../pixel/md';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export const BLUE = '#0A84FF';

export const GREEN = '#30D158';

export const ICON_STYLE_TEXT: Record<IconStyle, { label: string; hint: string }> = {
  glass: { label: 'Glass', hint: 'Clear crystal glass icons for every app.' },
  glow: { label: 'Glow', hint: 'Glass tiles tinted in each app’s color with a soft glow. New apps join by themselves.' },
  colorful: { label: 'Vivid', hint: "Each app in its own colours, the same rounded shape, with a soft shine and shadow. Easy to tell apart at a glance." },
  tinted: { label: 'Tinted', hint: 'Every icon redrawn in one color.' },
  original: { label: 'Original', hint: 'Icons exactly as each app ships them.' },
};

export const cap = (v: string) => v[0].toUpperCase() + v.slice(1);

// ---------- Building blocks ----------

/** iOS-style glass segmented control: the selected option is a white pill. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label = (v: T) => String(v),
}: {
  options: T[];
  value: T;
  onChange: (v: T) => void;
  label?: (v: T) => string;
}) {
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <View style={styles.segmented}>
      {options.map((opt) => {
        const selected = opt === value;
        return (
          <Pressable
            key={String(opt)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(opt)}
            style={[styles.segment, selected && { backgroundColor: md.secondaryContainer }]}
          >
            <Text numberOfLines={1} style={[styles.segmentText, selected && { color: md.onSecondaryContainer }]}>
              {label(opt)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Material 3 switch: a filled primary track while on, an outlined track with a small knob while off. */
function SwitchTrack({ value }: { value: boolean }) {
  return (
    <View
      style={[
        styles.switch,
        { backgroundColor: value ? md.primary : md.surfaceContainerHighest, borderColor: value ? md.primary : md.outline },
        value && styles.switchOn,
      ]}
    >
      <View
        style={
          value
            ? { width: 22, height: 22, borderRadius: 11, backgroundColor: md.onPrimary }
            : { width: 14, height: 14, borderRadius: 7, marginLeft: 2, backgroundColor: md.outline }
        }
      />
    </View>
  );
}

/** Settings rows: round icons in soft rounded cards, the same size on every page. */
const ICON = 40;
const DIVIDER_INSET = space.lg + ICON + space.md;

/** Colored icon: a circle with the symbol in white. */
function RowIcon({ icon, color }: { icon: IconName; color: string }) {
  return (
    <View style={[styles.rowIcon, { backgroundColor: color }]}>
      <Ionicons name={icon} size={20} color="#FFFFFF" />
    </View>
  );
}

export function Section({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  return (
    <View style={styles.section}>
      {title ? (
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </Text>
      ) : null}
      <View style={styles.card}>{children}</View>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

export function Divider() {
  return <View style={[styles.divider, { marginLeft: DIVIDER_INSET }]} />;
}

type RowLook = { icon: IconName; color: string; title: string; subtitle?: string };

/** The part every row starts with: icon, name, and one line under it. */
function RowHead({ icon, color, title, subtitle }: RowLook) {
  return (
    <>
      <RowIcon icon={icon} color={color} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
    </>
  );
}

/** A row: icon, title, and something on the right (value, chevron). */
export function Row({ right, onPress, chevron, ...look }: RowLook & { right?: ReactNode; onPress?: () => void; chevron?: boolean }) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <RowHead {...look} />
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={ink.muted} /> : null}
    </Pressable>
  );
}

/**
 * A row with a switch. The whole row flips it, not only the small switch. With `onOpen`, the row opens a page instead
 * and only the switch (behind a thin line, as Android draws it) flips.
 */
export function SwitchRow({
  value,
  onChange,
  label,
  onOpen,
  ...look
}: RowLook & { value: boolean; onChange: (v: boolean) => void; label?: string; onOpen?: () => void }) {
  useLightScheme(); // redraw when the light or dark scheme changes
  const flip = () => {
    haptic('select');
    onChange(!value);
  };
  const a11y = { accessibilityRole: 'switch', accessibilityState: { checked: value }, accessibilityLabel: label ?? look.title } as const;
  if (!onOpen) {
    return (
      <Pressable {...a11y} accessibilityHint={look.subtitle} onPress={flip} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
        <RowHead {...look} />
        <SwitchTrack value={value} />
      </Pressable>
    );
  }
  return (
    <View style={styles.splitRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens the options"
        onPress={onOpen}
        style={({ pressed }) => [styles.row, styles.splitMain, pressed && styles.rowPressed]}
      >
        <RowHead {...look} />
      </Pressable>
      <View style={styles.splitLine} />
      <Pressable {...a11y} onPress={flip} style={styles.splitSwitch}>
        <SwitchTrack value={value} />
      </Pressable>
    </View>
  );
}

/** A row whose control (a segmented picker) sits under its title. */
export function PickerRow({
  icon,
  color,
  title,
  children,
}: {
  icon: IconName;
  color: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.pickerRow}>
      <View style={styles.pickerHead}>
        <RowIcon icon={icon} color={color} />
        <Text style={styles.rowTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

// ---------- Live preview of the icon settings ----------

export const styles = themed(() => ({
  miniRow: { flexDirection: 'row', justifyContent: 'center', gap: 28, paddingTop: 16, paddingBottom: 6 },
  miniWrap: { alignItems: 'center', gap: 6 },
  mini: {
    width: 84,
    height: 150,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: ink.a(0.18),
  },
  miniSelected: { borderColor: BLUE },
  miniLabel: { color: ink.muted, fontSize: 12, fontWeight: '500' },
  miniLabelOn: { color: ink.text, fontWeight: '600' },
  miniLock: { alignItems: 'center', paddingTop: 16, gap: 2 },
  miniTime: { color: ink.text, fontSize: 26, fontWeight: '300' },
  miniIcons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 10, paddingTop: 22 },
  miniIcon: { width: 14, height: 14, borderRadius: 4, backgroundColor: ink.a(0.4) },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 10, paddingVertical: 10 },
  swatchWrap: { width: '25%', alignItems: 'center', paddingVertical: 6, gap: 4 },
  themeRow: { paddingHorizontal: 14, paddingVertical: 14, gap: 12 },
  themeWrap: { width: 86, alignItems: 'center', gap: 6 },
  themeRing: { padding: 3, borderRadius: 20, borderWidth: 2, borderColor: 'transparent' },
  themeCard: { width: 74, height: 108, borderRadius: 15, alignItems: 'center', paddingTop: 10, overflow: 'hidden' },
  themeClock: { color: ink.text, fontSize: 17 },
  themeIcons: { flexDirection: 'row', flexWrap: 'wrap', width: 52, gap: 4, marginTop: 10, justifyContent: 'center' },
  themeIcon: { width: 22, height: 22 },
  themeDock: { position: 'absolute', bottom: 6, width: 62, height: 14, backgroundColor: ink.a(0.22) },
  swatchRing: { padding: 3, borderRadius: 18, borderWidth: 2, borderColor: 'transparent' },
  swatchRingOn: { borderColor: BLUE },
  swatch: { width: 52, height: 52, borderRadius: 14 },
  swatchName: { color: ink.muted, fontSize: 11 },
  photoTile: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: ink.a(0.18) },
  fill: { flex: 1 },
  navBar: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: space.xs, paddingRight: space.lg, paddingBottom: space.sm },
  backButton: { width: touch.min, height: touch.min, borderRadius: touch.min / 2, alignItems: 'center', justifyContent: 'center' },
  navTitle: { flex: 1, color: ink.text, fontSize: 22, lineHeight: 28, fontWeight: '600' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xl,
    paddingBottom: space.sm,
  },
  title: { color: ink.text, fontSize: 32, lineHeight: 40, fontWeight: '700' },
  content: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.xl },

  preview: { paddingVertical: 18, paddingHorizontal: 12, alignItems: 'center', gap: 12 },
  previewRow: { flexDirection: 'row', justifyContent: 'center' },
  previewCell: { width: 72, alignItems: 'center', gap: 6 },
  previewTile: { alignItems: 'center', justifyContent: 'center' },
  previewLabel: { color: ink.text, fontSize: 11.5, fontWeight: '500', maxWidth: 72 },
  previewCaption: { color: ink.muted, fontSize: 12.5, fontWeight: '600' },

  section: { gap: space.sm },
  sectionTitle: { ...text.body, fontWeight: '600', color: md.primary, paddingHorizontal: space.lg },
  footer: { color: ink.muted, fontSize: 13, lineHeight: 18, paddingHorizontal: space.lg },
  card: { backgroundColor: md.surfaceContainer, borderRadius: radius.large, overflow: 'hidden', paddingVertical: space.xs },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: ink.a(0.14) },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 64, paddingVertical: space.md },
  rowPressed: { opacity: 0.6 },
  rowIcon: { width: ICON, height: ICON, borderRadius: ICON / 2, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { color: ink.text, fontSize: 16, lineHeight: 21, fontWeight: '500' },
  rowSubtitle: { color: ink.muted, fontSize: 13, lineHeight: 18, marginTop: 1 },
  splitRow: { flexDirection: 'row', alignItems: 'center' },
  splitMain: { flex: 1, paddingRight: space.md },
  splitLine: { width: StyleSheet.hairlineWidth, height: 32, backgroundColor: ink.a(0.24) },
  splitSwitch: { minHeight: 64, paddingHorizontal: space.md, paddingRight: space.lg, justifyContent: 'center' },
  value: { color: ink.muted, fontSize: 14 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: md.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: md.onPrimary, fontSize: 13, fontWeight: '700' },
  doneButton: { minHeight: touch.min, paddingHorizontal: space.sm, justifyContent: 'center' },
  doneLink: { color: md.primary, fontSize: 16, fontWeight: '600' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.lg, marginBottom: space.sm, height: touch.min, borderRadius: touch.min / 2, paddingHorizontal: space.lg, backgroundColor: md.surfaceContainerHigh },
  searchInput: { flex: 1, color: ink.text, fontSize: 16, paddingVertical: 0 },
  noResults: { color: ink.muted, fontSize: 15, textAlign: 'center', marginTop: 30 },
  valueWarn: { color: '#FF9F0A', fontSize: 14, fontWeight: '600' },
  setupCard: { padding: space.lg, borderRadius: radius.large, backgroundColor: md.primaryContainer },
  setupKicker: { ...text.label, color: md.onPrimaryContainer },
  setupTrack: { height: 6, borderRadius: 3, backgroundColor: ink.a(0.16), marginVertical: 10, overflow: 'hidden' },
  setupFill: { height: 6, borderRadius: 3, backgroundColor: md.primary },
  setupRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  setupText: { flex: 1, minWidth: 0 },
  setupNext: { color: md.onPrimaryContainer, fontSize: 16, fontWeight: '700' },
  setupDetail: { color: md.onPrimaryContainer, fontSize: 13, lineHeight: 18, marginTop: 2 },
  setupButton: { height: 40, minWidth: 76, paddingHorizontal: 18, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: md.primary },
  setupButtonText: { color: md.onPrimary, fontSize: 14, fontWeight: '700' },

  pickerRow: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.md },
  pickerHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },

  segmented: { flexDirection: 'row', borderRadius: 14, padding: 3, backgroundColor: ink.a(0.1) },
  segment: { flex: 1, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segmentText: { color: ink.text, fontSize: 14, fontWeight: '600' },

  switch: { width: 52, height: 32, borderRadius: 16, borderWidth: 2, padding: 4, justifyContent: 'center' },
  switchOn: { alignItems: 'flex-end' },
}));
