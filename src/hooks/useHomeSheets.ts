import { startTransition, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  Animated,
  useWindowDimensions,
  type GestureResponderHandlers,
  type PanResponderGestureState,
} from 'react-native';
import { dragging } from '../design/dragging';

import { reduceMotion } from '../design/motionPrefs';
import { popupOpen } from '../design/Popup';
import { feel } from '../design/feel';
import { atPace, paced } from '../design/pace';
import { motion } from '../design/tokens';
import { reach } from '../reach';
import { readAhead, showRecents } from '../recents';
import { pullDown } from '../systemPanels';
import { isWidgetEditing } from '../widgets/editState';
import { stackHeld } from '../widgets/stackTouch';

/** How far (fraction of screen height) or fast a swipe must go to open. */
const DISTANCE = 0.1;
const VELOCITY = 0.3;
/** Closing is easier still: a short flick up is enough. */
const CLOSE_DISTANCE = 0.06;
const CLOSE_VELOCITY = 0.2;

function isVertical(g: PanResponderGestureState) {
  return Math.abs(g.dy) > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2;
}

/** How far down (dp) a swipe on the home screen goes on, once it is known for one, before a panel opens: it answers at once. */
const PANEL_PULL = 8;
/** By then (ms) a sheet on its way has arrived, should the phone not say so: it halts what moves as an app opens. */
const ARRIVED_MS = 1100;

/** A swipe up this far (dp), then held still this long (ms), opens recent apps instead of the app drawer. */
const HOLD_PULL = 60;
const HOLD_MS = 400;
/** A finger this close (dp) to where it paused counts as still. */
const HOLD_STILL = 8;
/** Still for this long (ms), it rests: what Android is asked now, no movement feels. */
const REST_MS = 150;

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
  private onRest: (open: boolean) => void = () => {};
  private height: number;
  private moves = false;
  private readonly heard = new Set<() => void>();
  private late: ReturnType<typeof setTimeout> | undefined;

  constructor(height: number) {
    this.height = height;
    this.translateY = new Animated.Value(height);

    this.sheetHandlers = dragging({
      onMoveShouldSetPanResponderCapture: (_, g) => this.isOpen && this.atScrollStart && g.dy > 0 && isVertical(g),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => this.move(true),
      onPanResponderMove: (_, g) => this.translateY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        const closing = g.dy > this.height * CLOSE_DISTANCE || g.vy > CLOSE_VELOCITY;
        this.settle(!closing, g.vy);
      },
      onPanResponderTerminate: () => this.settle(true),
    }).panHandlers;
  }

  readonly subscribe = (hear: () => void) => {
    this.heard.add(hear);
    return () => void this.heard.delete(hear);
  };
  /** Under a finger, or on its way by itself. */
  readonly moving = () => this.moves;

  private move(moves: boolean) {
    clearTimeout(this.late);
    if (moves === this.moves) return;
    this.moves = moves;
    this.heard.forEach((hear) => hear());
  }

  private rest(open: boolean) {
    this.move(false);
    this.onRest(open);
  }

  /** Follow a swipe that started on the home screen. */
  trackFromHome(dy: number) {
    this.move(true);
    this.translateY.setValue(Math.max(0, this.height + dy));
  }

  releaseFromHome(dy: number, vy: number) {
    this.settle(-dy > this.height * DISTANCE || -vy > VELOCITY, vy);
  }

  setAtScrollStart(atStart: boolean) {
    this.atScrollStart = atStart;
  }

  /** `onChange` as it sets off, `onRest` once it has arrived. */
  setOnChange(onChange: (open: boolean) => void, onRest: (open: boolean) => void) {
    this.onChange = onChange;
    this.onRest = onRest;
  }

  setHeight(height: number) {
    this.height = height;
    if (!this.isOpen) this.translateY.setValue(height);
  }

  /** Away at once, without a movement: for when nothing of this screen is seen (see `whenLeft`). */
  shut() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.translateY.stopAnimation();
    this.translateY.setValue(this.height);
    this.onChange(false);
    this.rest(false);
  }

  settle(open: boolean, velocity = 0) {
    this.isOpen = open;
    // "Remove animations": the sheet jumps to its place instead of sliding.
    if (reduceMotion()) {
      this.translateY.stopAnimation();
      this.translateY.setValue(open ? 0 : this.height);
      this.onChange(open);
      this.rest(open);
      return;
    }
    this.move(true);
    // Sent on its way first. Told before that, the whole home screen was drawn anew while the sheet stood still where the
    // finger had left it (the owner's film of 30 Dec).
    Animated.spring(this.translateY, {
      toValue: open ? 0 : this.height,
      velocity,
      overshootClamping: true,
      ...atPace(motion.sheet),
      useNativeDriver: true,
    }).start(({ finished }) => finished && this.rest(open));
    this.late = setTimeout(() => this.rest(open), paced(ARRIVED_MS));
    this.onChange(open);
  }
}

/**
 * Routes a vertical swipe on the home screen: up opens the app drawer (or, held, recent apps); down opens a panel (the left half
 * notifications, the right half controls), since the home screen has nothing of its own to scroll there.
 */
