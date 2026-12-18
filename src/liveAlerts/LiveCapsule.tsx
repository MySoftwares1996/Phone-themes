import { useEffect, useState } from 'react';
import { Animated, Image, Modal, PanResponder, Pressable, StyleSheet, Text, View, type GestureResponderHandlers } from 'react-native';

import { LauncherKit, type AppNotification } from '../../modules/launcher-kit';
import { useTicker } from '../dialer/useCalls';
import { useAppIcon } from '../components/InstalledAppIcon';
import { capsuleText, progressOf, setLiveSettings, useLiveSettings } from './liveAlerts';

export const CAPSULE_H = 26;
/** Clear space in the middle for the front camera (it sits in the middle of the top edge). */
const CAMERA_GAP = 30;
/** The left part (icon and text) may be this wide; the right part (a short progress bar) is this wide. */
const LEFT_MAX = 84;
const RIGHT_W = 24;
/** How far the capsule reaches left and right of the middle of the screen. */
export const CAPSULE_LEFT = CAMERA_GAP / 2 + LEFT_MAX;
export const CAPSULE_RIGHT = CAMERA_GAP / 2 + RIGHT_W;
/** A capsule that has not changed for this long shrinks to a bubble (when that is on). */
const SHRINK_AFTER = 12000;

/** Swipe left for the next capsule, right to put this one away. */
class CapsuleGestures {
  readonly handlers: GestureResponderHandlers;
  private next: () => void = () => {};
  private away: () => void = () => {};

  constructor(x: Animated.Value) {
    const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
    this.handlers = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(Math.max(-60, Math.min(60, g.dx))),
      onPanResponderRelease: (_, g) => {
        if (g.dx < -30) this.next();
        else if (g.dx > 30) this.away();
        back();
      },
      onPanResponderTerminate: back,
    }).panHandlers;
  }

  set(next: () => void, away: () => void) {
    this.next = next;
    this.away = away;
  }
}

function AppIcon({ packageName, size }: { packageName: string; size: number }) {
  const uri = useAppIcon(packageName, 'original', '#FFFFFF', 0.22);
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size * 0.28 }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: 'rgba(255,255,255,0.2)' }} />
  );
}

/**
 * The Live Alerts capsule in the middle of the status row: the app's icon, a short text (its own, a running
 * clock, a percentage or the title) and a thin progress line. Touch it to open the app (or the card, as set),
 * hold it for the card, swipe right to put it away and swipe left for the next one when there are several.
 */
