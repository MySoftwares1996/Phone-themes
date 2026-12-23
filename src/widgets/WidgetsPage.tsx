import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ComponentProps } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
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
import { InstalledAppIcon } from '../components/InstalledAppIcon';
import { openHomeMenu } from '../components/HomeMenu';
import {
  GAP,
  LINE_HEIGHT,
  MIN_UNIT,
  WIDGET_INFO,
  WIDGET_TYPES,
  toRows,
  unitFor,
  isLineRow,
  heightFactor,
  rowFactor,
  useAutoHeight,
  useWidgetsAlign,
  lookOf,
  shapeFor,
  useWidgetLayout,
  type HeightStep,
  type Look,
  type PlacedWidget,
  type WidgetSize,
  type WidgetsAlign,
  type WidgetType,
} from './widgetLayout';
import { useBackLayer } from '../backStack';
import { setWidgetLook, useWidgetLook, type WidgetLook } from './widgetLook';
import { setWidgetEditing } from './editState';
import { useAskingWidgets } from './askRows';
import { WidgetView } from './widgets';
import { AppWidgetPicker } from './AppWidgetPicker';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TEXT = '#FFFFFF';
const MUTED = 'rgba(255,255,255,0.7)';
const EDIT_BAR = 56;
/** Edit mode: the bar, the Auto height switch under it, then the Top, Middle, Bottom choice and the widget look. */
const EDIT_TOP = EDIT_BAR + 116;
const SIZE_LABEL: Record<WidgetSize, string> = { small: 'Small', medium: 'Medium', large: 'Large' };
const WIDTH_LABEL: Record<Look['width'], string> = { half: 'Half', full: 'Full' };
const HEIGHT_LABEL: Record<Look['height'], string> = { short: 'Short', normal: 'Normal', tall: 'Tall', double: 'Double' };
const LOOK_LABEL: Record<WidgetLook, string> = { soft: 'Soft dark', light: 'Light', clear: 'Clear' };
const ALIGN_LABEL: Record<WidgetsAlign, string> = { top: 'Top', middle: 'Middle', bottom: 'Bottom' };

/** A width and height a widget can be (the size, plus a height step if set by hand). */
type Shape = { size: WidgetSize; step?: HeightStep };
const sameShape = (a: Shape, b: Shape) => a.size === b.size && a.step === b.step;
const shapeLabel = (s: Shape) => {
  const look = lookOf(s);
  return `${WIDTH_LABEL[look.width]} · ${HEIGHT_LABEL[look.height]}`;
};