class HomeGestures {
  readonly handlers: GestureResponderHandlers;
  private mode: 'drawer' | 'notifications' | 'controls' | 'reach' | null = null;
  private width = 400;
  /** Opens the launcher's own panel. */
  openOwn: (quickSettings: boolean) => void = () => {};
  /** The app drawer can be switched off in Settings. */
  private drawerOn = true;
  /** Recent apps can be switched off too. */
  private recentsOn = true;
  private hold: ReturnType<typeof setTimeout> | undefined;
  private pausedAt = 0;

  private stopHold() {
    clearTimeout(this.hold);
    this.hold = undefined;
  }

  /** Starts the wait again whenever the finger moves on; a finger that stays put lets it run out. */
  private watchHold(dy: number, drawer: SheetController) {
    if (!this.recentsOn || dy > -HOLD_PULL) return this.stopHold();
    if (this.hold && Math.abs(dy - this.pausedAt) < HOLD_STILL) return;
    this.stopHold();
    this.pausedAt = dy;
    const since = Date.now();
    const open = () => {
      this.mode = null;
      drawer.settle(false);
      feel('hold');
      showRecents();
    };
    this.hold = setTimeout(() => {
      readAhead();
      this.hold = setTimeout(open, Math.max(0, HOLD_MS - (Date.now() - since)));
    }, REST_MS);
  }

  constructor(drawer: SheetController) {
    this.handlers = dragging({
      // Capture phase: wins even when the swipe starts on an app icon.
      // The direction is decided here: PanResponder resets dx/dy to 0 at grant.
      onMoveShouldSetPanResponderCapture: (_, g) => {
        if (isWidgetEditing() || stackHeld() || popupOpen() || drawer.isOpen || !isVertical(g)) return false;
        // g.x0 is only filled in at grant (it is 0 here), so the start point
        // is worked out from where the finger is now minus how far it moved.
        const startX = g.moveX - g.dx;
        this.mode = reach.takes(g.moveY - g.dy, g.dy > 0) ? 'reach' : g.dy < 0 ? 'drawer' : startX < this.width / 2 ? 'notifications' : 'controls';
        return true;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        if (this.mode === 'reach') reach.track(g.dy);
        else if (this.mode === 'drawer') {
          if (this.drawerOn) drawer.trackFromHome(g.dy);
          this.watchHold(g.dy, drawer);
        } else if (this.mode && g.dy > PANEL_PULL) {
          pullDown(this.mode === 'controls', this.openOwn);
          this.mode = null;
        }
      },
      onPanResponderRelease: (_, g) => {
        this.stopHold();
        if (this.mode === 'reach') reach.release(g.dy, g.vy);
        if (this.mode === 'drawer' && this.drawerOn) drawer.releaseFromHome(g.dy, g.vy);
        this.mode = null;
      },
      onPanResponderTerminate: () => {
        this.stopHold();
        if (this.mode === 'reach') reach.settle(reach.open);
        if (this.mode === 'drawer') drawer.settle(false);
        this.mode = null;
      },
    }).panHandlers;
  }

  setWidth(width: number) {
    this.width = width;
  }

  setDrawer(on: boolean) {
    this.drawerOn = on;
  }

  setRecents(on: boolean) {
    this.recentsOn = on;
  }

  setOnPanel(open: (quickSettings: boolean) => void) {
    this.openOwn = open;
  }
}

/** The home screen's swipes: the app drawer (up) and a panel (down). */
export function useHomeSheets({
  onDrawerOpened,
  onPanel,
  drawerOn = true,
  recentsOn = true,
}: { onDrawerOpened?: () => void; onPanel?: (quickSettings: boolean) => void; drawerOn?: boolean; recentsOn?: boolean } = {}) {
  const { height, width } = useWindowDimensions();
  const [{ controller, home }] = useState(() => {
    const drawer = new SheetController(height);
    return { controller: drawer, home: new HomeGestures(drawer) };
  });
  useEffect(() => home.setWidth(width), [home, width]);
  useEffect(() => {
    if (onPanel) home.setOnPanel(onPanel);
  }, [home, onPanel]);
  useEffect(() => home.setDrawer(drawerOn), [home, drawerOn]);
  useEffect(() => home.setRecents(recentsOn), [home, recentsOn]);
  useEffect(() => {
    controller.setHeight(height);
    reach.setHeight(height);
  }, [controller, height]);
  const [open, setOpen] = useState(false);
  // It has come all the way: from then on what is under it may rest, and until it has gone again.
  const [covers, setCovers] = useState(false);
  useEffect(() => {
    controller.setOnChange(
      (isOpen) => {
        startTransition(() => setOpen(isOpen));
        if (isOpen) onDrawerOpened?.();
      },
      (isOpen) => startTransition(() => setCovers(isOpen)),
    );
  }, [controller, onDrawerOpened]);
  const hide = useCallback(() => controller.settle(false), [controller]);
  const show = useCallback(() => controller.settle(true), [controller]);
  return { homeHandlers: home.handlers, drawer: { controller, open, covers, show, hide } };
}

/** Whether the sheet is on its way: what moves along with it is one picture for the phone until then. */
export const useSheetMoves = (sheet: SheetController) => useSyncExternalStore(sheet.subscribe, sheet.moving);
