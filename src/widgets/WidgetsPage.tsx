import Ionicons from '@expo/vector-icons/Ionicons';
import { BarWords } from '../design/BarWords';
import { SOFT_SCROLL } from '../design/softScroll';
import { SoftPressable as Pressable } from '../design/SoftPressable';
import { PopIn } from '../design/PopIn';
import { Popup, popupOpen } from '../design/Popup';
import { WIDGET_STYLES } from '../settings/homeOptions';
import { useLauncherSettings } from '../settings/LauncherSettings';
import { canStack, MOST, stackable, withStack } from './stack';
import { Stacked } from './Stacked';
import { type ComponentProps, type ReactNode, memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  ScrollView,
  Platform,
  StyleSheet,
  ToastAndroid,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { dragging } from '../design/dragging';
import { Text } from '../design/systemFont';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { InstalledApp } from '../../modules/launcher-kit';
import { Glass } from '../components/Glass';
import { Segmented } from '../components/Segmented';
import { signal, ui } from '../design/controls';
import { hitSlopFor, type } from '../design/tokens';
import { ink, md, mdDark, themed, useLightScheme } from '../pixel/md';
import { InstalledAppIcon } from '../components/InstalledAppIcon';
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
  lookOf,
  shapeFor,
  movePage,
  useWidgetLayout,
  type HeightStep,
  type Look,
  type PlacedWidget,
  type WidgetSize,
  type WidgetType,
  addIcon,
  ICON_ROW,
  MAX_PAGES,
  onWidgetRequest,
  holdsWriting,
  removeIcon,
  type WidgetRequest,
  onPage,
  pageCount,
  pageOf,
} from './widgetLayout';
import { askToConfirm } from '../confirm';
import { CityChoices } from './parts/clock';
import { useBackLayer } from '../backStack';
import { setWidgetEditing } from './editState';
import { noteAdded } from './justAdded';
import { EditBar, Pill } from '../components/editParts';
import { reduceMotion } from '../design/motionPrefs';
import { LauncherKit } from '../../modules/launcher-kit';
import { feel } from '../design/feel';
import { fingerAway } from '../design/lastTouch';
import { atPace } from '../design/pace';
import { useAskingWidgets } from './askRows';
import { WidgetView } from './widgets';
import { AppWidgetPicker } from './AppWidgetPicker';
import { tidyWidgetPhotos } from '../wallpaper/choose';
import { useDoubleTap } from '../doubleTap';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TEXT = '#FFFFFF';
/** Edit mode: the bar at the top (add, a hint, Done), and where the widgets start under it. */
const EDIT_TOP = 64;
const SIZE_LABEL: Record<WidgetSize, string> = { small: 'Small', medium: 'Medium', large: 'Large' };
const WIDTH_LABEL: Record<Look['width'], string> = { half: 'Half', full: 'Full' };
const HEIGHT_LABEL: Record<Look['height'], string> = { short: 'Short', normal: 'Normal', tall: 'Tall', double: 'Double' };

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
    // Still with the phone's "Remove animations" setting on.
    if (on && !this.loop && !reduceMotion()) {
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

/** A corner moved less than this has not been dragged that way: a touch alone changes nothing. */
const STILL = 12;

/** The shape a corner drag asks for: Full past 1.5 units wide; the height snaps to the nearest step. */
export function shapeForDrag(widget: PlacedWidget, unit: number, factor: number, dx: number, dy: number): Shape {
  const now = lookOf(widget);
  const { width, height } = frameOf(widget.size, unit, factor);
  const ratio = (height + dy) / unit;
  const look: Look = {
    width: Math.abs(dx) < STILL ? now.width : width + dx > unit * 1.5 ? 'full' : 'half',
    // Some widgets are lower than a square as they come (a battery, music): only a drag up or down asks for a step.
    height: Math.abs(dy) < STILL ? now.height : ratio < 0.8 ? 'short' : ratio < 1.25 ? 'normal' : ratio < 1.75 ? 'tall' : 'double',
  };
  return (
    shapeFor(widget.type, look) ??
    shapeFor(widget.type, { ...look, width: 'full' }) ??
    shapeFor(widget.type, { ...look, height: 'normal' }) ??
    { size: widget.size, step: widget.step }
  );
}

/** Let go after this share of the width, or flicked this fast, the next home screen comes in. */
const PAGE_SHARE = 0.2;
const PAGE_FLICK = 0.3;
/** A widget held this close to a side edge, this long, takes you to the next home screen. */
const EDGE = 40;
const EDGE_WAIT = 500;

/**
 * A finger has hold of a widget, or of its corner: nothing round it asks for that finger. The widget did as its corner was
 * pulled, was lifted for it, and stayed a little too large.
 */
const grip = { on: false };

const sideways = (g: { dx: number; dy: number }) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2;

/** A soft glide to rest, carrying on at the finger's speed. */
function glide(value: Animated.Value, velocity = 0) {
  if (reduceMotion()) return value.setValue(0);
  Animated.spring(value, { ...atPace({ stiffness: 120, damping: 22 }), mass: 1, toValue: 0, velocity, overshootClamping: true, useNativeDriver: true }).start(
    // Once at rest, told again from here, so that touches land where the widgets are drawn.
    ({ finished }) => finished && value.setValue(0),
  );
}

/** Swipes between home screens, and the wait at an edge while a widget is dragged there. */
class Pages {
  readonly handlers: ReturnType<typeof dragging>['panHandlers'];
  /** How far the screens follow the finger, and then glide from. */
  readonly slide = new Animated.Value(0);
  private dragged = 0;
  private editing = false;
  private width = 0;
  private page = 0;
  private count = 1;
  private turn: (by: -1 | 1) => void = () => {};
  private edge: -1 | 0 | 1 = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.handlers = dragging({
      onStartShouldSetPanResponderCapture: () => {
        grip.on = false;
        return false;
      },
      // Before the widgets and their buttons see it; while editing, only where no widget takes the drag.
      onMoveShouldSetPanResponderCapture: (_, g) => !this.editing && !popupOpen() && sideways(g),
      onMoveShouldSetPanResponder: (_, g) => !grip.on && !popupOpen() && sideways(g),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => this.slide.stopAnimation(),
      onPanResponderMove: (_, g) => this.slide.setValue(this.pull(g.dx)),
      onPanResponderRelease: (_, g) => {
        const by = g.dx < 0 ? 1 : -1;
        const far = Math.abs(g.dx) > this.width * PAGE_SHARE || (Math.abs(g.vx) > PAGE_FLICK && g.vx < 0 === g.dx < 0);
        if (far && this.has(by)) {
          this.dragged = g.dx;
          this.turn(by);
        } else glide(this.slide, g.vx);
      },
      onPanResponderTerminate: () => glide(this.slide),
    }).panHandlers;
  }

  /** Where the finger let go of a swipe that changes the screen (asked for once). */
  takeDragged() {
    const dx = this.dragged;
    this.dragged = 0;
    return dx;
  }

  private has(by: -1 | 1) {
    return this.page + by >= 0 && this.page + by < this.count;
  }

  /** Past the first or last screen the pull is stiff. */
  private pull(dx: number) {
    return this.has(dx < 0 ? 1 : -1) ? dx : dx * 0.25;
  }

  set(editing: boolean, width: number, page: number, count: number, turn: (by: -1 | 1) => void) {
    this.editing = editing;
    this.width = width;
    this.page = page;
    this.count = count;
    this.turn = turn;
  }

  /** The finger dragging a widget is at `x`; null when it let go. */
  dragAt(x: number | null) {
    const edge = x == null || !this.width ? 0 : x > this.width - EDGE ? 1 : x < EDGE ? -1 : 0;
    if (edge === this.edge) return;
    this.edge = edge;
    clearTimeout(this.timer);
    if (!edge) return;
    const wait = () => {
      this.timer = setTimeout(() => {
        this.turn(edge);
        wait();
      }, EDGE_WAIT);
    };
    wait();
  }
}