/** Width and height of a widget of `size` when a small one is `unit` wide (twice as tall: two squares and the gap). */
function frameOf(size: WidgetSize, unit: number, factor = 1) {
  const full = unit * 2 + GAP;
  return { width: size === 'small' ? unit : full, height: factor >= 2 ? unit * 2 + GAP : unit * factor };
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

/** The shape a corner drag asks for: Full past 1.5 units wide; the height snaps to the nearest step. */
function shapeForDrag(widget: PlacedWidget, unit: number, factor: number, dx: number, dy: number): Shape {
  const { width, height } = frameOf(widget.size, unit, factor);
  const wide = width + dx > unit * 1.5;
  const ratio = (height + dy) / unit;
  const height_: Look['height'] = ratio < 0.8 ? 'short' : ratio < 1.25 ? 'normal' : ratio < 1.75 ? 'tall' : 'double';
  const look: Look = { width: wide ? 'full' : 'half', height: height_ };
  return (
    shapeFor(widget.type, look) ??
    shapeFor(widget.type, { ...look, width: 'full' }) ??
    shapeFor(widget.type, { ...look, height: 'normal' }) ??
    { size: widget.size, step: widget.step }
  );
}

type DragHandlers = {
  onMoveEnd: (dx: number, dy: number) => void;
  onResizing: (dx: number, dy: number) => void;
  onResizeEnd: (dx: number, dy: number) => void;
};

/** Edit-mode gestures: drag the widget to move it, drag its corner to resize. */
class WidgetDrag {
  readonly pan = new Animated.ValueXY();
  readonly lift = new Animated.Value(0);
  readonly body: ReturnType<typeof PanResponder.create>['panHandlers'];
  readonly corner: ReturnType<typeof PanResponder.create>['panHandlers'];
  private h: DragHandlers = { onMoveEnd: () => {}, onResizing: () => {}, onResizeEnd: () => {} };
  private onDragging: (on: boolean) => void = () => {};

  constructor() {
    this.body = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        this.onDragging(true);
        Animated.spring(this.lift, { toValue: 1, useNativeDriver: true }).start();
      },
      onPanResponderMove: Animated.event([null, { dx: this.pan.x, dy: this.pan.y }], { useNativeDriver: false }),
      onPanResponderRelease: (_, g) => this.endMove(g.dx, g.dy),
      onPanResponderTerminate: () => this.endMove(0, 0),
    }).panHandlers;

    this.corner = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => this.onDragging(true),
      onPanResponderMove: (_, g) => this.h.onResizing(g.dx, g.dy),
      onPanResponderRelease: (_, g) => {
        this.onDragging(false);
        this.h.onResizeEnd(g.dx, g.dy);
      },
      onPanResponderTerminate: () => {
        this.onDragging(false);
        this.h.onResizeEnd(0, 0);
      },
    }).panHandlers;
  }

  private endMove(dx: number, dy: number) {
    this.h.onMoveEnd(dx, dy);
    this.pan.setValue({ x: 0, y: 0 });
    this.lift.setValue(0);
    this.onDragging(false);
  }

  set(handlers: DragHandlers, onDragging: (on: boolean) => void) {
    this.h = handlers;
    this.onDragging = onDragging;
  }
}

