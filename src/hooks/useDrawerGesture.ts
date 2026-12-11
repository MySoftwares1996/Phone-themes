import { useCallback, useEffect, useState } from 'react';
import {
  Animated,
  Keyboard,
  PanResponder,
  useWindowDimensions,
  type GestureResponderHandlers,
} from 'react-native';

/** How far (fraction of screen height) or fast a swipe must go to open/close. */
const DISTANCE = 0.15;
const VELOCITY = 0.4;

function isVertical(dx: number, dy: number) {
  return Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.2;
}

/**
 * Owns the drawer's position and gestures outside React rendering, so a
 * swipe updates the native-driven animation directly at 60fps.
 * translateY is 0 when open and the screen height when closed.
 */
export class DrawerController {
  readonly translateY: Animated.Value;
  readonly homeHandlers: GestureResponderHandlers;
  readonly drawerHandlers: GestureResponderHandlers;
  isOpen = false;
  /** Whether the drawer's list is scrolled to the top (so a down-swipe closes it). */
  listAtTop = true;
  onChange: (open: boolean) => void = () => {};
  private height: number;

  constructor(height: number) {
    this.height = height;
    this.translateY = new Animated.Value(height);

    // On the home screen: swipe up pulls the drawer up.
    this.homeHandlers = PanResponder.create({
      // Capture phase: wins even when the swipe starts on an app icon.
      onMoveShouldSetPanResponderCapture: (_, g) => !this.isOpen && g.dy < 0 && isVertical(g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => this.translateY.setValue(Math.max(0, this.height + g.dy)),
      onPanResponderRelease: (_, g) =>
        this.settle(g.dy < -this.height * DISTANCE || g.vy < -VELOCITY, g.vy),
      onPanResponderTerminate: () => this.settle(false),
    }).panHandlers;

    // On the drawer: swipe down, with the list at the top, pushes it away.
    this.drawerHandlers = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => this.listAtTop && g.dy > 0 && isVertical(g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => Keyboard.dismiss(),
      onPanResponderMove: (_, g) => this.translateY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) =>
        this.settle(!(g.dy > this.height * DISTANCE || g.vy > VELOCITY), g.vy),
      onPanResponderTerminate: () => this.settle(true),
    }).panHandlers;
  }

  setListAtTop(atTop: boolean) {
    this.listAtTop = atTop;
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
    Animated.spring(this.translateY, {
      toValue: open ? 0 : this.height,
      velocity,
      overshootClamping: true,
      stiffness: 400,
      damping: 40,
      mass: 1,
      useNativeDriver: true,
    }).start();
  }
}

/** Swipe-up app drawer state for the home screen. */
export function useDrawerGesture(onOpened?: () => void) {
  const { height } = useWindowDimensions();
  const [controller] = useState(() => new DrawerController(height));
  const [open, setOpen] = useState(false);
  const [focusSearch, setFocusSearch] = useState(false);

  useEffect(() => controller.setHeight(height), [controller, height]);

  useEffect(() => {
    controller.setOnChange((isOpen) => {
      setOpen(isOpen);
      if (isOpen) onOpened?.();
      else setFocusSearch(false);
    });
  }, [controller, onOpened]);

  const show = useCallback(
    (withSearch: boolean) => {
      setFocusSearch(withSearch);
      controller.settle(true);
    },
    [controller],
  );
  const hide = useCallback(() => controller.settle(false), [controller]);

  return { controller, open, focusSearch, show, hide };
}
