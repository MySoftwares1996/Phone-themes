import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, Fragment, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { SoftPressable as Pressable } from '../../design/SoftPressable';
import { Text } from '../../design/systemFont';
import { space } from '../../design/tokens';
import { themed } from '../../pixel/md';

/**
 * The look of every Settings page: the Control Center's glass. Frosted cards and round buttons with white words on a
 * deep background, the same in light and dark (that choice is for the home screen, its menus and the App Library).
 */
export const PAGE = '#131F36';
export const INK = '#FFFFFF';
export const DIM = 'rgba(255,255,255,0.68)';
export const LINE = 'rgba(255,255,255,0.14)';
export const FILL = 'rgba(255,255,255,0.14)';
/** A glass card, or a round button on the page. */
export const CARD = 'rgba(255,255,255,0.11)';
/** The lit edge of a pane of glass. */
export const EDGE = 'rgba(255,255,255,0.2)';
/** The page's own colours, top to bottom. */
export const BACKDROP = ['#3A2D66', '#17405A', '#132238'] as const;
export const ACCENT = '#0A6FE8';
export const TINTS = { violet: '#5E5CE6', orange: '#FF453A', green: '#30B352', blue: '#0A84FF', grey: '#8E8E93' } as const;
/** A white round or capsule button lifted off the page. */
export const LIFT = '0px 2px 8px rgba(0,0,0,0.08)';

export function Divider({ inset }: { inset?: boolean }) {
  return <View style={[styles.divider, inset && styles.dividerInset]} />;
}

/** A round glass button with its name under it, as in the Control Center. Lit when `on`. */
export function Orb({
  label,
  name = label,
  icon,
  onPress,
  on,
  tint = TINTS.green,
  toggle,
}: {
  /** What is read out, and the name under it unless `name` says it shorter. */
  label: string;
  name?: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  on?: boolean;
  tint?: string;
  /** It switches something on and off, rather than opening it. */
  toggle?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={toggle ? 'switch' : 'button'}
      accessibilityState={toggle ? { checked: !!on } : undefined}
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.orb}
    >
      <View style={[styles.orbRound, on && { backgroundColor: tint, borderColor: tint }]}>
        <Ionicons name={icon} size={24} color={INK} />
      </View>
      <Text numberOfLines={2} style={styles.orbName}>{name}</Text>
    </Pressable>
  );
}

/** Round buttons, four to a row. */
export function Orbs({ children }: { children: ReactNode }) {
  return <View style={styles.orbs}>{children}</View>;
}

/** A small heading over a card. */
export function Heading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" style={styles.heading}>
      {children.toUpperCase()}
    </Text>
  );
}

/** One white card; several rows inside are parted by thin lines, which start after the icons when there are any. */
export function Card({ children, icons }: { children: ReactNode; icons?: boolean }) {
  return (
    <View style={styles.card}>
      {Children.toArray(children).map((child, i) => (
        <Fragment key={i}>
          {i > 0 && <Divider inset={icons} />}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

/** A row: a coloured icon, the name with one line under it, and something on the right (value, chevron). */
export function Row({
  title,
  subtitle,
  value,
  icon,
  tint = TINTS.violet,
  left,
  right,
  onPress,
  chevron,
}: {
  title: string;
  subtitle?: string;
  /** A short word on the right, such as the choice in use. */
  value?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  tint?: string;
  /** Something of its own in the icon's place. */
  left?: ReactNode;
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
      {icon ? (
        <View style={[styles.iconBox, { backgroundColor: tint }]}>
          <Ionicons name={icon} size={18} color="#FFFFFF" />
        </View>
      ) : (
        left
      )}
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={DIM} /> : null}
    </Pressable>
  );
}

export const styles = themed(() => ({
  fill: { flex: 1 },
  grow: { flexGrow: 1, gap: space.md },
  peek: { minHeight: 56, justifyContent: 'center', paddingHorizontal: space.xl },
  peekText: { color: 'rgba(255,255,255,0.45)', fontSize: 20, fontWeight: '800' },
  sheet: { flex: 1, paddingTop: space.md, borderTopLeftRadius: 32, borderTopRightRadius: 32, borderWidth: 1, borderBottomWidth: 0, borderColor: EDGE, backgroundColor: CARD },
  sheetTitle: { flex: 1, color: INK, fontSize: 24, fontWeight: '800' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  title: { color: INK, fontSize: 32, fontWeight: '800', paddingHorizontal: space.xs },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' },
  doneButton: { minHeight: 44, minWidth: 44, boxShadow: LIFT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md, borderRadius: 22, backgroundColor: CARD },
  doneText: { color: INK, fontSize: 14, fontWeight: '700' },
  content: { paddingHorizontal: space.lg, paddingTop: space.sm, flexGrow: 1, gap: space.md },

  card: { borderRadius: 26, borderWidth: 1, borderColor: EDGE, backgroundColor: CARD, paddingHorizontal: space.lg },
  orbs: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md },
  orb: { width: '25%', alignItems: 'center', gap: 6 },
  orbRound: { width: 60, height: 60, borderRadius: 30, borderWidth: 1, borderColor: EDGE, backgroundColor: FILL, alignItems: 'center', justifyContent: 'center' },
  orbName: { color: INK, fontSize: 12, textAlign: 'center' },
  heading: { color: DIM, fontSize: 12, letterSpacing: 0.5, marginLeft: space.lg, marginBottom: -space.xs },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: LINE, marginRight: -space.lg },
  dividerInset: { marginLeft: 30 + space.md },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 54, paddingVertical: space.sm },
  rowPressed: { opacity: 0.5 },
  rowText: { flex: 1, minWidth: 0 },
  iconBox: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: INK, fontSize: 16, fontWeight: '500' },
  rowSubtitle: { color: DIM, fontSize: 12, marginTop: 2 },
  value: { color: DIM, fontSize: 15 },
  valueWarn: { color: '#FFB95C', fontSize: 14, fontWeight: '700' },
}));
