import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { type IconStyle } from '../../../modules/launcher-kit';
import { haptic } from '../../haptics';
import { useLauncherSettings, type SettingsStyle } from '../../settings/LauncherSettings';
import { md, usePixel, ink, themed } from '../../pixel/md';
import { Glass } from '../Glass';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export const BLUE = '#0A84FF';

export const GREEN = '#30D158';

export const ICON_STYLE_TEXT: Record<IconStyle, { label: string; hint: string }> = {
  glass: { label: 'Glass', hint: 'Clear crystal glass icons for every app, like iOS 26.' },
  glow: { label: 'Glow', hint: 'Glass tiles tinted in each app’s color with a soft glow, like iOS 27. New apps join by themselves.' },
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
  const pixel = usePixel();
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
            style={[styles.segment, selected && styles.segmentOn, pixel && selected && { backgroundColor: md.secondaryContainer, boxShadow: undefined }]}
          >
            <Text numberOfLines={1} style={[styles.segmentText, selected && styles.segmentTextOn, pixel && selected && { color: md.onSecondaryContainer }]}>
              {label(opt)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** iOS switch: green track, white knob. */
export function IosSwitch({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const pixel = usePixel();
  if (pixel) {
    // Material 3 switch: a filled primary track while on, an outlined track with a small knob while off.
    return (
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: value }}
        onPress={() => {
          haptic('select');
          onChange(!value);
        }}
        hitSlop={8}
        style={[
          styles.switch,
          { backgroundColor: value ? md.primary : md.surfaceContainerHighest, borderWidth: 2, borderColor: value ? md.primary : md.outline, padding: 4 },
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
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => {
        haptic('select');
        onChange(!value);
      }}
      hitSlop={8}
      style={[styles.switch, { backgroundColor: value ? GREEN : ink.a(0.22) }, value && styles.switchOn]}
    >
      <View style={styles.knob} />
    </Pressable>
  );
}

/** What each Settings style changes: the cards, the icons, the dividers and the dimming. */
export const LOOKS: Record<
  SettingsStyle,
  { label: string; hint: string; icon: number; iconRadius: number; divider: number; dim: string }
> = {
  glass: { label: 'Glass', hint: 'Frosted glass cards over your home screen.', icon: 32, iconRadius: 9, divider: 58, dim: 'rgba(4,8,24,0.6)' },
  classic: { label: 'Classic', hint: 'A tidy grouped list on a solid background, like the iPhone.', icon: 29, iconRadius: 7, divider: 54, dim: '#000000' },
  material: { label: 'Material', hint: 'Soft rounded cards with round icons.', icon: 38, iconRadius: 19, divider: 66, dim: 'rgba(10,12,22,0.94)' },
  minimal: { label: 'Minimal', hint: 'No cards: plain rows with colored symbols.', icon: 28, iconRadius: 0, divider: 52, dim: 'rgba(0,0,0,0.96)' },
};

function useLook() {
  const { settings } = useLauncherSettings();
  return { style: settings.settingsStyle, ...LOOKS[settings.settingsStyle] };
}

/** Colored icon: a rounded square (Glass, Classic), a circle (Material) or just the symbol (Minimal). */
function RowIcon({ icon, color }: { icon: IconName; color: string }) {
  const look = useLook();
  if (look.style === 'minimal') {
    return (
      <View style={{ width: look.icon, alignItems: 'center' }}>
        <Ionicons name={icon} size={23} color={color} />
      </View>
    );
  }
  return (
    <View
      style={[
        styles.rowIcon,
        { backgroundColor: color, width: look.icon, height: look.icon, borderRadius: look.iconRadius },
      ]}
    >
      <Ionicons name={icon} size={look.style === 'classic' ? 16 : look.style === 'material' ? 20 : 17} color="#FFFFFF" />
    </View>
  );
}

export function Section({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const look = useLook();
  const pixel = usePixel();
  const material = look.style === 'material';
  return (
    <View style={styles.section}>
      {title ? (
        <Text style={[styles.sectionTitle, material && styles.sectionTitleMaterial, material && pixel && { color: md.primary }]}>{title}</Text>
      ) : null}
      {look.style === 'glass' ? (
        <Glass themed radius={24} intensity={0.95} style={styles.card}>
          {children}
        </Glass>
      ) : look.style === 'classic' ? (
        <View style={[styles.card, styles.classicCard]}>{children}</View>
      ) : material ? (
        <View style={[styles.card, styles.materialCard, pixel && { backgroundColor: md.surfaceContainer }]}>{children}</View>
      ) : (
        <View style={[styles.card, styles.minimalCard]}>{children}</View>
      )}
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

export function Divider() {
  const look = useLook();
  return <View style={[styles.divider, { marginLeft: look.divider }]} />;
}

/** A row: icon, title, and something on the right (value, switch, chevron). */
export function Row({
  icon,
  color,
  title,
  subtitle,
  right,
  onPress,
  chevron,
}: {
  icon: IconName;
  color: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <RowIcon icon={icon} color={color} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={ink.muted} /> : null}
    </Pressable>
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
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  profileIcon: { width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  profileName: { color: ink.text, fontSize: 18, fontWeight: '600' },
  navBar: { paddingHorizontal: 8, paddingBottom: 8, minHeight: 56 },
  backButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingVertical: 4 },
  backText: { color: BLUE, fontSize: 17 },
  navTitle: { position: 'absolute', left: 0, right: 0, textAlign: 'center', color: ink.text, fontSize: 17, fontWeight: '600', lineHeight: 34 },
  dim: { backgroundColor: 'rgba(4,8,24,0.6)' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  title: { color: ink.text, fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  donePill: { height: 40, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  doneText: { color: ink.text, fontSize: 16, fontWeight: '600' },
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 22 },

  preview: { paddingVertical: 18, paddingHorizontal: 12, alignItems: 'center', gap: 12 },
  previewRow: { flexDirection: 'row', justifyContent: 'center' },
  previewCell: { width: 72, alignItems: 'center', gap: 6 },
  previewTile: { alignItems: 'center', justifyContent: 'center' },
  previewLabel: { color: ink.text, fontSize: 11.5, fontWeight: '500', maxWidth: 72 },
  previewCaption: { color: ink.muted, fontSize: 12.5, fontWeight: '600' },

  section: { gap: 7 },
  sectionTitle: {
    color: ink.muted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingHorizontal: 16,
  },
  footer: { color: ink.muted, fontSize: 13, lineHeight: 18, paddingHorizontal: 16 },
  card: { paddingVertical: 2 },
  classicCard: { backgroundColor: ink.card, borderRadius: 12, overflow: 'hidden' },
  materialCard: { backgroundColor: ink.a(0.11), borderRadius: 30, overflow: 'hidden', paddingVertical: 6 },
  minimalCard: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: ink.a(0.14),
    marginHorizontal: -16,
    paddingHorizontal: 16,
  },
  sectionTitleMaterial: { textTransform: 'none', fontSize: 15, letterSpacing: 0, color: '#8AB4FF' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: ink.a(0.14), marginLeft: 58 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    minHeight: 54,
    paddingVertical: 8,
  },
  rowPressed: { opacity: 0.6 },
  rowIcon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { color: ink.text, fontSize: 16, fontWeight: '500' },
  rowSubtitle: { color: ink.muted, fontSize: 12.5, marginTop: 1 },
  value: { color: ink.muted, fontSize: 15 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: '#FF3B30', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: ink.text, fontSize: 13, fontWeight: '700' },
  doneLink: { color: BLUE, fontSize: 17, fontWeight: '600', paddingVertical: 6 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 6, height: 38, borderRadius: 11, paddingHorizontal: 10 },
  searchSolid: { backgroundColor: ink.card },
  searchGlass: { backgroundColor: ink.a(0.12) },
  searchInput: { flex: 1, color: ink.text, fontSize: 16, paddingVertical: 0 },
  noResults: { color: ink.muted, fontSize: 15, textAlign: 'center', marginTop: 30 },
  valueWarn: { color: '#FF9F0A', fontSize: 15, fontWeight: '600' },

  pickerRow: { paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  pickerHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },

  segmented: { flexDirection: 'row', borderRadius: 14, padding: 3, backgroundColor: ink.a(0.1) },
  segment: { flex: 1, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segmentOn: {
    backgroundColor: ink.a(0.94),
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  segmentText: { color: ink.text, fontSize: 14, fontWeight: '600' },
  segmentTextOn: { color: ink.inverse },

  switch: { width: 52, height: 32, borderRadius: 16, padding: 3, justifyContent: 'center' },
  switchOn: { alignItems: 'flex-end' },
  knob: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: ink.text,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  signature: { color: ink.a(0.4), fontSize: 12, textAlign: 'center', marginTop: 4 },
}));
