import { useCallback, useEffect, useState } from 'react';
import {
  Animated,
  Keyboard,
  PanResponder,
  useWindowDimensions,
  type GestureResponderHandlers,
  type PanResponderGestureState,
} from 'react-native';

import { reduceMotion } from '../design/motionPrefs';
import { isWidgetEditing } from '../widgets/editState';

/** How far (fraction of screen height) or fast a swipe must go to open. */
const DISTANCE = 0.1;
const VELOCITY = 0.3;
/** Closing is easier still: a short flick up is enough. */
const CLOSE_DISTANCE = 0.06;
const CLOSE_VELOCITY = 0.2;

function isVertical(g: PanResponderGestureState) {
  return Math.abs(g.dy) > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2;
}

/**
 * A full-screen sheet that follows the finger, driven outside React rendering
 * so the native-driven animation runs at full frame rate.
 * from = 'bottom': the app drawer (swipe up to open, down to close).
 * from = 'top': the control centre (swipe down to open, up to close).
 * translateY is 0 when open, ±screen height when closed.
 */
export class SheetController {
  readonly translateY: Animated.Value;
  /**
   * 1 while a panel switch brings this sheet in: the backdrop stays fully in, so
   * what is behind (the home screen or an app) never flashes between the two panels.
   * Panels draw their backdrop with backdropOpacity(), which adds this to the pull.
   */
  readonly hold = new Animated.Value(0);
  /** Handlers for the sheet itself: swipe back towards its edge to close. */
  readonly sheetHandlers: GestureResponderHandlers;
  isOpen = false;
  /** For a scrolling sheet: whether a swipe may close it now (the list isn't in the way). */
  private atScrollStart = true;
  private onChange: (open: boolean) => void = () => {};
  private height: number;
  /** +1 slides in from the bottom, -1 from the top. */
  private readonly dir: 1 | -1;

  constructor(height: number, from: 'bottom' | 'top') {
    this.height = height;
    this.dir = from === 'bottom' ? 1 : -1;
    this.translateY = new Animated.Value(this.dir * height);

    this.sheetHandlers = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        this.isOpen && this.atScrollStart && this.dir * g.dy > 0 && isVertical(g),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        Keyboard.dismiss();
        this.hold.setValue(0);
      },
      onPanResponderMove: (_, g) =>
        this.translateY.setValue(this.dir === 1 ? Math.max(0, g.dy) : Math.min(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        const closing = this.dir * g.dy > this.height * CLOSE_DISTANCE || this.dir * g.vy > CLOSE_VELOCITY;
        this.settle(!closing, g.vy);
      },
      onPanResponderTerminate: () => this.settle(true),
    }).panHandlers;
  }

  /** Follow a swipe that started on the home screen. */
  trackFromHome(dy: number) {
    const closed = this.dir * this.height;
    this.translateY.setValue(this.dir === 1 ? Math.max(0, closed + dy) : Math.min(0, closed + dy));
  }

  releaseFromHome(dy: number, vy: number) {
    const opening = -this.dir * dy > this.height * DISTANCE || -this.dir * vy > VELOCITY;
    this.settle(opening, vy);
  }

  setAtScrollStart(atStart: boolean) {
    this.atScrollStart = atStart;
  }

  setOnChange(onChange: (open: boolean) => void) {
    this.onChange = onChange;
  }

  setHeight(height: number) {
    this.height = height;
    if (!this.isOpen) this.translateY.setValue(this.dir * height);
  }

  /**
   * Start over from closed for a panel switch, with the backdrop already fully in.
   * Call settle(true) after it: only the content then settles in.
   */
  holdBackdrop() {
    this.translateY.stopAnimation();
    this.hold.setValue(1);
    this.translateY.setValue(this.dir * this.height);
  }

  /** Close at once, without the slide: used when another panel takes over so the two never overlap. */
  snapClosed() {
    this.isOpen = false;
    this.hold.setValue(0);
    Keyboard.dismiss();
    this.translateY.stopAnimation();
    this.translateY.setValue(this.dir * this.height);
    this.onChange(false);
  }

  settle(open: boolean, velocity = 0) {
    this.isOpen = open;
    if (!open) {
      Keyboard.dismiss();
      this.hold.setValue(0);
    }
    this.onChange(open);
    // "Remove animations": the sheet jumps to its place instead of sliding.
    if (reduceMotion()) {
      this.translateY.stopAnimation();
      this.translateY.setValue(open ? 0 : this.dir * this.height);
      if (open) this.hold.setValue(0);
      return;
    }
    Animated.spring(this.translateY, {
      toValue: open ? 0 : this.dir * this.height,
      velocity,
      overshootClamping: true,
      stiffness: 400,
      damping: 40,
      mass: 1,
      useNativeDriver: true,
    }).start(({ finished }) => {
      // Fully in now: let the backdrop follow the pull again.
      if (finished && open) this.hold.setValue(0);
    });
  }
}

