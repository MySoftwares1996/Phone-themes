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
import { motion } from '../design/tokens';
import { openAndroidPanel } from '../systemPanels';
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

/** How far down (dp) a swipe on the home screen goes before Android's own panel opens. */
const PANEL_PULL = 36;

/**
 * A full-screen sheet from the bottom that follows the finger (the app drawer: swipe up to open, down to close),
 * driven outside React rendering so the native-driven animation runs at full frame rate.
 * translateY is 0 when open, the screen height when closed.
 */
export class SheetController {
  readonly translateY: Animated.Value;
  /** Handlers for the sheet itself: swipe back towards its edge to close. */
  readonly sheetHandlers: GestureResponderHandlers;
  isOpen = false;
  /** For a scrolling sheet: whether a swipe may close it now (the list isn't in the way). */
  private atScrollStart = true;
  private onChange: (open: boolean) => void = () => {};
  private height: number;

  constructor(height: number) {
    this.height = height;
    this.translateY = new Animated.Value(height);

    this.sheetHandlers = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => this.isOpen && this.atScrollStart && g.dy > 0 && isVertical(g),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => Keyboard.dismiss(),
      onPanResponderMove: (_, g) => this.translateY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        const closing = g.dy > this.height * CLOSE_DISTANCE || g.vy > CLOSE_VELOCITY;
        this.settle(!closing, g.vy);
      },
      onPanResponderTerminate: () => this.settle(true),
    }).panHandlers;
  }

  /** Follow a swipe that started on the home screen. */
  trackFromHome(dy: number) {
    this.translateY.setValue(Math.max(0, this.height + dy));
  }

  releaseFromHome(dy: number, vy: number) {
    this.settle(-dy > this.height * DISTANCE || -vy > VELOCITY, vy);
  }

  setAtScrollStart(atStart: boolean) {
    this.atScrollStart = atStart;
  }

  setOnChange(onChange: (open: boolean) => void) {
    this.onChange = onChange;
  }

  setHeight(height: number) {
    this.height = height;
    if (!this.isOpen) this.translateY.setValue(height);
  }

  settle(open: boolean, velocity = 0) {
    this.isOpen = open;
    if (!open) Keyboard.dismiss();
    this.onChange(open);
    // "Remove animations": the sheet jumps to its place instead of sliding.
    if (reduceMotion()) {
      this.translateY.stopAnimation();
      this.translateY.setValue(open ? 0 : this.height);
      return;
    }
    Animated.spring(this.translateY, {
      toValue: open ? 0 : this.height,
      velocity,
      overshootClamping: true,
      ...motion.sheet,
      useNativeDriver: true,
    }).start();
  }
}

/**
 * Routes a vertical swipe on the home screen: up opens the app drawer; down opens Android's own panel (the left half its
 * notifications, the right half its quick settings), since the home screen has nothing of its own to scroll there.
 */
class HomeGestures {
  readonly handlers: GestureResponderHandlers;
  private mode: 'drawer' | 'notifications' | 'controls' | null = null;
  private width = 400;

  constructor(drawer: SheetController) {
    this.handlers = PanResponder.create({
      // Capture phase: wins even when the swipe starts on an app icon.
      // The direction is decided here: PanResponder resets dx/dy to 0 at grant.
      onMoveShouldSetPanResponderCapture: (_, g) => {
        if (isWidgetEditing() || drawer.isOpen || !isVertical(g)) return false;
        // g.x0 is only filled in at grant (it is 0 here), so the start point
        // is worked out from where the finger is now minus how far it moved.
        const startX = g.moveX - g.dx;
        this.mode = g.dy < 0 ? 'drawer' : startX < this.width / 2 ? 'notifications' : 'controls';
        return true;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        if (this.mode === 'drawer') drawer.trackFromHome(g.dy);
        else if (this.mode && g.dy > PANEL_PULL) {
          openAndroidPanel(this.mode === 'controls');
          this.mode = null;
        }
      },
      onPanResponderRelease: (_, g) => {
        if (this.mode === 'drawer') drawer.releaseFromHome(g.dy, g.vy);
        this.mode = null;
      },
      onPanResponderTerminate: () => {
        if (this.mode === 'drawer') drawer.settle(false);
        this.mode = null;
      },
    }).panHandlers;
  }

  setWidth(width: number) {
    this.width = width;
  }
}

/** The home screen's swipes: the app drawer (up) and Android's own panel (down). */
export function useHomeSheets({ onDrawerOpened }: { onDrawerOpened?: () => void } = {}) {
  const { height, width } = useWindowDimensions();
  const [{ controller, home }] = useState(() => {
    const drawer = new SheetController(height);
    return { controller: drawer, home: new HomeGestures(drawer) };
  });
  useEffect(() => home.setWidth(width), [home, width]);
  useEffect(() => controller.setHeight(height), [controller, height]);
  const [open, setOpen] = useState(false);
  const [focusSearch, setFocusSearch] = useState(false);
  useEffect(() => {
    controller.setOnChange((isOpen) => {
      setOpen(isOpen);
      if (isOpen) onDrawerOpened?.();
      else setFocusSearch(false);
    });
  }, [controller, onDrawerOpened]);
  const hide = useCallback(() => controller.settle(false), [controller]);
  const openDrawer = useCallback(
    (withSearch: boolean) => {
      setFocusSearch(withSearch);
      controller.settle(true);
    },
    [controller],
  );
  return { homeHandlers: home.handlers, drawer: { controller, open, hide, openDrawer, focusSearch: open && focusSearch } };
}