type DragHandlers = {
  onMoving: (x: number) => void;
  onMoveEnd: (dx: number, dy: number) => void;
  onResizing: (dx: number, dy: number) => void;
  onResizeEnd: (dx: number, dy: number) => void;
};

/** Edit-mode gestures: drag the widget to move it, drag its corner to resize. */
class WidgetDrag {
  readonly pan = new Animated.ValueXY();
  readonly lift = new Animated.Value(0);
  readonly body: ReturnType<typeof dragging>['panHandlers'];
  readonly corner: ReturnType<typeof dragging>['panHandlers'];
  private h: DragHandlers = { onMoving: () => {}, onMoveEnd: () => {}, onResizing: () => {}, onResizeEnd: () => {} };
  private onDragging: (on: boolean) => void = () => {};

  constructor() {
    this.body = dragging({
      onMoveShouldSetPanResponder: (_, g) => !grip.on && (Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        grip.on = true;
        this.onDragging(true);
        Animated.spring(this.lift, { toValue: 1, useNativeDriver: true }).start();
      },
      onPanResponderMove: (_, g) => {
        this.pan.setValue({ x: g.dx, y: g.dy });
        this.h.onMoving(g.moveX);
      },
      onPanResponderRelease: (_, g) => this.endMove(g.dx, g.dy),
      onPanResponderTerminate: () => this.endMove(0, 0),
    }).panHandlers;

    this.corner = dragging({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        grip.on = true;
        this.onDragging(true);
      },
      onPanResponderMove: (_, g) => this.h.onResizing(g.dx, g.dy),
      onPanResponderRelease: (_, g) => this.endSize(g.dx, g.dy),
      onPanResponderTerminate: () => this.endSize(0, 0),
    }).panHandlers;
  }

  private endSize(dx: number, dy: number) {
    grip.on = false;
    this.onDragging(false);
    this.h.onResizeEnd(dx, dy);
  }

  private endMove(dx: number, dy: number) {
    grip.on = false;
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
  onMoving,
  shift,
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
  onHold: (id: string) => void;
  /** Dropped after moving by dx, dy. */
  onDrop: (dx: number, dy: number) => void;
  onResize: (shape: Shape) => void;
  /** A drag on this widget started (true) or ended (false). */
  onLift: (on: boolean) => void;
  onMoving: (x: number) => void;
  /** How far the home screens have turned since this widget's own was shown, so a dragged widget stays put. */
  shift: number;
}) {
  const { width, height } = line
    ? { width: unit * 2 + GAP, height: LINE_HEIGHT }
    : widget.type === 'shortcuts'
      ? { width: unit * 2 + GAP, height: ICON_ROW }
      : frameOf(widget.size, unit, factor);
  const { id } = widget;
  const hold = useCallback(() => onHold(id), [onHold, id]);
  const [drag] = useState(() => new WidgetDrag());
  const [dragging, setDragging] = useState(false);
  /** Size shown by the outline while the corner is dragged. */
  const [ghost, setGhost] = useState<Shape | null>(null);

  useEffect(() => {
    drag.set(
      {
        onMoving,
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
  }, [drag, widget, unit, factor, fits, onDrop, onResize, onLift, onMoving]);

  const amount = widget.size === 'small' ? 1.4 : 0.7;
  const rotate = jiggle.value.interpolate({
    inputRange: [-1, 1],
    outputRange: index % 2 ? [`${amount}deg`, `-${amount}deg`] : [`-${amount}deg`, `${amount}deg`],
  });
  const scale = drag.lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const ghostFrame = ghost ? frameOf(ghost.size, unit, heightFactor(widget.type, ghost.size, ghost.step)) : null;
  const ghostOk = ghost ? sameShape(ghost, widget) || fits(ghost) : true;
  const radius = Math.min(28, height * 0.2);

  // Beside the icons of a row of icons, a tap still reaches the home screen under it.
  const through = !editing && widget.type === 'shortcuts' ? 'box-none' : 'auto';
  return (
    <Animated.View
      pointerEvents={through}
      style={{
        width,
        height,
        zIndex: dragging || ghost ? 10 : 0,
        elevation: dragging ? 12 : 0,
        transform: [{ translateX: dragging ? Animated.add(drag.pan.x, shift) : drag.pan.x }, { translateY: drag.pan.y }],
      }}
      {...(editing ? drag.body : undefined)}
    >
      <Animated.View pointerEvents={through} style={{ width, height, transform: [{ scale }, { rotate: dragging ? '0deg' : rotate }] }}>
        <Stacked
          widget={widget}
          width={width}
          height={height}
          line={line}
          active={active}
          apps={apps}
          editing={editing}
          onLongPress={hold}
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
              hitSlop={hitSlopFor(26)}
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

/** What shares the widget's place: a tap puts one in or takes it out. */
function StackChoices({ widget, onStack }: { widget: PlacedWidget; onStack: (type: WidgetType) => void }) {
  const inside = [widget.type, ...(widget.stack ?? []).map((s) => s.type)];
  const full = inside.length >= MOST;
  // Those in the place first, in their order.
  const [order] = useState(() => [...inside.slice(1), ...stackable(widget.size).filter((t) => !inside.includes(t))]);
  return (
    <View style={styles.stack}>
      <Text style={ui.item}>Stack</Text>
      <Text style={ui.body}>{inside.length > 1 ? 'Swipe the widget up or down to turn to the others.' : 'Put more widgets in this place, and swipe to turn to them.'}</Text>
      <ScrollView {...SOFT_SCROLL} horizontal showsHorizontalScrollIndicator={false} style={styles.stackRow} contentContainerStyle={styles.stackList}>
        {order.map((t) => {
          const on = inside.includes(t);
          const { name, icon, color } = WIDGET_INFO[t];
          return (
            <Pressable key={t} accessibilityRole="checkbox" accessibilityLabel={`${name} in this place`} accessibilityState={{ checked: on, disabled: full && !on }} disabled={full && !on} onPress={() => onStack(t)} style={[styles.stackItem, full && !on && ui.segmentOff]}>
              <View style={[styles.stackSign, { backgroundColor: on ? color : ink.a(0.08) }]}>
                <Ionicons name={icon as IconName} size={20} color={on ? TEXT : ink.text} />
                {on && (
                  <View style={styles.stackTick}>
                    <Ionicons name="checkmark" size={11} color={TEXT} />
                  </View>
                )}
              </View>
              <Text numberOfLines={1} style={ui.label}>
                {name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const STYLE_LABEL = { glass: 'Glass', solid: 'Solid', clear: 'Clear' };

/** About how tall the menu of a widget is. */
const MENU_TALL = 420;

function WidgetMenu({
  widget,
  first,
  last,
  fits,
  onResize,
  onMove,
  onRemove,
  onArrange,
  onWords,
  onStack,
  onClose,
}: {
  /** One more widget into this one's place, or out of it. */
  onStack: (type: WidgetType) => void;
  onWords: (words: PlacedWidget['words']) => void;
  /** Into edit mode, to drag widgets about; missing when already there. */
  onArrange?: () => void;
  widget: PlacedWidget;
  first: boolean;
  last: boolean;
  fits: (shape: Shape) => boolean;
  onResize: (shape: Shape) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  useLightScheme(); // redraw when the light or dark scheme changes
  const { settings, update } = useLauncherSettings();
  const look = lookOf(widget);
  const insets = useSafeAreaInsets();
  const { height: tall } = useWindowDimensions();
  // The widget was held low on the screen: the menu comes from the top.
  const [high] = useState(() => fingerAway().y + tall / 2 > tall - MENU_TALL - 20);
  /** Whether this widget can be that wide and tall, and the page has room for it. */
  const canBe = (l: Look) => {
    const shape = shapeFor(widget.type, l);
    return !!shape && (sameShape(shape, widget) || fits(shape));
  };
  const choose = (l: Look) => {
    const shape = shapeFor(widget.type, l);
    if (shape) onResize(shape);
  };
  const action = (icon: IconName, label: string, name: string, onPress: () => void, disabled?: boolean, danger?: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={name} disabled={disabled} onPress={onPress} style={[styles.menuAction, disabled && ui.segmentOff]}>
      <View style={[styles.menuCircle, { backgroundColor: ink.a(0.08) }]}>
        <Ionicons name={icon} size={21} color={danger ? signal.danger : ink.text} />
      </View>
      <Text numberOfLines={1} style={[ui.label, danger && { color: signal.danger }]}>
        {label}
      </Text>
    </Pressable>
  );
  const line = (label: string, choice: ReactNode) => (
    <View style={styles.menuLine}>
      <Text style={[ui.item, styles.menuName]}>{label}</Text>
      <View style={styles.flex}>{choice}</View>
    </View>
  );
  return (
    <Popup animationType="none" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      {/* On the side of the screen the widget is not on: it stays in sight, and changes as you choose. */}
      <View style={[styles.menuWrap, high ? { paddingTop: insets.top + 8 } : { justifyContent: 'flex-end', paddingBottom: insets.bottom + 8 }]} pointerEvents="box-none">
        <PopIn rise={high ? -90 : 90} style={[ui.dialog, styles.menu]}>
          {/* A row of icons has one size. */}
          {widget.type !== 'shortcuts' && (
            <>
              {line(
                'Width',
                <Segmented<Look['width']>
                  options={['half', 'full']}
                  value={look.width}
                  label={(v) => WIDTH_LABEL[v]}
                  enabled={(v) => canBe({ ...look, width: v })}
                  onChange={(v) => choose({ ...look, width: v })}
                />,
              )}
              {line(
                'Height',
                <Segmented<Look['height']>
                  options={['short', 'normal', 'tall', 'double']}
                  value={look.height}
                  label={(v) => HEIGHT_LABEL[v]}
                  enabled={(v) => canBe({ ...look, height: v })}
                  onChange={(v) => choose({ ...look, height: v })}
                />,
              )}
            </>
          )}
          {widget.type === 'worldclock' && <CityChoices />}
          {canStack(widget) && <StackChoices widget={widget} onStack={onStack} />}
          {line(
            'Style',
            <Segmented<(typeof WIDGET_STYLES)[number]>
              options={[...WIDGET_STYLES]}
              value={settings.widgetStyle}
              label={(v) => STYLE_LABEL[v]}
              enabled={() => true}
              onChange={(widgetStyle) => update({ widgetStyle })}
            />,
          )}
          {widget.type === 'android' && settings.widgetStyle === 'clear' &&
            line(
              'Text',
              <Segmented<'auto' | 'panel' | 'app'>
                options={['auto', 'panel', 'app']}
                value={widget.words ?? 'auto'}
                label={(v) => ({ auto: 'Auto', panel: 'Light panel', app: 'Original' })[v]}
                enabled={() => true}
                onChange={(v) => onWords(v === 'auto' ? undefined : v)}
              />,
            )}
          <View style={styles.menuActions}>
            {onArrange && action('move', 'Move', 'Move widgets', onArrange)}
            {action('arrow-up', 'Earlier', 'Move earlier', () => onMove(-1), first)}
            {action('arrow-down', 'Later', 'Move later', () => onMove(1), last)}
            {action('trash-outline', 'Remove', 'Remove widget', onRemove, false, true)}
          </View>
        </PopIn>
      </View>
    </Popup>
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
  const unit = Math.min(160, (previewWidth - 24 - GAP) / 2);
  const frame = frameOf(size, unit, heightFactor(type, size));
  const ok = fits(type, size);
  /** Room for the tallest size, so the card keeps its height while sizes are compared. */
  const tallest = Math.max(...info.sizes.map((v) => frameOf(v, unit, heightFactor(type, v)).height));
  return (
    <View style={[ui.card, styles.galleryItem]}>
      <View style={styles.menuHead}>
        <View style={[styles.typeIcon, { backgroundColor: info.color }]}>
          <Ionicons name={info.icon as IconName} size={18} color={TEXT} />
        </View>
        <View style={styles.flex}>
          <Text style={ui.title}>{info.name}</Text>
          <Text style={ui.body}>{info.description}</Text>
        </View>
      </View>
      <View style={[styles.previewBox, { height: tallest + 24 }]}>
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
        <ScrollView {...SOFT_SCROLL} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.appPick}>
          {apps.map((a) => (
            <Pressable
              key={a.packageName}
              accessibilityRole="button"
              accessibilityLabel={`Use ${a.label}`}
              accessibilityState={{ selected: a.packageName === app }}
              onPress={() => setApp(a.packageName)}
              style={[styles.appPickItem, a.packageName === app && pageStyles.appPickOn]}
            >
              <View pointerEvents="none">
                <InstalledAppIcon app={a} width={56} tileSize={44} showLabel={false} />
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {info.sizes.length > 1 && <Segmented options={info.sizes} value={size} label={(v) => SIZE_LABEL[v]} onChange={setSize} />}
      <Pressable
        accessibilityRole="button"
        disabled={!ok}
        onPress={() => onAdd(size, type === 'app' ? app : undefined)}
        style={({ pressed }) => [ui.button, !ok && ui.quietButton, pressed && styles.pressed]}
      >
        <Ionicons name={ok ? 'add-circle' : 'alert-circle'} size={18} color={ok ? ui.buttonText.color : ink.muted} />
        <Text style={[ui.buttonText, !ok && { color: ink.muted }]}>
          {ok ? 'Add widget' : 'No space — remove one first'}
        </Text>
      </Pressable>
    </View>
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
  const light = useLightScheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <Popup visible={visible} animationType="slide" onRequestClose={onClose}>
      {/* The time and the battery stand out from the page, light or dark. */}
      {visible && <BarWords dark={light} />}
      <View style={[pageStyles.gallery, { paddingTop: insets.top + 12 }]}>
        <View style={styles.galleryHeader}>
          <Text style={ui.largeTitle}>Widgets</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={hitSlopFor(40)}>
            <View style={[ui.quietButton, styles.close]}>
              <Ionicons name="close" size={20} color={ink.text} />
            </View>
          </Pressable>
        </View>
        <ScrollView {...SOFT_SCROLL}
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
    </Popup>
  );
}

// ---------- The page ----------

/**
 * The home screen's widgets. Touch and hold to edit, like iOS 26: widgets jiggle,
 * − removes, tap one to resize or move it, + opens the widget gallery. Drag a widget to a side edge to take it to
 * the next home screen; swipe sideways to change screens.
 */
/** How long a removed widget can be brought back. */
const UNDO_MS = 6000;

export const WidgetsPage = memo(function WidgetsPage({
  apps,
  active,
  onOpenSettings,
  onAdded,
  startPage = 0,
  of = '',
}: {
  apps: InstalledApp[];
  active: boolean;
  /** An app's menu put something on a home screen: what lies over that screen goes, so that it is seen. */
  onAdded?: () => void;
  /** Touch and hold on empty space. A plain tap does nothing (the owner asked). */
  onOpenSettings: () => void;
  /** The home screen to show: Home goes to it, and a change of it turns to it (the work screen). */
  startPage?: number;
  /** The Focus whose own home screen this is; '' for the usual one. */
  of?: string;
}) {
  const layout = useWidgetLayout(of);
  const doubleTap = useDoubleTap();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [editing, setEditing] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [jiggle] = useState(() => new Jiggle());
  const [pagesOpen, setPagesOpen] = useState(false);
  // The layout as it was when editing began, for Cancel; and what was deleted for good since, which cannot come back.
  const [before, setBefore] = useState<PlacedWidget[]>([]);
  const [deleted, setDeleted] = useState<string[]>([]);
  const [was, setWas] = useState(false);
  if (was !== editing) {
    setWas(editing);
    if (editing) {
      setBefore(layout.widgets);
      setDeleted([]);
    } else setPagesOpen(false);
  }
  /** The widget being dragged. */
  const [lifted, setLifted] = useState<string | null>(null);
  const [shownPage, setPage] = useState(startPage);
  const [seenStart, setSeenStart] = useState(startPage);
  if (seenStart !== startPage && !editing) {
    setSeenStart(startPage);
    setPage(startPage);
  }
  const [pages] = useState(() => new Pages());
  const used = pageCount(layout.widgets);
  // While editing there is one empty screen more, to drop a widget on.
  const count = editing ? Math.max(used, Math.min(MAX_PAGES, used + 1)) : used;
  const page = Math.min(shownPage, count - 1);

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

  // Home leaves edit mode too.
  useEffect(() => {
    const sub = LauncherKit?.addListener?.('onHomePress', () => {
      setEditing(false);
      setPage(startPage);
    });
    return () => sub?.remove?.();
  }, [startPage]);

  // Leave edit mode when the page goes off screen.
  useEffect(() => {
    if (!active) {
      const t = setTimeout(() => setEditing(false), 0);
      return () => clearTimeout(t);
    }
  }, [active]);

  const onLayout = (e: LayoutChangeEvent) => setBox(e.nativeEvent.layout);
  const areaWidth = box.width - 40;
  // The home screen already keeps clear of the clock and battery: only a small gap below them.
  const topPad = 12;
  const areaHeight = box.height - EDIT_TOP - 16;
  const fitsList = (list: PlacedWidget[]) => unitFor(toRows(list), areaWidth, areaHeight) >= MIN_UNIT;
  const withShape = (id: string, shape: Shape) => {
    const own = layout.widgets.find((w) => w.id === id);
    return onPage(layout.widgets, own ? pageOf(own) : page).map((x) => (x.id === id ? { ...x, size: shape.size, step: shape.step } : x));
  };
  const asking = useAskingWidgets();

  // Screens left empty close up once editing is over.
  const { closeEmptyPages } = layout;
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing) closeEmptyPages();
    wasEditing.current = editing;
  }, [editing, closeEmptyPages]);

  const screenWidth = box.width;
  useEffect(() => {
    pages.set(editing, screenWidth, page, count, (by) => setPage(Math.max(0, Math.min(count - 1, page + by))));
  }, [pages, editing, screenWidth, count, page]);
  useEffect(() => () => pages.dragAt(null), [pages]);
  const held = lifted !== null;
  // The screen shown is placed by layout, so touches land where the widgets are drawn (a transform left in place
  // puts them elsewhere on Android). The slide is only the way there from the screen before.
  const lastPage = useRef(page);
  const { slide } = pages;
  useLayoutEffect(() => {
    const from = lastPage.current;
    lastPage.current = page;
    const dragged = pages.takeDragged();
    // Under a dragged widget the screen changes at once, so the widget stays under the finger.
    if (from === page || held) return slide.setValue(0);
    slide.setValue((page - from) * screenWidth + dragged);
    glide(slide);
  }, [pages, slide, page, screenWidth, held]);

  // Each home screen: its rows, its widgets' size, and where each one sits (for drag and drop).
  const screens = Array.from({ length: count }, (_, p) => {
    const list = onPage(layout.widgets, p);
    const gone = (w: PlacedWidget) =>
      w.type === 'shortcuts' && apps.length > 0 && !(w.apps ?? []).some((id) => apps.some((a) => a.packageName === id));
    const rows = toRows(editing ? list : list.filter((w) => !gone(w)));
    // While editing every widget is its real card, so it can be moved and resized.
    const lines = editing ? [] : rows.filter((row) => isLineRow(row, asking));
    const unit = Math.max(MIN_UNIT * 0.8, unitFor(rows, areaWidth, editing ? areaHeight : box.height - topPad - 16, lines));
    const frames = new Map<string, { x: number; y: number; w: number; h: number }>();
    let y = 0;
    for (const row of rows) {
      const items = row.kind === 'pair' ? row.items : [row.item];
      const factor = rowFactor(row);
      let x = 0;
      let rowH = 0;
      for (const w of items) {
        const f = w.type === 'shortcuts' ? { width: unit * 2 + GAP, height: ICON_ROW } : frameOf(w.size, unit, factor);
        frames.set(w.id, { x, y, w: f.width, h: f.height });
        x += f.width + GAP;
        rowH = Math.max(rowH, f.height);
      }
      y += rowH + GAP;
    }
    return { list, rows, lines, unit, frames };
  });

  /** Let go after a drag by dx, dy: onto the screen now shown, where the widget was left. */
  const dropAt = (id: string, dx: number, dy: number) => {
    pages.dragAt(null);
    const own = layout.widgets.find((w) => w.id === id);
    if (!own) return;
    const f = screens[pageOf(own)]?.frames.get(id);
    const target = screens[page];
    if (!f || (pageOf(own) === page && Math.hypot(dx, dy) < 24)) return;
    // A screen with no room for it sends it back.
    if (pageOf(own) !== page && !fitsList([...target.list, own])) return setPage(pageOf(own));
    const cx = f.x + f.w / 2 + dx;
    const cy = f.y + f.h / 2 + dy;
    let best = target.list.length;
    let bestDistance = Infinity;
    target.list.forEach((w, i) => {
      const g = target.frames.get(w.id);
      if (!g) return;
      const inside = cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h;
      const d = inside ? -1 : Math.hypot(cx - (g.x + g.w / 2), cy - (g.y + g.h / 2));
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    // Dropped below everything on another screen: it goes last.
    const bottom = Math.max(0, ...[...target.frames.values()].map((g) => g.y + g.h));
    if (pageOf(own) !== page && cy > bottom) best = target.list.length;
    layout.place(id, page, best);
  };
  const onMoving = useCallback((x: number) => pages.dragAt(x), [pages]);
  const onHold = useCallback((id: string) => {
    feel('hold');
    setMenuFor(id);
  }, []);

  // The widget just removed, for as long as Undo is offered. It is let go of when the offer ends.
  const [removed, setRemoved] = useState<{ w: PlacedWidget; at: number } | null>(null);
  const undone = useRef<string | null>(null);
  const { forget } = layout;
  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), UNDO_MS);
    return () => {
      clearTimeout(timer);
      if (undone.current === removed.w.id) return;
      forget(removed.w);
      for (const w of [removed.w, ...(removed.w.stack ?? [])]) if (w.type === 'photos') tidyWidgetPhotos(w.id);
    };
  }, [removed, forget]);

  /** One more widget into the place of `w`, or out of it; one with something written in it asks first. */
  const turnStack = (w: PlacedWidget, type: WidgetType) => {
    const out = w.stack?.find((s) => s.type === type);
    const turn = () => {
      layout.change((list) => list.map((x) => (x.id === w.id ? withStack(x, type, `w${Date.now().toString(36)}`) : x)));
      if (!out) return;
      if (holdsWriting(out.id)) setDeleted((ids) => [...ids, out.id]);
      forget(out);
      if (type === 'photos') tidyWidgetPhotos(out.id);
    };
    if (!out || !holdsWriting(out.id)) return turn();
    setMenuFor(null);
    askToConfirm({
      title: `Take ${WIDGET_INFO[type].name} out of the stack?`,
      body: type === 'photos' ? 'Your photos stay in the gallery.' : 'What you wrote in it will be deleted.',
      action: 'Take out',
      onYes: turn,
    });
  };

  /** Takes a widget off; one with something written in it asks first, as that goes with it. */
  const removeWidget = (w: PlacedWidget) => {
    const written = [w, ...(w.stack ?? [])].some((x) => holdsWriting(x.id));
    const remove = () => {
      // What was written in it, or another app's widget, is gone with it: Cancel cannot bring those back.
      if (written || w.hostId != null) setDeleted((ids) => [...ids, w.id]);
      undone.current = null;
      setRemoved({ w, at: layout.widgets.indexOf(w) });
      layout.remove(w.id);
      setMenuFor(null);
    };
    if (!written) return remove();
    setMenuFor(null);
    askToConfirm({
      title: w.stack?.length ? 'Remove all widgets in this place?' : `Remove the ${WIDGET_INFO[w.type].name} widget?`,
      body: w.type === 'photos' && !w.stack?.length ? 'Your photos stay in the gallery.' : 'What you wrote in it will be deleted.',
      action: 'Remove',
      onYes: remove,
    });
  };

  const undo = () => {
    if (!removed) return;
    undone.current = removed.w.id;
    layout.restore(removed.w, removed.at);
    setDeleted((ids) => ids.filter((id) => id !== removed.w.id));
    setRemoved(null);
  };

  const cancelEditing = () => {
    // Cancel has its own say about what comes back.
    setRemoved(null);
    // Another app's widget added since gives its place back to Android.
    for (const w of layout.widgets) if (w.hostId != null && !before.some((b) => b.id === w.id)) LauncherKit?.removeHostedWidget(w.hostId);
    layout.change(() => before.filter((w) => !deleted.includes(w.id)).map((w) => (w.stack?.some((s) => deleted.includes(s.id)) ? { ...w, stack: w.stack.filter((s) => !deleted.includes(s.id)) } : w)));
    setEditing(false);
  };

  const menuWidget = layout.widgets.find((w) => w.id === menuFor);
  const menuList = menuWidget ? onPage(layout.widgets, pageOf(menuWidget)) : [];
  const menuIndex = menuWidget ? menuList.indexOf(menuWidget) : -1;
  let index = 0;

  const startEditing = () => {
    feel('hold');
    setEditing(true);
  };

  /** The home screen a new widget goes on: this one, else the first with room, a new one included. */
  const roomFor = (type: WidgetType, size: WidgetSize) => {
    const others = Array.from({ length: Math.min(MAX_PAGES, pageCount(layout.widgets) + 1) }, (_, p) => p);
    return [page, ...others].find((p) => fitsList([...onPage(layout.widgets, p), { id: 'new', type, size }]));
  };
  /** Shows the screen it went to, and says so when that is not the one that was being looked at. */
  const showAdded = (to: number) => {
    if (to !== page) setPage(to);
    if (to !== page && Platform.OS === 'android') ToastAndroid.show(`Added to home screen ${to + 1}`, ToastAndroid.SHORT);
  };

  // What an app's menu asks for: its icon on the home screen, off it, or moving the icons.
  const onRequest = (r: WidgetRequest) => {
    if (r.kind === 'edit') return startEditing();
    if (r.kind === 'gallery') return setGalleryOpen(true);
    if (r.kind === 'unpin') return layout.change((list) => removeIcon(list, r.id, r.packageName));
    const say = (message: string) => Platform.OS === 'android' && ToastAndroid.show(message, ToastAndroid.SHORT);
    if (r.kind === 'hosted') {
      const free = roomFor('android', r.size);
      if (free === undefined) {
        LauncherKit?.removeHostedWidget(r.hostId);
        return say('No room on your home screens');
      }
      layout.addHosted(r.hostId, r.provider, r.label, r.size, free);
      onAdded?.();
      return showAdded(free);
    }
    const result = addIcon(layout.widgets, r.packageName, fitsList, (p) => apps.some((a) => a.packageName === p));
    if (!result) return say('No room on your home screens');
    if (result.already) say('Already on your home screen');
    else noteAdded(r.packageName);
    layout.change(() => result.list);
    setPage(result.page);
    onAdded?.();
  };
  const request = useRef(onRequest);
  useEffect(() => {
    request.current = onRequest;
  });
  useEffect(() => onWidgetRequest((r) => request.current(r)), []);

  return (
    <View
      style={[styles.page, { paddingTop: editing ? EDIT_TOP : topPad }]}
      onLayout={onLayout}
      {...pages.handlers}
    >
      {/* Touch and hold on empty space opens Settings; editing starts by holding a widget. While editing, a tap on empty
          space finishes. Else two taps lock the phone, where that is switched on. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={editing ? () => setEditing(false) : doubleTap}
        android_disableSound={!editing}
        onLongPress={editing ? undefined : onOpenSettings}
        accessibilityLabel={editing ? 'Finish editing widgets' : 'Open Settings'}
      />

      {editing && (
        <EditBar style={[styles.editBar, { width: areaWidth }]} onCancel={cancelEditing} onDone={() => setEditing(false)}>
          <Pill title="+ Add" label="Add widget" onPress={() => setGalleryOpen(true)} />
          <Pill title="Screens" label="Home screens" onPress={() => setPagesOpen(true)} />
        </EditBar>
      )}

      {box.width > 0 && (
        <Animated.View
          style={[styles.strip, { width: box.width * count, marginLeft: -page * box.width, transform: [{ translateX: slide }] }]}
          pointerEvents="box-none"
        >
          {screens.map(({ list, rows, lines, unit }, p) => (
            <View
              key={p}
              style={[styles.rows, { width: box.width, gap: GAP, zIndex: list.some((w) => w.id === lifted) ? 10 : 0 }]}
              pointerEvents="box-none"
              importantForAccessibility={p === page ? 'auto' : 'no-hide-descendants'}
            >
              {rows.map((row) => {
                const items = row.kind === 'pair' ? row.items : [row.item];
                return (
                  <View
                    key={items[0].id}
                    style={[styles.row, { width: unit * 2 + GAP, zIndex: items.some((w) => w.id === lifted) ? 10 : 0 }]}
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
                          factor={rowFactor(row)}
                          line={lines.includes(row)}
                          editing={editing}
                          jiggle={jiggle}
                          active={active && p === page}
                          apps={apps}
                          onEdit={() => setMenuFor(w.id)}
                          onRemove={() => removeWidget(w)}
                          onHold={onHold}
                          fits={(shape) => fitsList(withShape(w.id, shape))}
                          onDrop={(dx, dy) => dropAt(w.id, dx, dy)}
                          onResize={(shape) => layout.resize(w.id, shape.size, shape.step)}
                          onLift={(on) => setLifted(on ? w.id : null)}
                          onMoving={onMoving}
                          shift={(page - p) * box.width}
                        />
                      );
                    })}
                  </View>
                );
              })}
              {layout.widgets.length === 0 && p === 0 && (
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
          ))}
        </Animated.View>
      )}

      {count > 1 && (
        <View style={styles.dots} pointerEvents="none" accessible accessibilityLabel={`Home screen ${page + 1} of ${count}`}>
          {screens.map((_, p) => (
            <View key={p} style={[styles.dot, p === page && styles.dotOn]} />
          ))}
        </View>
      )}

      {removed && (
        <View style={styles.undo} accessibilityLiveRegion="polite">
          <Text style={styles.undoText} numberOfLines={1}>{`${removed.w.label ?? WIDGET_INFO[removed.w.type].name} removed`}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Undo remove" hitSlop={14} onPress={undo}>
            <Text style={styles.undoButton}>Undo</Text>
          </Pressable>
        </View>
      )}

      {editing && pagesOpen && (
        <View style={styles.sheet}>
          {Array.from({ length: used }, (_, p) => (
            <View key={p} style={styles.sheetRow}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Show home screen ${p + 1}`} style={styles.sheetName} onPress={() => setPage(p)}>
                <Text style={styles.sheetTitle}>{`Home screen ${p + 1}`}</Text>
                <Text style={styles.sheetDetail} numberOfLines={1}>
                  {onPage(layout.widgets, p).map((x) => x.label ?? WIDGET_INFO[x.type].name).join(', ') || 'Empty'}
                </Text>
              </Pressable>
              {p > 0 && <Pill title="↑" label={`Move home screen ${p + 1} earlier`} onPress={() => layout.change((list) => movePage(list, p, p - 1))} />}
              {p < used - 1 && <Pill title="↓" label={`Move home screen ${p + 1} later`} onPress={() => layout.change((list) => movePage(list, p, p + 1))} />}
            </View>
          ))}
          <Pill title="Close" label="Close home screens" onPress={() => setPagesOpen(false)} />
        </View>
      )}

      {menuWidget && (
        <WidgetMenu
          widget={menuWidget}
          first={menuIndex === 0}
          last={menuIndex === menuList.length - 1}
          fits={(shape) => fitsList(withShape(menuWidget.id, shape))}
          onResize={(shape) => layout.resize(menuWidget.id, shape.size, shape.step)}
          onMove={(by) => layout.move(menuWidget.id, by)}
          onRemove={() => removeWidget(menuWidget)}
          onWords={(words) => layout.setWords(menuWidget.id, words)}
          onStack={(type) => turnStack(menuWidget, type)}
          onArrange={
            editing
              ? undefined
              : () => {
                  setMenuFor(null);
                  startEditing();
                }
          }
          onClose={() => setMenuFor(null)}
        />
      )}

      <WidgetGallery
        visible={galleryOpen}
        apps={apps}
        fits={(type, size) => roomFor(type, size) !== undefined}
        onAdd={(type, size, app) => {
          const to = roomFor(type, size) ?? page;
          layout.add(type, size, app, to);
          showAdded(to);
        }}
        onAddHosted={(hostId, provider, label, size) => {
          const to = roomFor('android', size) ?? page;
          layout.addHosted(hostId, provider, label, size, to);
          showAdded(to);
        }}
        onClose={() => setGalleryOpen(false)}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  appPick: { gap: 8, paddingVertical: 6 },
  appPickItem: { padding: 4, borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingBottom: 8,
  },
  flex: { flex: 1 },
  rows: { alignItems: 'center' },
  strip: { flexDirection: 'row', alignSelf: 'flex-start' },
  undo: { position: 'absolute', left: 16, right: 16, bottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18, paddingVertical: 13, borderRadius: 24, backgroundColor: '#FFFFFF', elevation: 6 },
  undoText: { flex: 1, color: '#111111', fontSize: 15 },
  undoButton: { color: '#0A6FE8', fontSize: 15, fontWeight: '700' },
  dots: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 7, paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotOn: { backgroundColor: '#FFFFFF' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  editBar: {
    position: 'absolute',
    top: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
    zIndex: 2,
  },
  sheet: { position: 'absolute', left: 16, right: 16, bottom: 16, zIndex: 3, gap: 10, padding: 14, borderRadius: 30, backgroundColor: 'rgba(24,26,40,0.96)' },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetName: { flex: 1, minHeight: 44, justifyContent: 'center' },
  sheetTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  sheetDetail: { color: 'rgba(255,255,255,0.65)', fontSize: 13 },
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
  ghostText: { color: TEXT, ...type.button },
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
  emptyText: { color: TEXT, ...type.item },

  menuWrap: { flex: 1, alignItems: 'center', paddingHorizontal: 10 },
  menuLine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  menuName: { width: 62 },
  menuActions: { flexDirection: 'row', justifyContent: 'space-between' },
  menuAction: { flex: 1, alignItems: 'center', gap: 6 },
  stack: { gap: 2 },
  stackRow: { marginHorizontal: -16, marginTop: 8 },
  stackList: { paddingHorizontal: 12, gap: 2 },
  stackItem: { width: 72, alignItems: 'center', gap: 5 },
  stackSign: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stackTick: { position: 'absolute', right: -3, top: -3, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#30B352' },
  menuCircle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },


  galleryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  galleryList: { paddingHorizontal: 16, gap: 16 },
  menu: { width: '100%', maxWidth: 420, padding: 16, gap: 12, borderRadius: 34, boxShadow: '0px 14px 44px rgba(0,0,0,0.32)' },
  menuHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  typeIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  galleryItem: { padding: 16, gap: 16 },
  // The widgets have white text for the wallpaper, so their previews sit on a dark patch in both schemes.
  previewBox: { alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: mdDark.secondaryContainer },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});

const pageStyles = themed(() => ({
  gallery: { flex: 1, backgroundColor: md.surface },
  appPickOn: { borderColor: md.primary, backgroundColor: ink.a(0.08) },
}));