/**
 * A top sheet's backdrop opacity: 0 closed → 1 open, following the pull,
 * and fully in while holdBackdrop() is in effect.
 */
export function backdropOpacity(controller: SheetController, height: number) {
  const pull = controller.translateY.interpolate({ inputRange: [-height, 0], outputRange: [0, 1], extrapolate: 'clamp' });
  return Animated.add(pull, controller.hold).interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
}

/**
 * Routes a vertical swipe on the home screen: up → app drawer; down on the
 * left half → notification centre, on the right half → control centre (like iOS).
 */
class HomeGestures {
  readonly handlers: GestureResponderHandlers;
  private active: SheetController | null = null;
  private width = 400;

  constructor(drawer: SheetController, controls: SheetController, notifications: SheetController) {
    this.handlers = PanResponder.create({
      // Capture phase: wins even when the swipe starts on an app icon.
      // The direction is decided here: PanResponder resets dx/dy to 0 at grant.
      onMoveShouldSetPanResponderCapture: (_, g) => {
        if (isWidgetEditing() || drawer.isOpen || controls.isOpen || notifications.isOpen || !isVertical(g)) return false;
        // g.x0 is only filled in at grant (it is 0 here), so the start point
        // is worked out from where the finger is now minus how far it moved.
        const startX = g.moveX - g.dx;
        this.active = g.dy < 0 ? drawer : startX < this.width / 2 ? notifications : controls;
        return true;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => this.active?.trackFromHome(g.dy),
      onPanResponderRelease: (_, g) => {
        this.active?.releaseFromHome(g.dy, g.vy);
        this.active = null;
      },
      onPanResponderTerminate: () => {
        this.active?.settle(false);
        this.active = null;
      },
    }).panHandlers;
  }

  setWidth(width: number) {
    this.width = width;
  }
}

function useSheet(
  controller: SheetController,
  height: number,
  onOpened?: () => void,
  onClosed?: () => void,
) {
  const [open, setOpen] = useState(false);
  useEffect(() => controller.setHeight(height), [controller, height]);
  useEffect(() => {
    controller.setOnChange((isOpen) => {
      setOpen(isOpen);
      if (isOpen) onOpened?.();
      else onClosed?.();
    });
  }, [controller, onOpened, onClosed]);
  const show = useCallback(() => controller.settle(true), [controller]);
  const hide = useCallback(() => controller.settle(false), [controller]);
  return { controller, open, show, hide };
}

/** The home screen's swipe sheets: app drawer (up), notification centre and control centre (down). */
export function useHomeSheets({ onDrawerOpened }: { onDrawerOpened?: () => void } = {}) {
  const { height, width } = useWindowDimensions();
  const [sheets] = useState(() => {
    const drawer = new SheetController(height, 'bottom');
    const controls = new SheetController(height, 'top');
    const notifications = new SheetController(height, 'top');
    return { drawer, controls, notifications, home: new HomeGestures(drawer, controls, notifications) };
  });
  useEffect(() => sheets.home.setWidth(width), [sheets, width]);
  const [focusSearch, setFocusSearch] = useState(false);

  const clearFocus = useCallback(() => setFocusSearch(false), []);
  const drawer = useSheet(sheets.drawer, height, onDrawerOpened, clearFocus);
  const controls = useSheet(sheets.controls, height);
  const notifications = useSheet(sheets.notifications, height);
  const { show: showDrawer } = drawer;

  const openDrawer = useCallback(
    (withSearch: boolean) => {
      setFocusSearch(withSearch);
      showDrawer();
    },
    [showDrawer],
  );

  return {
    homeHandlers: sheets.home.handlers,
    drawer: { ...drawer, focusSearch: drawer.open && focusSearch, openDrawer },
    controls,
    notifications,
  };
}