function EditableWidget({
  widget,
  index,
  unit,
  factor,
  line,
  editing,
  jiggle,
  active,
  apps,
  fits,
  onEdit,
  onRemove,
  onHold,
  onDrop,
  onResize,
  onLift,
}: {
  widget: PlacedWidget;
  index: number;
  unit: number;
  /** Share of a square this widget's row is tall (see heightFactor). */
  factor: number;
  /** Drawn as one line across the page (see isLineRow); never while editing. */
  line: boolean;
  editing: boolean;
  jiggle: Jiggle;
  active: boolean;
  apps: InstalledApp[];
  fits: (shape: Shape) => boolean;
  onEdit: () => void;
  onRemove: () => void;
  onHold: () => void;
  /** Dropped after moving by dx, dy. */
  onDrop: (dx: number, dy: number) => void;
  onResize: (shape: Shape) => void;
  /** A drag on this widget started (true) or ended (false). */
  onLift: (on: boolean) => void;
}) {
  const { width, height } = line ? { width: unit * 2 + GAP, height: LINE_HEIGHT } : frameOf(widget.size, unit, factor);
  const [drag] = useState(() => new WidgetDrag());
  const [dragging, setDragging] = useState(false);
  /** Size shown by the outline while the corner is dragged. */
  const [ghost, setGhost] = useState<Shape | null>(null);

  useEffect(() => {
    drag.set(
      {
        onMoveEnd: onDrop,
        onResizing: (dx, dy) => setGhost(shapeForDrag(widget, unit, factor, dx, dy)),
        onResizeEnd: (dx, dy) => {
          const shape = shapeForDrag(widget, unit, factor, dx, dy);
          setGhost(null);
          if (!sameShape(shape, widget) && fits(shape)) onResize(shape);
        },
      },
      (on) => {
        setDragging(on);
        onLift(on);
      },
    );
  }, [drag, widget, unit, factor, fits, onDrop, onResize, onLift]);

  const amount = widget.size === 'small' ? 1.4 : 0.7;
  const rotate = jiggle.value.interpolate({
    inputRange: [-1, 1],
    outputRange: index % 2 ? [`${amount}deg`, `-${amount}deg`] : [`-${amount}deg`, `${amount}deg`],
  });
  const scale = drag.lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const ghostFrame = ghost ? frameOf(ghost.size, unit, heightFactor(widget.type, ghost.size, true, ghost.step)) : null;
  const ghostOk = ghost ? sameShape(ghost, widget) || fits(ghost) : true;
  const radius = Math.min(28, height * 0.2);

  return (
    <Animated.View
      style={{
        width,
        height,
        zIndex: dragging || ghost ? 10 : 0,
        elevation: dragging ? 12 : 0,
        transform: [{ translateX: drag.pan.x }, { translateY: drag.pan.y }],
      }}
      {...(editing ? drag.body : undefined)}
    >
      <Animated.View style={{ width, height, transform: [{ scale }, { rotate: dragging ? '0deg' : rotate }] }}>
        <WidgetView
          widget={widget}
          width={width}
          height={height}
          line={line}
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
              accessibilityLabel={`Edit ${widget.label ?? WIDGET_INFO[widget.type].name} widget`}
              accessibilityHint="Drag to move. Drag the corner to resize."
              onPress={onEdit}
            />
            {ghostFrame && (
              <View
                pointerEvents="none"
                style={[
                  styles.ghost,
                  {
                    width: ghostFrame.width,
                    height: ghostFrame.height,
                    borderRadius: Math.min(28, ghostFrame.height * 0.2),
                    borderColor: ghostOk ? 'rgba(255,255,255,0.9)' : '#FF453A',
                  },
                ]}
              >
                <Text style={styles.ghostText}>{ghostOk ? shapeLabel(ghost!) : 'No space'}</Text>
              </View>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${widget.label ?? WIDGET_INFO[widget.type].name} widget`}
              onPress={onRemove}
              hitSlop={10}
              style={styles.minus}
            >
              <Glass radius={13} tint="#3A3A3C" style={styles.minusGlass}>
                <Ionicons name="remove" size={18} color={TEXT} />
              </Glass>
            </Pressable>
            {WIDGET_INFO[widget.type].sizes.length > 1 && (
              <View
                {...drag.corner}
                accessibilityLabel={`Resize ${WIDGET_INFO[widget.type].name} widget`}
                style={styles.cornerArea}
              >
                <View style={[styles.corner, { borderBottomRightRadius: radius * 0.75 }]} />
              </View>
            )}
          </>
        )}
      </Animated.View>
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

function LookChips<T extends string>({
  options,
  value,
  label,
  enabled,
  onChange,
}: {
  options: T[];
  value: T;
  label: (v: T) => string;
  enabled: (v: T) => boolean;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((v) => {
        const on = v === value;
        const off = !on && !enabled(v);
        return (
          <Pressable
            key={v}
            accessibilityRole="button"
            accessibilityState={{ selected: on, disabled: off }}
            disabled={off}
            onPress={() => onChange(v)}
            style={[styles.segment, on && styles.segmentOn, off && styles.segmentOff]}
          >
            <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{label(v)}</Text>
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
  fits: (shape: Shape) => boolean;
  onResize: (shape: Shape) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const info = WIDGET_INFO[widget.type];
  const look = lookOf(widget);
  /** Whether this widget can be that wide and tall, and the page has room for it. */
  const canBe = (l: Look) => {
    const shape = shapeFor(widget.type, l);
    return !!shape && (sameShape(shape, widget) || fits(shape));
  };
  const choose = (l: Look) => {
    const shape = shapeFor(widget.type, l);
    if (shape) onResize(shape);
  };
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
          <View style={styles.menuBlock}>
            <Text style={styles.menuLabel}>Width</Text>
            <LookChips<Look['width']>
              options={['half', 'full']}
              value={look.width}
              label={(v) => WIDTH_LABEL[v]}
              enabled={(v) => canBe({ ...look, width: v })}
              onChange={(v) => choose({ ...look, width: v })}
            />
          </View>
          <View style={styles.menuBlock}>
            <Text style={styles.menuLabel}>Height</Text>
            <LookChips<Look['height']>
              options={['short', 'normal', 'tall', 'double']}
              value={look.height}
              label={(v) => HEIGHT_LABEL[v]}
              enabled={(v) => canBe({ ...look, height: v })}
              onChange={(v) => choose({ ...look, height: v })}
            />
          </View>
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
  onAdd: (size: WidgetSize, app?: string) => void;
}) {
  const info = WIDGET_INFO[type];
  const [size, setSize] = useState<WidgetSize>(info.sizes[0]);
  // The App widget shows one installed app of your choice.
  const [app, setApp] = useState<string | undefined>(apps[0]?.packageName);
  const unit = Math.min(160, (previewWidth - GAP) / 2);
  const frame = frameOf(size, unit, heightFactor(type, size));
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
          widget={{ id: `preview-${type}`, type, size, ...(type === 'app' ? { app } : {}) }}
          width={frame.width}
          height={frame.height}
          active
          apps={apps}
          editing
        />
      </View>
      {type === 'app' && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.appPick}>
          {apps.map((a) => (
            <Pressable
              key={a.packageName}
              accessibilityRole="button"
              accessibilityLabel={`Use ${a.label}`}
              accessibilityState={{ selected: a.packageName === app }}
              onPress={() => setApp(a.packageName)}
              style={[styles.appPickItem, a.packageName === app && styles.appPickOn]}
            >
              <View pointerEvents="none">
                <InstalledAppIcon app={a} width={56} tileSize={44} showLabel={false} />
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {info.sizes.length > 1 && <SizeChips sizes={info.sizes} value={size} onChange={setSize} />}
      <Pressable
        accessibilityRole="button"
        disabled={!ok}
        onPress={() => onAdd(size, type === 'app' ? app : undefined)}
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
  onAddHosted,
  onClose,
}: {
  visible: boolean;
  apps: InstalledApp[];
  fits: (type: WidgetType, size: WidgetSize) => boolean;
  onAdd: (type: WidgetType, size: WidgetSize, app?: string) => void;
  onAddHosted: (hostId: number, provider: string, label: string, size: WidgetSize) => void;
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
                onAdd={(size, app) => {
                  onAdd(type, size, app);
                  onClose();
                }}
              />
            ))}
          <AppWidgetPicker
            visible={visible}
            fits={(size) => fits('android', size)}
            onAdded={(hostId, provider, label, size) => {
              onAddHosted(hostId, provider, label, size);
              onClose();
            }}
          />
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
  const insets = useSafeAreaInsets();
  const [auto, setAuto] = useAutoHeight();
  const [align, setAlign] = useWidgetsAlign();
  const look = useWidgetLook();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [editing, setEditing] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [jiggle] = useState(() => new Jiggle());
  const [liftedRow, setLiftedRow] = useState<number | null>(null);

  useEffect(() => {
    jiggle.set(editing);
    setWidgetEditing(editing);
    return () => {
      jiggle.set(false);
      setWidgetEditing(false);
    };
  }, [editing, jiggle]);

  // Back leaves edit mode.
  useBackLayer(editing, () => setEditing(false));

  // Leave edit mode when the page goes off screen.
  useEffect(() => {
    if (!active) {
      const t = setTimeout(() => setEditing(false), 0);
      return () => clearTimeout(t);
    }
  }, [active]);

  const onLayout = (e: LayoutChangeEvent) => setBox(e.nativeEvent.layout);
  const areaWidth = box.width - 40;
  const topPad = insets.top + 12;
  const areaHeight = box.height - EDIT_TOP - 16;
  const fitsList = (list: PlacedWidget[]) => unitFor(toRows(list), areaWidth, areaHeight, auto) >= MIN_UNIT;
  const withShape = (id: string, shape: Shape) =>
    layout.widgets.map((x) => (x.id === id ? { ...x, size: shape.size, step: shape.step } : x));
  const rows = toRows(layout.widgets);
  const asking = useAskingWidgets();
  // While editing every widget is its real card, so it can be moved and resized.
  const lines = editing ? [] : rows.filter((row) => isLineRow(row, asking, auto));
  const unit = Math.max(MIN_UNIT * 0.8, unitFor(rows, areaWidth, editing ? areaHeight : box.height - topPad - 16, auto, lines));

  // Where each widget sits (relative to the widget block), for drag and drop.
  const frames = new Map<string, { x: number; y: number; w: number; h: number }>();
  {
    let y = 0;
    for (const row of rows) {
      const items = row.kind === 'pair' ? row.items : [row.item];
      const factor = rowFactor(row, auto);
      let x = 0;
      let rowH = 0;
      for (const w of items) {
        const f = frameOf(w.size, unit, factor);
        frames.set(w.id, { x, y, w: f.width, h: f.height });
        x += f.width + GAP;
        rowH = Math.max(rowH, f.height);
      }
      y += rowH + GAP;
    }
  }

  const dropAt = (id: string, dx: number, dy: number) => {
    const from = layout.widgets.findIndex((w) => w.id === id);
    const f = frames.get(id);
    if (from < 0 || !f || Math.hypot(dx, dy) < 24) return;
    const cx = f.x + f.w / 2 + dx;
    const cy = f.y + f.h / 2 + dy;
    let best = from;
    let bestDistance = Infinity;
    layout.widgets.forEach((w, i) => {
      const g = frames.get(w.id);
      if (!g) return;
      const inside = cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h;
      const d = inside ? -1 : Math.hypot(cx - (g.x + g.w / 2), cy - (g.y + g.h / 2));
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    if (best !== from) layout.reorder(id, best);
  };

  const menuWidget = layout.widgets.find((w) => w.id === menuFor);
  const menuIndex = menuWidget ? layout.widgets.indexOf(menuWidget) : -1;
  let index = 0;

  const startEditing = () => setEditing(true);

  return (
    <View
      style={[
        styles.page,
        {
          paddingTop: editing ? EDIT_TOP : topPad,
          // Top is how it has always been; Middle and Bottom move the block within the page (above the dock and
          // the Search pill, which are not part of this page).
          justifyContent: align === 'top' ? 'flex-start' : align === 'middle' ? 'center' : 'flex-end',
          paddingBottom: align === 'bottom' ? 16 : 8,
        },
      ]}
      onLayout={onLayout}
    >
      {/* Touch and hold empty space to edit; tap it to finish. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onLongPress={editing ? undefined : (e) => openHomeMenu(e, startEditing)}
        delayLongPress={400}
        onPress={editing ? () => setEditing(false) : undefined}
        accessibilityLabel={
          editing ? 'Finish editing widgets' : 'Widgets page. Touch and hold for the home screen menu'
        }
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
          <Text style={styles.editHint}>Drag to move · drag ⌟ to resize</Text>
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

      {editing && (
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: auto }}
          accessibilityLabel="Auto height"
          onPress={() => setAuto(!auto)}
          style={({ pressed }) => [styles.autoRow, { top: 54 }, pressed && styles.pressed]}
        >
          <Glass radius={18} style={styles.autoPill}>
            <Ionicons name={auto ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={TEXT} />
            <Text style={styles.autoText}>Auto height</Text>
          </Glass>
        </Pressable>
      )}

      {editing && (
        <View style={[styles.autoRow, { top: 92 }]} accessibilityRole="radiogroup" accessibilityLabel="Place the widgets">
          <Glass radius={18} style={styles.placePill}>
            {(['top', 'middle', 'bottom'] as const).map((a) => (
              <Pressable
                key={a}
                accessibilityRole="radio"
                accessibilityState={{ selected: align === a }}
                onPress={() => setAlign(a)}
                style={[styles.placeOpt, align === a && styles.placeOptOn]}
              >
                <Text style={[styles.autoText, align === a && styles.placeTextOn]}>{ALIGN_LABEL[a]}</Text>
              </Pressable>
            ))}
          </Glass>
        </View>
      )}

      {editing && (
        <View style={[styles.autoRow, { top: 130 }]} accessibilityRole="radiogroup" accessibilityLabel="Widget look">
          <Glass radius={18} style={styles.placePill}>
            {(['soft', 'light', 'clear'] as const).map((l) => (
              <Pressable
                key={l}
                accessibilityRole="radio"
                accessibilityState={{ selected: look === l }}
                onPress={() => setWidgetLook(l)}
                style={[styles.placeOpt, look === l && styles.placeOptOn]}
              >
                <Text style={[styles.autoText, look === l && styles.placeTextOn]}>{LOOK_LABEL[l]}</Text>
              </Pressable>
            ))}
          </Glass>
        </View>
      )}

      {box.width > 0 && (
        <View style={[styles.rows, { gap: GAP }]} pointerEvents="box-none">
          {rows.map((row, r) => {
            const items = row.kind === 'pair' ? row.items : [row.item];
            return (
              <View
                key={items[0].id}
                style={[styles.row, { width: unit * 2 + GAP, zIndex: liftedRow === r ? 10 : 0 }]}
                pointerEvents="box-none"
              >
                {items.map((w) => {
                  const i = index++;
                  return (
                    <EditableWidget
                      key={w.id}
                      widget={w}
                      index={i}
                      unit={unit}
                      factor={rowFactor(row, auto)}
                      line={lines.includes(row)}
                      editing={editing}
                      jiggle={jiggle}
                      active={active}
                      apps={apps}
                      onEdit={() => setMenuFor(w.id)}
                      onRemove={() => layout.remove(w.id)}
                      onHold={startEditing}
                      fits={(shape) => fitsList(withShape(w.id, shape))}
                      onDrop={(dx, dy) => dropAt(w.id, dx, dy)}
                      onResize={(shape) => layout.resize(w.id, shape.size, shape.step)}
                      onLift={(on) => setLiftedRow(on ? r : null)}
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
          fits={(shape) => fitsList(withShape(menuWidget.id, shape))}
          onResize={(shape) => layout.resize(menuWidget.id, shape.size, shape.step)}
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
        onAdd={(type, size, app) => layout.add(type, size, app)}
        onAddHosted={layout.addHosted}
        onClose={() => setGalleryOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  appPick: { gap: 8, paddingVertical: 6 },
  appPickItem: { padding: 4, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  appPickOn: { borderColor: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.14)' },
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingBottom: 8,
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
  autoRow: { position: 'absolute', zIndex: 2, alignSelf: 'center' },
  autoPill: { height: 34, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  autoText: { color: TEXT, fontSize: 13.5, fontWeight: '600' },
  placePill: { height: 34, padding: 3, flexDirection: 'row', alignItems: 'center', gap: 2 },
  placeOpt: { height: 28, paddingHorizontal: 14, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  placeOptOn: { backgroundColor: 'rgba(255,255,255,0.94)' },
  placeTextOn: { color: '#0B1B2B' },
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
  ghost: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderWidth: 2,
    borderStyle: 'dashed',
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: { color: TEXT, fontSize: 14, fontWeight: '700' },
  cornerArea: {
    position: 'absolute',
    right: -10,
    bottom: -10,
    width: 48,
    height: 48,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    padding: 10,
  },
  corner: { width: 22, height: 22, borderRightWidth: 4, borderBottomWidth: 4, borderColor: '#FFFFFF' },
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
