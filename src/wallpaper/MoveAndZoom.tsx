import { useEffect, useMemo, useState } from 'react';
import { Animated, Image, StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LauncherKit } from '../../modules/launcher-kit';
import { useBackLayer } from '../backStack';
import { askPage } from '../components/help/choice';
import { EditBar, EDGE, Pill } from '../components/editParts';
import { BarWords } from '../design/BarWords';
import { dragging } from '../design/dragging';
import { feel } from '../design/feel';
import { slide } from '../design/slide';
import { soft } from '../design/soft';
import { Text } from '../design/systemFont';
import { noted } from '../support/errorLog';
import { boxOf, filling, firstLie, pinched, settled, type Cut, type Lie, type Look } from './framing';

/**
 * Lets the person move and zoom a photo on the whole screen, as it will hang there. Null when it was closed; undefined where
 * the app cannot cut photos (an older one): the photo is used as it is. `blur`: the name of the button that blurs it, if any.
 */
export async function askCut(photo: string, blur?: string): Promise<Cut | null | undefined> {
  if (!LauncherKit?.cutPhotoAsync) return undefined;
  const look = await LauncherKit.lookAtPhotoAsync?.(photo).catch(noted('move and zoom'));
  if (!look) return undefined;
  return new Promise((resolve) => {
    let cut: Cut | null = null;
    askPage(
      (close) => (
        <MoveAndZoom
          photo={photo}
          look={look}
          blurName={blur}
          onClose={close}
          onDone={(c) => {
            cut = c;
            close();
          }}
        />
      ),
      () => resolve(cut),
    );
  });
}

type Point = { x: number; y: number };
/** The middle of the fingers on the page and how far two of them are apart (0 for one). */
type Fingers = { middle: Point; apart: number; many: number };

/** The photo under the fingers. Kept outside of what is drawn: the page is not drawn again while it moves. */
class Held {
  readonly x: Animated.Value;
  readonly y: Animated.Value;
  readonly zoom: Animated.Value;
  readonly handlers: ReturnType<typeof dragging>['panHandlers'];
  private last: Fingers | null = null;
  /** How many of its three numbers the phone has still to tell, after it was caught. */
  private asked = 0;

  constructor(
    private lie: Lie,
    private size: { width: number; height: number },
    private page: { width: number; height: number },
  ) {
    this.x = new Animated.Value(lie.x);
    this.y = new Animated.Value(lie.y);
    this.zoom = new Animated.Value(lie.zoom);
    this.handlers = dragging({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        this.stop();
        this.last = this.fingers(e);
      },
      onPanResponderMove: (e) => this.move(this.fingers(e)),
      onPanResponderRelease: () => this.rest(),
      onPanResponderTerminate: () => this.rest(),
    }).panHandlers;
  }

  private fingers(e: GestureResponderEvent): Fingers {
    const touches = e.nativeEvent.touches?.length ? e.nativeEvent.touches : [e.nativeEvent];
    const at = touches.slice(0, 2).map((t) => ({ x: t.pageX - this.page.width / 2, y: t.pageY - this.page.height / 2 }));
    const [a, b = a] = at;
    return { middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, apart: Math.hypot(a.x - b.x, a.y - b.y), many: at.length };
  }

  private stop() {
    // Caught on its way back: it goes on from where it is seen, which only the phone knows.
    this.asked = 3;
    for (const [value, key] of [[this.x, 'x'], [this.y, 'y'], [this.zoom, 'zoom']] as const) {
      value.stopAnimation((v) => {
        this.lie = { ...this.lie, [key]: v };
        this.asked -= 1;
      });
    }
  }

  private move(now: Fingers) {
    const was = this.last;
    this.last = now;
    // Another finger came or went: it goes on from there, without a jump.
    if (!was || was.many !== now.many || this.asked > 0) return;
    const next = pinched(this.lie, was.middle, now.middle, was.apart > 20 && now.apart > 20 ? now.apart / was.apart : 1);
    // Past what is allowed it gives a little, and comes back by itself.
    const good = settled(next, this.size, this.page);
    this.lie = { zoom: next.zoom, x: good.x + (next.x - good.x) * 0.35, y: good.y + (next.y - good.y) * 0.35 };
    if (next.zoom < 1) this.lie.zoom = Math.max(0.8, next.zoom);
    this.put(this.lie);
  }

  private put(lie: Lie) {
    this.x.setValue(lie.x);
    this.y.setValue(lie.y);
    this.zoom.setValue(lie.zoom);
  }

  private rest() {
    this.last = null;
    this.go(settled(this.lie, this.size, this.page));
  }

  private go(to: Lie) {
    this.lie = to;
    for (const [value, toValue] of [[this.x, to.x], [this.y, to.y], [this.zoom, to.zoom]] as const) Animated.spring(value, { ...soft(12), toValue }).start();
  }

  /** Larger or smaller by a button, for a hand that cannot pinch. */
  grow(by: number) {
    this.go(settled({ x: this.lie.x * by, y: this.lie.y * by, zoom: this.lie.zoom * by }, this.size, this.page));
  }

  box = () => boxOf(settled(this.lie, this.size, this.page), this.size, this.page);
}

