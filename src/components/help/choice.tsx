import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBackLayer } from '../../backStack';
import { feel } from '../../design/feel';
import { slide } from '../../design/slide';
import { SOFT_SCROLL } from '../../design/softScroll';
import { Text } from '../../design/systemFont';
import { space } from '../../design/tokens';
import { themed } from '../../pixel/md';
import { ACCENT, CARD, DIM, FILL, INK, Row, type IconName } from './ui';

type Option = {
  name: string;
  /** Drawn before the name: the shape, the colour. */
  picture?: ReactNode;
  /** The name in its own font. */
  font?: string;
};
/** One question on screen: a few answers, the one in use ticked. `at` is its place, -1 for none. */
type Question = {
  title: string;
  note?: string;
  options: Option[];
  at: number;
  onPick: (index: number) => void;
  /** It is off the screen again, with an answer or without. */
  onGone?: () => void;
};

/** A whole page in a question's place, over everything there, until it calls `close`. */
type Page = { draw: (close: () => void) => ReactNode; onGone: () => void };

let asked: ((Question | Page) & { id: number }) | null = null;
let count = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
function put(next: typeof asked) {
  asked = next;
  listeners.forEach((l) => l());
}
export const askChoice = (question: Question) => put({ ...question, id: ++count });
export const askPage = (draw: Page['draw'], onGone: () => void) => {
  // Everything it could be drawn in was left meanwhile.
  if (places.length) put({ draw, onGone, id: ++count });
  else onGone();
};
const closeChoice = () => {
  const was = asked;
  put(null);
  was?.onGone?.();
};

/** The tick is seen moving to the new choice before the sheet goes. */
const SEEN_MS = 170;
/** One answer with the gap under it. */
const STEP = 56;

function Sheet({ question: q }: { question: Question }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [at] = useState(() => new Animated.Value(0));
  const [picked, setPicked] = useState(q.at);
  const leaving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const list = useRef<ScrollViewInstance>(null);
  const lies = useRef({ view: 0, content: 0, inUse: 0 });
  const [tall, setTall] = useState<number>();
  /** More answers than there is room for: the list ends in the middle of one, which says so, and the one in use is in view. */
  const fit = (now: Partial<{ view: number; content: number; inUse: number }>) => {
    const { view, content, inUse } = Object.assign(lies.current, now);
    if (!view || content <= view + 1) return;
    setTall((was) => was ?? space.md + (Math.floor((view - space.md) / STEP - 0.5) + 0.5) * STEP);
    if (inUse > view - STEP) list.current?.scrollTo({ y: inUse - view / 2, animated: false });
  };
  const close = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    slide(at, 0, closeChoice);
  }, [at]);
  useEffect(() => {
    slide(at, 1);
    return () => clearTimeout(timer.current);
  }, [at]);
  useBackLayer(true, close);
  const pick = (i: number) => {
    if (leaving.current) return;
    setPicked(i);
    if (i !== picked) q.onPick(i);
    feel('tap');
    clearTimeout(timer.current);
    timer.current = setTimeout(close, SEEN_MS);
  };
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: at }]} />
      <Pressable accessibilityRole="button" accessibilityLabel="Close" style={styles.fill} onPress={close} />
      <Animated.View
        style={[
          styles.sheet,
          { marginBottom: insets.bottom + 10, maxHeight: height * 0.7 },
          { opacity: at.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [height * 0.4, 0] }) }] },
        ]}
      >
        <Text accessibilityRole="header" style={styles.title}>{q.title}</Text>
        {!!q.note && <Text style={styles.note}>{q.note}</Text>}
        <ScrollView
          ref={list}
          {...SOFT_SCROLL}
          showsVerticalScrollIndicator={false}
          style={{ maxHeight: tall }}
          contentContainerStyle={styles.list}
          onLayout={(e) => fit({ view: e.nativeEvent.layout.height })}
          onContentSizeChange={(_, content) => fit({ content })}
        >
          {q.options.map((o, i) => (
            <Pressable
              key={i}
              accessibilityRole="radio"
              accessibilityLabel={o.name}
              accessibilityState={{ checked: i === picked, selected: i === picked }}
              onLayout={i === q.at ? ({ nativeEvent: { layout } }) => fit({ inUse: layout.y + layout.height / 2 }) : undefined}
              onPress={() => pick(i)}
              style={({ pressed }) => [styles.option, (pressed || i === picked) && styles.on]}
            >
              {o.picture}
              <Text style={[styles.name, i === picked && styles.nameOn, !!o.font && { fontFamily: o.font }]}>{o.name}</Text>
              <View style={styles.tick}>{i === picked && <Ionicons name="checkmark" size={22} color={ACCENT} />}</View>
            </Pressable>
          ))}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

/** The places a question can be drawn in. The lock screen's editor lies over Settings, so the newest has it. */
const places: object[] = [];

/** Where the question asked is drawn: over every page of Settings, and over the lock screen's editor. */
export function ChoiceSheet() {
  const [me] = useState(() => ({}));
  const question = useSyncExternalStore(subscribe, () => (places.at(-1) === me ? asked : null));
  useEffect(() => {
    places.push(me);
    return () => {
      places.splice(places.indexOf(me), 1);
      // Left with a question open: it is not there the next time.
      closeChoice();
    };
  }, [me]);
  if (!question) return null;
  if ('draw' in question) return <Fragment key={question.id}>{question.draw(closeChoice)}</Fragment>;
  return <Sheet key={question.id} question={question} />;
}

/** A row that shows the choice in use; a tap brings up the others on a sheet. */
export function Choice<T extends string | number>({
  title,
  subtitle,
  note,
  icon,
  tint,
  options,
  value,
  name = (v: T) => String(v),
  picture,
  font,
  onChange,
}: {
  title: string;
  subtitle?: string;
  note?: string;
  icon?: IconName;
  tint?: string;
  options: readonly T[];
  value: T;
  name?: (v: T) => string;
  picture?: (v: T) => ReactNode;
  font?: (v: T) => string;
  onChange: (v: T) => void;
}) {
  return (
    <Row
      title={title}
      subtitle={subtitle}
      icon={icon}
      tint={tint}
      value={options.includes(value) ? name(value) : undefined}
      chevron
      onPress={() =>
        askChoice({
          title,
          note,
          options: options.map((o) => ({ name: name(o), picture: picture?.(o), font: font?.(o) })),
          at: options.indexOf(value),
          onPick: (i) => onChange(options[i]),
        })
      }
    />
  );
}

const styles = themed(() => ({
  fill: { flex: 1 },
  scrim: { backgroundColor: 'rgba(0,0,0,0.32)' },
  sheet: { marginHorizontal: 10, paddingTop: space.xl, borderRadius: 34, overflow: 'hidden', backgroundColor: CARD, boxShadow: '0px 10px 40px rgba(0,0,0,0.22)' },
  title: { color: INK, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  note: { color: DIM, fontSize: 14, lineHeight: 19, textAlign: 'center', marginTop: 4, marginHorizontal: space.xxl },
  list: { padding: space.md, gap: 2 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingVertical: 6, paddingHorizontal: space.lg, borderRadius: 20 },
  on: { backgroundColor: FILL },
  name: { flex: 1, color: INK, fontSize: 17, fontWeight: '500' },
  nameOn: { fontWeight: '700' },
  tick: { width: 24, alignItems: 'center' },
}));
