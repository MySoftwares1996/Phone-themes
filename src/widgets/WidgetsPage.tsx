import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ComponentProps } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { InstalledApp } from '../../modules/launcher-kit';
import { Glass } from '../components/Glass';
import {
  GAP,
  MIN_UNIT,
  WIDGET_INFO,
  WIDGET_TYPES,
  toRows,
  unitFor,
  useWidgetLayout,
  type PlacedWidget,
  type WidgetSize,
  type WidgetType,
} from './widgetLayout';
import { WidgetView } from './widgets';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TEXT = '#FFFFFF';
const MUTED = 'rgba(255,255,255,0.7)';
const EDIT_BAR = 56;
const SIZE_LABEL: Record<WidgetSize, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
};

/** Width and height of a widget of `size` when a small one is `unit` wide. */
function frameOf(size: WidgetSize, unit: number) {
  const full = unit * 2 + GAP;
  if (size === 'small') return { width: unit, height: unit };
  if (size === 'medium') return { width: full, height: unit };
  return { width: full, height: unit * 2 + GAP };
}

// ---------- Edit mode: jiggle ----------

class Jiggle {
  readonly value = new Animated.Value(0);
  private loop: Animated.CompositeAnimation | null = null;

  set(on: boolean) {
    if (on && !this.loop) {
      this.loop = Animated.loop(
        Animated.sequence([
          Animated.timing(this.value, {
            toValue: 1,
            duration: 130,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(this.value, {
            toValue: -1,
            duration: 260,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(this.value, {
            toValue: 0,
            duration: 130,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      );
      this.loop.start();
    } else if (!on && this.loop) {
      this.loop.stop();
      this.loop = null;
      this.value.setValue(0);
    }
  }
}

function EditableWidget({
  widget,
  index,
  unit,
  editing,
  jiggle,
  active,
  apps,
  onEdit,
  onRemove,
  onHold,
}: {
  widget: PlacedWidget;
  index: number;
  unit: number;
  editing: boolean;
  jiggle: Jiggle;
  active: boolean;
  apps: InstalledApp[];
  onEdit: () => void;
  onRemove: () => void;
  onHold: () => void;
}) {
  const { width, height } = frameOf(widget.size, unit);
  const amount = widget.size === 'small' ? 1.4 : 0.7;
  const rotate = jiggle.value.interpolate({
    inputRange: [-1, 1],
    outputRange: index % 2 ? [`${amount}deg`, `-${amount}deg`] : [`-${amount}deg`, `${amount}deg`],
  });
  return (
    <Animated.View style={{ width, height, transform: [{ rotate }] }}>
      <WidgetView
        widget={widget}
        width={width}
        height={height}
        active={active}
        apps={apps}
        editing={editing}
        onLongPress={onHold}
      />
      {editing && (
        <>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${WIDGET_INFO[widget.type].name} widget`}
            onPress={onEdit}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${WIDGET_INFO[widget.type].name} widget`}
            onPress={onRemove}
            hitSlop={10}
            style={styles.minus}
          >
            <Glass radius={13} tint="#3A3A3C" style={styles.minusGlass}>
              <Ionicons name="remove" size={18} color={TEXT} />
            </Glass>
          </Pressable>
        </>
      )}
    </Animated.View>
  );
}

// ---------- Widget menu (size, move, remove) ----------

function SizeChips({
  sizes,
  value,
  onChange,
  disabled,
}: {
  sizes: WidgetSize[];
  value: WidgetSize;
  onChange: (s: WidgetSize) => void;
  disabled?: (s: WidgetSize) => boolean;
}) {
  return (
    <View style={styles.segmented}>
      {sizes.map((s) => {
        const on = s === value;
        const off = disabled?.(s) && !on;
        return (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityState={{ selected: on, disabled: !!off }}
            disabled={off}
            onPress={() => onChange(s)}
            style={[styles.segment, on && styles.segmentOn, off && styles.segmentOff]}
          >
            <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{SIZE_LABEL[s]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function WidgetMenu({
  widget,
  first,
  last,
  fits,
  onResize,
  onMove,
  onRemove,
  onClose,
}: {
  widget: PlacedWidget;
  first: boolean;
  last: boolean;
  fits: (size: WidgetSize) => boolean;
  onResize: (s: WidgetSize) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const info = WIDGET_INFO[widget.type];
  const action = (icon: IconName, label: string, onPress: () => void, disabled?: boolean, danger?: boolean) => (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Text style={[styles.menuText, danger && styles.danger]}>{label}</Text>
      <Ionicons name={icon} size={20} color={danger ? '#FF453A' : TEXT} />
    </Pressable>
  );
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFill, styles.menuDim]} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.menuWrap} pointerEvents="box-none">
        <Glass radius={26} tint="#1C1F2E" intensity={1} style={styles.menu}>
          <View style={styles.menuHead}>
            <View style={[styles.typeIcon, { backgroundColor: info.color }]}>
              <Ionicons name={info.icon as IconName} size={18} color={TEXT} />
            </View>
            <Text style={styles.menuTitle}>{info.name}</Text>
          </View>
          {info.sizes.length > 1 && (
            <View style={styles.menuBlock}>
              <Text style={styles.menuLabel}>Size</Text>
              <SizeChips sizes={info.sizes} value={widget.size} onChange={onResize} disabled={(s) => !fits(s)} />
            </View>
          )}
          <View style={styles.menuList}>
            {action('arrow-up', 'Move earlier', () => onMove(-1), first)}
            <View style={styles.hairline} />
            {action('arrow-down', 'Move later', () => onMove(1), last)}
            <View style={styles.hairline} />
            {action('remove-circle', 'Remove widget', onRemove, false, true)}
          </View>
        </Glass>
      </View>
    </Modal>
  );
}

// ---------- Widget gallery ----------

function GalleryItem({
  type,
  previewWidth,
  apps,
  fits,
  onAdd,
}: {
  type: WidgetType;
  previewWidth: number;
  apps: InstalledApp[];
  fits: (type: WidgetType, size: WidgetSize) => boolean;
  onAdd: (size: WidgetSize) => void;
}) {
  const info = WIDGET_INFO[type];
  const [size, setSize] = useState<WidgetSize>(info.sizes[0]);
  const unit = Math.min(160, (previewWidth - GAP) / 2);
  const frame = frameOf(size, unit);
  const ok = fits(type, size);
  return (
    <Glass radius={28} intensity={0.9} style={styles.galleryItem}>
      <View style={styles.menuHead}>
        <View style={[styles.typeIcon, { backgroundColor: info.color }]}>
          <Ionicons name={info.icon as IconName} size={18} color={TEXT} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.menuTitle}>{info.name}</Text>
          <Text style={styles.galleryDesc}>{info.description}</Text>
        </View>
      </View>
      <View
        style={[
          styles.previewBox,
          {
            height: frameOf('large', unit).height * (info.sizes.includes('large') ? 1 : 0.5) + 8,
          },
        ]}
      >
        <WidgetView
          widget={{ id: `preview-${type}`, type, size }}
          width={frame.width}
          height={frame.height}
          active
          apps={apps}
          editing
        />
      </View>
      {info.sizes.length > 1 && <SizeChips sizes={info.sizes} value={size} onChange={setSize} />}
      <Pressable
        accessibilityRole="button"
        disabled={!ok}
        onPress={() => onAdd(size)}
        style={({ pressed }) => [styles.addButton, !ok && styles.addButtonOff, pressed && styles.pressed]}
      >
        <Ionicons name={ok ? 'add-circle' : 'alert-circle'} size={18} color={ok ? '#0B1B2B' : MUTED} />
        <Text style={[styles.addText, !ok && styles.addTextOff]}>
          {ok ? 'Add widget' : 'No space — remove one first'}
        </Text>
      </Pressable>
    </Glass>
  );
}

function WidgetGallery({
  visible,
  apps,
  fits,
  onAdd,
  onClose,
}: {
  visible: boolean;
  apps: InstalledApp[];
  fits: (type: WidgetType, size: WidgetSize) => boolean;
  onAdd: (type: WidgetType, size: WidgetSize) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.gallery, { paddingTop: insets.top + 12 }]}>
        <View style={styles.galleryHeader}>
          <Text style={styles.galleryTitle}>Widgets</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10}>
            <Glass radius={18} style={styles.closeGlass}>
              <Ionicons name="close" size={20} color={TEXT} />
            </Glass>
          </Pressable>
        </View>
        <ScrollView
          contentContainerStyle={[styles.galleryList, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
        >
          {visible &&
            WIDGET_TYPES.map((type) => (
              <GalleryItem
                key={type}
                type={type}
                previewWidth={width - 32 - 32}
                apps={apps}
                fits={fits}
                onAdd={(size) => {
                  onAdd(type, size);
                  onClose();
                }}
              />
            ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

// ---------- The page ----------

/**
 * The widgets page, left of the first home page (or the home screen itself in
 * the Drawer layout). Touch and hold to edit, like iOS 26: widgets jiggle,
 * − removes, tap one to resize or move it, + opens the widget gallery.
 */
export function WidgetsPage({ apps, active }: { apps: InstalledApp[]; active: boolean }) {
  const layout = useWidgetLayout();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [editing, setEditing] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [jiggle] = useState(() => new Jiggle());

  useEffect(() => {
    jiggle.set(editing);
    return () => jiggle.set(false);
  }, [editing, jiggle]);

  // Leave edit mode when the page goes off screen.
  useEffect(() => {
    if (!active) {
      const t = setTimeout(() => setEditing(false), 0);
      return () => clearTimeout(t);
    }
  }, [active]);

  const onLayout = (e: LayoutChangeEvent) => setBox(e.nativeEvent.layout);
  const areaWidth = box.width - 40;
  const areaHeight = box.height - EDIT_BAR - 16;
  const fitsList = (list: PlacedWidget[]) => unitFor(toRows(list), areaWidth, areaHeight) >= MIN_UNIT;
  const rows = toRows(layout.widgets);
  const unit = Math.max(MIN_UNIT * 0.8, unitFor(rows, areaWidth, editing ? areaHeight : box.height - 16));

  const menuWidget = layout.widgets.find((w) => w.id === menuFor);
  const menuIndex = menuWidget ? layout.widgets.indexOf(menuWidget) : -1;
  let index = 0;

  const startEditing = () => setEditing(true);

  return (
    <View style={[styles.page, editing && { paddingTop: EDIT_BAR }]} onLayout={onLayout}>
      {/* Touch and hold empty space to edit; tap it to finish. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onLongPress={startEditing}
        delayLongPress={400}
        onPress={editing ? () => setEditing(false) : undefined}
        accessibilityLabel={editing ? 'Finish editing widgets' : 'Widgets page. Touch and hold to edit'}
      />

      {editing && (
        <View style={[styles.editBar, { width: areaWidth }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add widget"
            onPress={() => setGalleryOpen(true)}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Glass radius={20} style={styles.plus}>
              <Ionicons name="add" size={24} color={TEXT} />
            </Glass>
          </Pressable>
          <Text style={styles.editHint}>Tap a widget to resize or move</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setEditing(false)}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Glass radius={20} style={styles.donePill}>
              <Text style={styles.doneText}>Done</Text>
            </Glass>
          </Pressable>
        </View>
      )}

      {box.width > 0 && (
        <View style={[styles.rows, { gap: GAP }]} pointerEvents="box-none">
          {rows.map((row) => {
            const items = row.kind === 'pair' ? row.items : [row.item];
            return (
              <View key={items[0].id} style={[styles.row, { width: unit * 2 + GAP }]} pointerEvents="box-none">
                {items.map((w) => {
                  const i = index++;
                  return (
                    <EditableWidget
                      key={w.id}
                      widget={w}
                      index={i}
                      unit={unit}
                      editing={editing}
                      jiggle={jiggle}
                      active={active}
                      apps={apps}
                      onEdit={() => setMenuFor(w.id)}
                      onRemove={() => layout.remove(w.id)}
                      onHold={startEditing}
                    />
                  );
                })}
              </View>
            );
          })}
          {layout.widgets.length === 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setEditing(true);
                setGalleryOpen(true);
              }}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Glass radius={24} style={styles.empty}>
                <Ionicons name="add-circle" size={28} color={TEXT} />
                <Text style={styles.emptyText}>Add widgets</Text>
              </Glass>
            </Pressable>
          )}
        </View>
      )}

      {menuWidget && (
        <WidgetMenu
          widget={menuWidget}
          first={menuIndex === 0}
          last={menuIndex === layout.widgets.length - 1}
          fits={(size) => fitsList(layout.widgets.map((w) => (w.id === menuWidget.id ? { ...w, size } : w)))}
          onResize={(size) => layout.resize(menuWidget.id, size)}
          onMove={(by) => layout.move(menuWidget.id, by)}
          onRemove={() => {
            layout.remove(menuWidget.id);
            setMenuFor(null);
          }}
          onClose={() => setMenuFor(null)}
        />
      )}

      <WidgetGallery
        visible={galleryOpen}
        apps={apps}
        fits={(type, size) => fitsList([...layout.widgets, { id: 'new', type, size }])}
        onAdd={(type, size) => layout.add(type, size)}
        onClose={() => setGalleryOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  flex: { flex: 1 },
  rows: { alignItems: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.35 },
  editBar: {
    position: 'absolute',
    top: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
    zIndex: 2,
  },
  editHint: {
    flex: 1,
    color: MUTED,
    fontSize: 12.5,
    textAlign: 'center',
    marginHorizontal: 8,
  },
  plus: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donePill: {
    height: 40,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: { color: TEXT, fontSize: 15, fontWeight: '700' },
  minus: { position: 'absolute', top: -8, left: -8 },
  minusGlass: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    paddingVertical: 22,
    paddingHorizontal: 36,
    alignItems: 'center',
    gap: 6,
  },
  emptyText: { color: TEXT, fontSize: 15, fontWeight: '600' },

  menuDim: { backgroundColor: 'rgba(0,0,0,0.5)' },
  menuWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  menu: { width: '100%', maxWidth: 360, padding: 16, gap: 14, backgroundColor: 'rgba(22,25,38,0.94)' },
  menuHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  typeIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitle: { color: TEXT, fontSize: 17, fontWeight: '700' },
  menuBlock: { gap: 8 },
  menuLabel: {
    color: MUTED,
    fontSize: 12.5,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  menuList: { borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.08)' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    height: 48,
  },
  menuText: { color: TEXT, fontSize: 16 },
  danger: { color: '#FF453A' },
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.16)',
    marginLeft: 14,
  },

  segmented: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 3,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  segment: {
    flex: 1,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOn: { backgroundColor: 'rgba(255,255,255,0.94)' },
  segmentOff: { opacity: 0.35 },
  segmentText: { color: TEXT, fontSize: 14, fontWeight: '600' },
  segmentTextOn: { color: '#0B1B2B' },

  gallery: { flex: 1, backgroundColor: 'rgba(8,12,30,0.96)' },
  galleryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  galleryTitle: { color: TEXT, fontSize: 32, fontWeight: '700' },
  closeGlass: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryList: { paddingHorizontal: 16, gap: 16 },
  galleryItem: { padding: 16, gap: 14 },
  galleryDesc: { color: MUTED, fontSize: 13, marginTop: 1 },
  previewBox: { alignItems: 'center', justifyContent: 'center' },
  addButton: {
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.94)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  addButtonOff: { backgroundColor: 'rgba(255,255,255,0.12)' },
  addText: { color: '#0B1B2B', fontSize: 15, fontWeight: '700' },
  addTextOff: { color: MUTED },
});