function MoveAndZoom({ photo, look, blurName, onClose, onDone }: { photo: string; look: Look; blurName?: string; onClose: () => void; onDone: (cut: Cut) => void }) {
  const insets = useSafeAreaInsets();
  const page = useWindowDimensions();
  const size = useMemo(() => filling(look, page), [look, page]);
  const [held] = useState(() => new Held(firstLie(look, page), size, page));
  const [blur, setBlur] = useState(false);
  const [come] = useState(() => new Animated.Value(0));
  useEffect(() => slide(come, 1), [come]);
  const leave = (then: () => void) => slide(come, 0, then);
  const cancel = () => leave(onClose);
  useBackLayer(true, cancel);
  const at = { left: (page.width - size.width) / 2, top: (page.height - size.height) / 2, ...size };
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.page, { opacity: come }]} accessibilityViewIsModal>
      <BarWords />
      <View style={StyleSheet.absoluteFill} {...held.handlers} accessible accessibilityLabel="Your photo. Drag to move it, pinch to zoom.">
        <Animated.View style={[styles.photo, at, { transform: [{ translateX: held.x }, { translateY: held.y }, { scale: held.zoom }] }]}>
          <Image source={{ uri: photo }} fadeDuration={0} resizeMode="stretch" style={StyleSheet.absoluteFill} />
          {/* Over the clear one: Android takes a photo away until it has blurred it, and the page was black for that moment. */}
          {blur && <Image source={{ uri: photo }} blurRadius={14} fadeDuration={180} resizeMode="stretch" style={StyleSheet.absoluteFill} />}
        </Animated.View>
      </View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shade]} />
      <EditBar style={[styles.top, { top: insets.top + 8 }]} onCancel={cancel} onDone={() => leave(() => onDone({ box: held.box(), blur }))} />
      <View pointerEvents="box-none" style={[styles.foot, { bottom: insets.bottom + 24 }]}>
        <View pointerEvents="none" style={styles.hint}>
          <Text style={styles.hintText}>Drag to move, pinch to zoom</Text>
        </View>
        <View style={styles.tools}>
          <Pill title="−" label="Smaller" onPress={() => held.grow(1 / 1.25)} />
          <Pill title="+" label="Larger" onPress={() => held.grow(1.25)} />
          {blurName && (
            <Pill
              title={blurName}
              solid={blur}
              onPress={() => {
                feel('tap');
                setBlur(!blur);
              }}
            />
          )}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#000000', overflow: 'hidden' },
  photo: { position: 'absolute' },
  shade: { experimental_backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 18%, rgba(0,0,0,0) 78%, rgba(0,0,0,0.35) 100%)' },
  top: { position: 'absolute', left: 16, right: 16 },
  foot: { position: 'absolute', left: 16, right: 16, alignItems: 'center', gap: 14 },
  hint: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18, backgroundColor: 'rgba(34,24,32,0.55)', boxShadow: EDGE },
  hintText: { color: '#FFFFFF', fontSize: 14 },
  tools: { flexDirection: 'row', gap: 10 },
});