export function LiveCapsule({ alerts, hide }: { alerts: AppNotification[]; hide: (n: AppNotification) => void }) {
  const settings = useLiveSettings();
  const [index, setIndex] = useState(0);
  const [card, setCard] = useState<AppNotification | null>(null);
  const [shrunkFor, setShrunkFor] = useState<string | null>(null);
  const [x] = useState(() => new Animated.Value(0));

  const current = alerts.length > 0 ? alerts[index % alerts.length] : null;
  const ticking = !!current?.chrono;
  // A clock only needs a tick each second while the capsule counts time.
  const now = useTicker(ticking);

  // Shrinks to a bubble when nothing about it has changed for a while; any change brings it back. A running
  // clock (a timer, a stopwatch, a call-like count) never shrinks: the time is the point.
  const signature = current ? `${current.key}|${current.postTime}|${current.progress?.value ?? ''}|${current.shortText ?? ''}` : '';
  const canShrink = settings.bubble && !ticking && signature !== '';
  useEffect(() => {
    if (!canShrink) return;
    const id = setTimeout(() => setShrunkFor(signature), SHRINK_AFTER);
    return () => clearTimeout(id);
  }, [signature, canShrink]);
  const shrunk = canShrink && shrunkFor === signature;

  const [gestures] = useState(() => new CapsuleGestures(x));
  useEffect(
    () =>
      gestures.set(
        () => alerts.length > 1 && setIndex((i) => (i + 1) % alerts.length),
        () => current && hide(current),
      ),
    [gestures, alerts, current, hide],
  );

  if (!current) return null;
  const progress = progressOf(current);
  const text = capsuleText(current, now);

  const open = () => {
    if (shrunk) return setShrunkFor(null);
    if (settings.tap === 'card') return setCard(current);
    LauncherKit?.openNotification(current.key);
  };

  return (
    <>
      <Animated.View style={[styles.row, { transform: [{ translateX: x }] }]} {...gestures.handlers}>
        {/* The capsule goes round the camera: icon and text on its left, a black bridge over it, the progress on its right. */}
        <View style={styles.half}>
          <Pressable
            onPress={open}
            onLongPress={() => setCard(current)}
            delayLongPress={350}
            accessibilityRole="button"
            accessibilityLabel={`${current.appLabel}: ${text}`}
            style={[styles.left, shrunk && styles.leftBubble]}
          >
            <AppIcon packageName={current.packageName} size={16} />
            {!shrunk && (
              <Text numberOfLines={1} style={styles.text}>
                {text}
              </Text>
            )}
          </Pressable>
        </View>
        <View style={styles.bridge} />
        <View style={styles.half}>
          <Pressable onPress={open} onLongPress={() => setCard(current)} delayLongPress={350} style={styles.right} accessible={false}>
            {!shrunk && progress != null && (
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${progress * 100}%` }]} />
              </View>
            )}
            {!shrunk && progress == null && alerts.length > 1 && <Text style={styles.count}>{alerts.length}</Text>}
          </Pressable>
        </View>
      </Animated.View>
      {card && (
        <LiveCard
          alert={alerts.find((a) => a.key === card.key) ?? card}
          now={now}
          onClose={() => setCard(null)}
          onHide={() => {
            hide(card);
            setCard(null);
          }}
        />
      )}
    </>
  );
}

/** The whole notification: title, text, progress and the app's own buttons. */
function LiveCard({ alert, now, onClose, onHide }: { alert: AppNotification; now: number; onClose: () => void; onHide: () => void }) {
  const settings = useLiveSettings();
  const progress = progressOf(alert);
  const actions = (alert.actions ?? []).filter((a) => !a.reply).slice(0, 3);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={styles.card} onPress={() => {}}>
          <View style={styles.head}>
            <AppIcon packageName={alert.packageName} size={44} />
            <View style={styles.headText}>
              <Text style={styles.title} numberOfLines={2}>
                {alert.title || alert.appLabel}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {alert.appLabel} · {capsuleText(alert, now)}
              </Text>
            </View>
          </View>
          {!!alert.text && (
            <Text style={styles.body} numberOfLines={4}>
              {alert.text}
            </Text>
          )}
          {progress != null && (
            <View style={styles.bigTrack}>
              <View style={[styles.fill, { width: `${progress * 100}%` }]} />
            </View>
          )}
          <View style={styles.buttons}>
            <Button
              label="Open"
              onPress={() => {
                onClose();
                LauncherKit?.openNotification(alert.key);
              }}
            />
            {actions.map((a) => (
              <Button
                key={a.index}
                label={a.title}
                onPress={() => {
                  LauncherKit?.performNotificationAction?.(alert.key, a.index, null);
                  onClose();
                }}
              />
            ))}
            <Button label="Hide" onPress={onHide} />
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setLiveSettings({ off: [...settings.off, alert.packageName] });
              onClose();
            }}
          >
            <Text style={styles.turnOff}>Turn off Live Alerts for {alert.appLabel}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.button, pressed && { opacity: 0.6 }]}>
      <Text style={styles.buttonText} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  half: { flex: 1 },
  left: {
    height: CAPSULE_H,
    maxWidth: LEFT_MAX,
    alignSelf: 'flex-end',
    backgroundColor: '#000000',
    borderTopLeftRadius: CAPSULE_H / 2,
    borderBottomLeftRadius: CAPSULE_H / 2,
    paddingLeft: 5,
    paddingRight: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  leftBubble: { paddingRight: 2 },
  bridge: { width: CAMERA_GAP, height: CAPSULE_H, backgroundColor: '#000000' },
  right: {
    height: CAPSULE_H,
    width: RIGHT_W,
    alignSelf: 'flex-start',
    backgroundColor: '#000000',
    borderTopRightRadius: CAPSULE_H / 2,
    borderBottomRightRadius: CAPSULE_H / 2,
    paddingRight: 6,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  text: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600', flexShrink: 1, fontVariant: ['tabular-nums'] },
  count: { color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: '700' },
  track: { width: 14, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2, backgroundColor: '#30D158' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', paddingTop: 64, paddingHorizontal: 14 },
  card: { borderRadius: 30, backgroundColor: 'rgba(10,12,18,0.96)', padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headText: { flex: 1 },
  title: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  sub: { color: 'rgba(255,255,255,0.65)', fontSize: 13, marginTop: 2 },
  body: { color: 'rgba(255,255,255,0.8)', fontSize: 14 },
  bigTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' },
  buttons: { flexDirection: 'row', gap: 8 },
  button: { flex: 1, paddingVertical: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center' },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  turnOff: { color: 'rgba(255,255,255,0.5)', fontSize: 12, textAlign: 'center' },
});

