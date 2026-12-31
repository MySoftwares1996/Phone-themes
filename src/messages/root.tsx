import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarWords } from '../design/BarWords';
import { SafeArea } from '../design/SafeArea';
import { SoftPressable } from '../design/SoftPressable';
import { Text } from '../design/systemFont';
import { ErrorBoundary } from '../dialer/components/ErrorBoundary';
import { toast } from '../dialer/toast';
import { noted } from '../support/errorLog';
import { Chat } from './Chat';
import { List } from './List';
import { askForMessages, letMessagesIn, openAppList } from './ask';
import { Native, onNative, parseAsked as parse, type Asked, type Chat as ChatOf, type Who } from './native';
import { NewMessage } from './NewMessage';
import { glide, Glass, Icon, Slide } from './parts';
import { keyOf } from './logic';
import { now, useMessages } from './store';
import { SEND, useColors, useKeptLook } from './theme';

function Frame({ children, color }: { children: ReactNode; color: string }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: color }}>
      <View style={{ flex: 1, paddingBottom: bottom }}>{children}</View>
    </KeyboardAvoidingView>
  );
}

/** Until the phone gives this app its messages, there is nothing to show but how to do that. */
export function NotYet() {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  const [tried, setTried] = useState(false);
  const ask = async () => setTried(!(await askForMessages()));
  return (
    <View style={[styles.first, { paddingTop: top, backgroundColor: c.page }]}>
      <View style={styles.sign}><Icon name="chatbubble" size={56} color="#fff" /></View>
      <Text accessibilityRole="header" style={[styles.big, { color: c.ink }]}>Messages</Text>
      <Text style={[styles.note, { color: c.dim }]}>Your old messages come along by themselves. Android asks once.</Text>
      <SoftPressable accessibilityRole="button" onPress={() => void ask()} style={styles.start}><Text style={{ color: '#fff', fontSize: 18, fontWeight: '600' }}>Use this app</Text></SoftPressable>
      {tried && (
        <View style={{ gap: 10, alignSelf: 'stretch' }}>
          <Text style={[styles.note, { color: c.dim }]}>{'Android did not ask? Choose it by hand:\n1. Open Android’s list.\n2. Tap “SMS app”.\n3. Choose “Phone Themes”.'}</Text>
          <Glass label="Open Android’s list" words="Open Android’s list" size={48} onPress={() => openAppList('Tap “SMS app”, then “Phone Themes”')} />
          <Text style={[styles.note, { color: c.dim }]}>“SMS app” says “Phone Themes” already? Then only this is missing:</Text>
          <Glass label="Allow messages" words="Allow messages" size={48} onPress={() => void letMessagesIn()} />
          {Native.mayBeRestricted() && (
            <>
              <Text style={[styles.note, { color: c.dim }]}>Not in that list? Open the app’s page, tap the three dots at the top, then “Allow restricted settings”.</Text>
              <Glass label="Open the app’s page" words="Open the app’s page" size={48} onPress={() => Native.openAppPage()} />
            </>
          )}
        </View>
      )}
    </View>
  );
}

type Page = { key: number; open: boolean } & ({ of: 'new'; asked?: Asked } | { of: 'chat'; thread: number; who: Who[]; text?: string; picture?: string });
/** Each page of its own, also the same chat opened twice. */
let count = 0;

/** The list steps back a little and darkens while a page lies over it. */
function Under({ covered, children }: { covered: boolean; children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const move = glide(v, covered);
    move.start();
    return () => move.stop();
  }, [v, covered]);
  return (
    <Animated.View style={{ flex: 1, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, -56] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] }) }] }}>
      {children}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 25, backgroundColor: '#000', opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 0.1] }) }]} />
    </Animated.View>
  );
}

function App({ asked }: { asked?: string }) {
  const c = useColors();
  const { ours } = useMessages();
  const [pages, setPages] = useState<Page[]>([]);
  useKeptLook(c.dark);

  const close = useCallback((key: number) => setPages((all) => all.map((p) => (p.key === key ? { ...p, open: false } : p))), []);
  const gone = useCallback((key: number) => setPages((all) => all.filter((p) => p.key !== key)), []);
  const put = useCallback((page: Page) => setPages((all) => [...all.filter((p) => p.open && page.of === 'new'), page]), []);

  const openChat = useCallback((chat: ChatOf) => put({ key: ++count, open: true, of: 'chat', thread: chat.id, who: chat.who }), [put]);
  const openWith = useCallback(
    async (who: Who[], more: Asked = {}) => {
      try {
        const thread = await Native.thread(who.map((w) => w.number));
        const known = now().chats?.find((x) => x.id === thread);
        put({ key: ++count, open: true, of: 'chat', thread, who: known?.who ?? who, text: more.text, picture: more.picture });
      } catch (e) {
        noted('Messages: open')(e);
        toast('This number does not work');
      }
    },
    [put],
  );

  const answer = useCallback(
    async (what: Asked | null) => {
      if (!what || !Native.isDefault()) return;
      if (what.thread) {
        const known = now().chats?.find((x) => x.id === what.thread) ?? (await Native.chats().catch(() => [])).find((x) => x.id === what.thread);
        if (known) openChat(known);
        return;
      }
      if (what.to?.length) {
        const people = await Native.people().catch(() => []);
        return openWith(what.to.map((number) => people.find((p) => keyOf(p.number) === keyOf(number)) ?? { number, name: null, photo: null, star: false }), what);
      }
      if (!what.text && !what.picture) return;
      const page: Page = { key: ++count, open: true, of: 'new', asked: what };
      // An open chat takes it itself (Chat.tsx).
      if (what.here) setPages((all) => (all.findLast((p) => p.open)?.of === 'chat' ? all : [...all, page]));
      else put(page);
    },
    [openChat, openWith, put],
  );
  const [first] = useState(asked);
  useEffect(() => {
    // After this drawing: the list is there before the chat comes over it.
    if (ours) void Promise.resolve().then(() => answer(parse(first)));
  }, [ours, first, answer]);
  useEffect(() => onNative('open', (json) => void answer(parse(json))), [answer]);

  const front = pages.findLast((p) => p.open);
  if (!ours) return <><BarWords of="messages" dark={!c.dark} /><NotYet /></>;
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BarWords of="messages" dark={!c.dark} />
      <Under covered={!!front}>
        <List behind={!!front} onOpen={openChat} onNew={() => put({ key: ++count, open: true, of: 'new' })} onSettings={() => Native.openSettings()} />
      </Under>
      {pages.map((p) => (
        <Slide key={p.key} open={p.open} onGone={() => gone(p.key)}>
          {p.of === 'new' ? <NewMessage active={p === front} onClose={() => close(p.key)} onOpen={(who) => void openWith(who, p.asked)} /> : <Chat thread={p.thread} who={p.who} text={p.text} picture={p.picture} active={p === front} onClose={() => close(p.key)} />}
        </Slide>
      ))}
    </View>
  );
}

/** MessagesActivity's screen ("Messages"). */
export function MessagesRoot(props: { asked?: string }) {
  const c = useColors();
  return (
    <SafeArea>
      <Frame color={c.page}>
        <ErrorBoundary safe="Your messages are safe.">
          <App {...props} />
        </ErrorBoundary>
      </Frame>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  first: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 14 },
  sign: { width: 108, height: 108, borderRadius: 32, backgroundColor: '#22C545', alignItems: 'center', justifyContent: 'center' },
  big: { fontSize: 32, fontWeight: '700' },
  note: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
  start: { height: 54, borderRadius: 27, backgroundColor: SEND, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
});
