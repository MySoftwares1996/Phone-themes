import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, FlatList, Image, Linking, PermissionsAndroid, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { feel } from '../design/feel';
import { SoftPressable } from '../design/SoftPressable';
import { Text, TextInput } from '../design/systemFont';
import { hasDialer, Native as Phone } from '../dialer/native';
import { toast } from '../dialer/toast';
import { launchIntent } from '../launch';
import { noted } from '../support/errorLog';
import { Bubble } from './Bubble';
import { HEARTS, Hold, Planned } from './Layers';
import { dayTime, isNumber, linesOf, nameOf, showFor, smsCount, titleOf, type Line } from './logic';
import { Native, onBack, onNative, parseAsked, type File, type Message, type Plan, type Who } from './native';
import { Come, Face, Glass, Icon, Menu, Over, type Choice, type IconName } from './parts';
import { isLarge, LargeShow, SHOWS, type Show } from './Shows';
import { kept, now as state, pinnedOf, readChats, removeChats, setDraft, setHeart, togglePin, toggleQuiet, useMessages, watch } from './store';
import { SEND, useColors } from './theme';
import { When } from './When';

const PAGE = 60;
const NONE: Line[] = [];

type Layer =
  | { of: 'hold'; line: Line; y: number }
  | { of: 'plus' | 'shows' | 'info' }
  | { of: 'when'; line?: Line }
  | { of: 'picture'; file: File }
  | { of: 'plan'; plan: Plan };

const PLUS: { key: 'camera' | 'photos' | 'place' | 'later' | 'sim'; icon: IconName; label: string; tint: string }[] = [
  { key: 'camera', icon: 'camera', label: 'Camera', tint: '#8E8E93' },
  { key: 'photos', icon: 'images', label: 'Photos', tint: '#FF2D55' },
  { key: 'place', icon: 'location', label: 'My place', tint: '#34C759' },
  { key: 'later', icon: 'time', label: 'Send later', tint: '#0A7CFF' },
  { key: 'sim', icon: 'hardware-chip', label: 'SIM', tint: '#5E5CE6' },
];

const failed = (e: unknown) => Alert.alert('Not sent', (e as Error)?.message || 'The phone did not take the message.');

/** What is in a chat, read before its page comes. */
export type Ahead = { list: Message[]; planned: Plan[] };
/** A page is not kept waiting for longer than this: then it reads by itself. */
const AHEAD_MS = 160;
export async function readAhead(thread: number): Promise<Ahead | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => (timer = setTimeout(() => done(null), AHEAD_MS)));
  const read = Promise.all([Native.messages(thread, 0, PAGE), Native.planned(thread)]).then(([list, planned]) => ({ list, planned }), () => null);
  const first = await Promise.race([read, late]);
  clearTimeout(timer);
  return first;
}

const minute = (at: number) => Math.floor(at / 60_000);

/** One chat: what was written, and the field to write in. */
export function Chat({ thread, who, ahead, text: given, picture: added, active, onClose }: { thread: number; who: Who[]; ahead: Ahead | null; text?: string; picture?: string; active: boolean; onClose: () => void }) {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  const { hearts, quiet, pins, chats, sim: usualSim, delivered } = useMessages();
  const [messages, setMessages] = useState<Message[] | null>(ahead?.list ?? null);
  const [plans, setPlans] = useState<Plan[]>(ahead?.planned ?? []);
  const [text, setText] = useState(() => given ?? state().drafts[thread] ?? '');
  const [picture, setPicture] = useState<string | null>(added ?? null);
  const [later, setLater] = useState<number | null>(null);
  const [layer, setLayer] = useState<Layer | null>(null);
  const [large, setLarge] = useState<'balloons' | 'confetti' | null>(null);
  const [answers, setAnswers] = useState<Line | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const sims = useMemo(() => Native.sims(), []);
  const [sim, setSim] = useState(() => (sims.list.some((s) => s.sub === usualSim) ? usualSim : sims.usual));
  const [opened] = useState(() => Date.now());
  const wanted = useRef(PAGE);
  const all = useRef(!!ahead && ahead.list.length < PAGE);
  /** The show each new message comes with, by its id. */
  const [shows, setShows] = useState<Record<string, Show>>({});
  const next = useRef<Show | null>(null);
  const seen = useRef<Set<string> | null>(ahead && new Set(ahead.list.map((m) => m.id)));

  const load = useCallback(async () => {
    try {
      const [list, planned] = await Promise.all([Native.messages(thread, 0, wanted.current), Native.planned(thread)]);
      all.current = list.length < wanted.current;
      const fresh = seen.current ? list.filter((m) => !seen.current!.has(m.id) && m.at > opened - 1000) : [];
      seen.current = new Set([...(seen.current ?? []), ...list.map((m) => m.id)]);
      const mine = fresh.find((m) => m.mine);
      if (mine && next.current) {
        const show = next.current;
        next.current = null;
        setShows((was) => ({ ...was, [mine.id]: show }));
        if (isLarge(show)) setLarge(show as 'balloons');
      }
      const theirs = fresh.find((m) => !m.mine);
      if (theirs) setLarge((was) => showFor(theirs.text) ?? was);
      // What is the same stays the same: nothing is drawn anew, least of all while the page is still on its way in.
      setNow((was) => (minute(was) === minute(Date.now()) ? was : Date.now()));
      setMessages((was) => kept(was, list));
      setPlans((was) => kept(was, planned));
    } catch (e) {
      noted('Messages: chat')(e);
      setMessages((was) => was ?? []);
    }
  }, [thread, opened]);

  useEffect(() => {
    void load();
    return watch(() => void load());
  }, [load]);

  // On show, what comes is read at once and brings no notification.
  useEffect(() => {
    if (!active) return;
    Native.showing(thread);
    const read = () => AppState.currentState !== 'background' && void readChats([thread]);
    read();
    const stop = watch(read);
    return () => {
      stop();
      Native.showing(0);
    };
  }, [active, thread]);

  // A screenshot that was tapped on the theme's own keyboard, for this chat.
  useEffect(() => {
    if (!active) return;
    return onNative('open', (json) => {
      const what = parseAsked(json);
      if (what?.here && what.picture) setPicture(what.picture);
    });
  }, [active]);

  const draft = useRef(text);
  useEffect(() => {
    draft.current = text;
  }, [text]);
  useEffect(() => () => setDraft(thread, draft.current), [thread]);

  const layerOpen = !!layer;
  useEffect(() => {
    if (!active) return;
    const sub = onBack(() => {
      if (layerOpen) setLayer(null);
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [active, layerOpen, onClose]);

  const lines = useMemo(() => (messages ? linesOf(messages) : NONE), [messages]);
  const newestMine = lines.find((l) => l.mine)?.id;
  const group = who.length > 1;
  // A group that came as picture messages is answered as one; else each gets an SMS of their own.
  const together = group && lines.some((l) => !l.mine && l.id[0] === 'm');
  const canAnswer = who.length > 0 && who.every((w) => isNumber(w.number));
  const pinned = pinnedOf(chats ?? [], pins).some((p) => p.id === thread);
  const others = (chats ?? []).reduce((n, x) => n + (x.id !== thread && x.unread > 0 ? 1 : 0), 0);
  const simName = (sub: number) => (sims.list.length > 1 ? (sims.list.find((s) => s.sub === sub) ? `SIM ${sims.list.find((s) => s.sub === sub)!.slot}` : '') : '');

  const send = async (show: Show | null = null) => {
    const words = (answers ? `“${answers.text.replace(/\s+/g, ' ').slice(0, 60)}”\n` : '') + text.trim();
    if (!text.trim() && !picture) return;
    const what = { to: who.map((w) => w.number), text: words, picture: picture ?? undefined, sub: sim, together };
    const had = { text, picture, answers, later };
    setText('');
    setPicture(null);
    setAnswers(null);
    setLater(null);
    feel('tap');
    try {
      if (later) await Native.plan({ kind: 'send', at: later, thread, ...what });
      else {
        next.current = show;
        await Native.send(what);
      }
      await load();
    } catch (e) {
      next.current = null;
      setText(had.text);
      setPicture(had.picture);
      setAnswers(had.answers);
      setLater(had.later);
      failed(e);
      void load();
    }
  };

  const again = useCallback(
    (line: Line) => {
      const run = line.state === 'waits' ? Native.fetch(line.id) : Promise.all(line.all.map((id) => Native.again(id)));
      if (line.state === 'waits') toast('Getting the picture…');
      run.then(load, failed);
    },
    [load],
  );
  const heart = useCallback((line: Line) => {
    feel('tap');
    setHeart(line.id, HEARTS[0]);
  }, []);
  const hold = useCallback((line: Line, y: number) => setLayer({ of: 'hold', line, y }), []);
  const openPicture = useCallback((file: File) => setLayer({ of: 'picture', file }), []);

  const place = async () => {
    const P = PermissionsAndroid.PERMISSIONS;
    const r = await PermissionsAndroid.requestMultiple([P.ACCESS_FINE_LOCATION, P.ACCESS_COARSE_LOCATION]);
    if (!Object.values(r).includes('granted')) return toast('Allow the location first');
    toast('Looking where you are…');
    const at = await Native.place().catch(() => null);
    if (at) setText((t) => `${t}${t && !t.endsWith(' ') ? ' ' : ''}I am here: https://maps.google.com/?q=${at}`);
    else toast('Your place was not found. Is location on?');
  };
  const plus = async (key: (typeof PLUS)[number]['key']) => {
    setLayer(null);
    if (key === 'camera' || key === 'photos') {
      const uri = await Native.picture(key).catch(() => null);
      if (uri) setPicture(uri);
    } else if (key === 'place') await place();
    else if (key === 'later') setLayer({ of: 'when' });
    else {
      const at = sims.list.findIndex((s) => s.sub === sim);
      const to = sims.list[(at + 1) % sims.list.length];
      setSim(to.sub);
      toast(`This chat sends with SIM ${to.slot}`);
    }
  };

  const remove = (line: Line) =>
    Alert.alert('Delete this message?', 'It goes from the phone for good.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void Native.remove(line.all).then(load, noted('Messages: delete')) },
    ]);
  const drop = async (plan: Plan, run?: () => Promise<unknown>) => {
    setLayer(null);
    try {
      await Native.dropPlan(plan.id);
      await run?.();
    } catch (e) {
      failed(e);
    }
    void load();
  };

  const number = who[0]?.number ?? '';
  const infoItems = (): Choice[] => {
    const then = (run: () => void) => () => {
      setLayer(null);
      run();
    };
    return [
      { icon: pinned ? 'bookmark' : 'bookmark-outline', label: pinned ? 'Take off the top' : 'Keep on top', onPress: then(() => togglePin(thread)) },
      { icon: quiet.includes(thread) ? 'notifications-outline' : 'notifications-off-outline', label: quiet.includes(thread) ? 'With a sound again' : 'Quiet', onPress: then(() => toggleQuiet(thread)) },
      ...(!group && !who[0]?.name && isNumber(number) ? [{ icon: 'person-add-outline' as const, label: 'Save the number', onPress: then(() => void launchIntent('com.android.contacts.action.SHOW_OR_CREATE_CONTACT', { data: `tel:${number}` }).catch(() => toast('No contacts app'))) }] : []),
      ...(!group && hasDialer ? [{ icon: 'ban-outline' as const, label: 'Block', onPress: then(() => Alert.alert(`Block ${nameOf(who[0])}?`, 'No more calls and messages from this number.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Block', style: 'destructive', onPress: () => void Phone.block(number).then((ok) => toast(ok ? 'Blocked' : 'The phone did not block it')) }])) }] : []),
      {
        icon: 'trash-outline', label: 'Delete chat', red: true,
        onPress: then(() => Alert.alert('Delete this chat?', 'All its messages go from the phone for good.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { onClose(); void removeChats([thread]).catch(noted('Messages: delete')); } }])),
      },
    ];
  };

  const count = smsCount(text);
  const ready = !!text.trim() || !!picture;
  const head = top + 88;
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <FlatList
        inverted
        data={lines}
        keyExtractor={(l) => l.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={16}
        maxToRenderPerBatch={12}
        windowSize={9}
        removeClippedSubviews={false}
        maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 120 }}
        onEndReachedThreshold={1}
        onEndReached={() => {
          if (all.current || !messages) return;
          wanted.current += PAGE;
          void load();
        }}
        contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: head }}
        ListHeaderComponent={
          <View>
            {plans.map((p) => (
              <SoftPressable key={p.id} accessibilityRole="button" onPress={() => setLayer({ of: 'plan', plan: p })}>
                <Text style={[styles.goes, { color: c.dim }]}>{`Goes out ${dayTime(p.at, now)}`}</Text>
                <View style={[styles.wait, { borderColor: SEND }]}>
                  <Text style={{ fontSize: 17, lineHeight: 22, color: c.green }}>{p.text || 'Picture'}</Text>
                </View>
              </SoftPressable>
            ))}
          </View>
        }
        ListEmptyComponent={messages && !plans.length ? <Text style={{ textAlign: 'center', color: c.dim, fontSize: 15, marginTop: 30 }}>No messages yet</Text> : undefined}
        renderItem={({ item }) => (
          <Bubble
            line={item} heart={hearts[item.id]} fresh={item.at > opened - 1000} show={shows[item.id] ?? null} last={item.id === newestMine} delivered={delivered}
            sim={simName(item.sub)} from={group && !item.mine ? (who.find((w) => w.number === item.from)?.name ?? item.from) : null} now={now}
            onHold={hold} onHeart={heart} onAgain={again} onPicture={openPicture}
          />
        )}
      />

      <LinearGradient pointerEvents="none" colors={[c.page, c.page, c.clear]} locations={[0, 0.72, 1]} style={[styles.fade, { height: head + 12 }]} />
      <View pointerEvents="box-none" style={[styles.top, { top: top + 4 }]}>
        <Glass icon="chevron-back" label={others ? `Back, ${others} with new messages` : 'Back'} words={others ? String(others) : undefined} color={others ? c.blue : undefined} onPress={onClose} style={others ? { paddingHorizontal: 11, paddingRight: 15, gap: 2 } : undefined} />
        <SoftPressable accessibilityRole="button" accessibilityLabel={`${titleOf(who)}. More`} onPress={() => setLayer({ of: 'info' })} style={styles.who}>
          <Face who={who} size={50} />
          <View style={[styles.name, { backgroundColor: c.glass, boxShadow: c.rim }]}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontSize: 14, fontWeight: '600', color: c.ink, maxWidth: 170 }}>{titleOf(who)}</Text>
            {quiet.includes(thread) && <Icon name="notifications-off" size={12} color={c.dim} />}
          </View>
        </SoftPressable>
        {!group && isNumber(number) ? <Glass icon="call-outline" label={`Call ${titleOf(who)}`} onPress={() => void Linking.openURL(`tel:${number}`).catch(() => toast('No phone app'))} /> : <View style={{ width: 46 }} />}
      </View>

      {canAnswer ? (
        <View style={styles.foot}>
          {answers && (
            <Come from={14}>
              <View style={[styles.strip, { backgroundColor: c.bubble, boxShadow: c.lift }]}>
                <Icon name="arrow-undo" size={18} color={c.blue} />
                <Text numberOfLines={1} style={{ flex: 1, color: c.dim, fontSize: 14.5 }}>{answers.text}</Text>
                <SoftPressable accessibilityRole="button" accessibilityLabel="Not as an answer" onPress={() => setAnswers(null)}><Icon name="close" size={20} color={c.dim} /></SoftPressable>
              </View>
            </Come>
          )}
          {later && (
            <Come from={14}>
              <SoftPressable accessibilityRole="button" onPress={() => setLayer({ of: 'when' })} style={[styles.strip, { backgroundColor: c.bubble, boxShadow: c.lift, minHeight: 52 }]}>
                <Icon name="time" size={22} color={c.blue} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14.5, fontWeight: '600', color: c.ink }}>Send later</Text>
                  <Text style={{ fontSize: 14, color: c.dim }}>{dayTime(later, now)}</Text>
                </View>
                <SoftPressable accessibilityRole="button" accessibilityLabel="Send now instead" onPress={() => setLater(null)}><Icon name="close" size={22} color={c.dim} /></SoftPressable>
              </SoftPressable>
            </Come>
          )}
          {picture && (
            <Come from={14} style={{ alignSelf: 'flex-start', marginLeft: 53 }}>
              <Image accessibilityLabel="The picture that goes along" source={{ uri: picture }} style={styles.added} />
              <SoftPressable accessibilityRole="button" accessibilityLabel="Without the picture" onPress={() => setPicture(null)} style={styles.off}><Icon name="close" size={16} color="#fff" /></SoftPressable>
            </Come>
          )}
          <View style={styles.line}>
            <Glass icon="add" label="More to send" size={44} onPress={() => setLayer({ of: 'plus' })} />
            <View style={[styles.field, { backgroundColor: c.card, boxShadow: c.lift }]}>
              <TextInput
                accessibilityLabel="Message" value={text} onChangeText={setText} multiline placeholder={sims.list.length > 1 ? `Text Message · ${simName(sim)}` : 'Text Message'} placeholderTextColor={c.dim}
                selectionColor={c.blue} cursorColor={c.blue} style={[styles.input, { color: c.ink }]}
              />
              {ready ? (
                <Come from={0} scale={0.3}>
                  <SoftPressable accessibilityRole="button" accessibilityLabel={later ? 'Send later' : 'Send'} accessibilityHint="Hold to send with an effect" onPress={() => void send()} onLongPress={() => { feel('hold'); if (!later) setLayer({ of: 'shows' }); }} delayLongPress={320} style={styles.go}>
                    <Icon name={later ? 'time' : 'arrow-up'} size={22} color="#fff" />
                  </SoftPressable>
                </Come>
              ) : (
                <SoftPressable accessibilityRole="button" accessibilityLabel="Speak" onPress={() => void Native.speak().then((said) => said && setText(said), () => {})} style={[styles.go, { backgroundColor: 'transparent' }]}>
                  <Icon name="mic-outline" size={23} color={c.dim} />
                </SoftPressable>
              )}
            </View>
          </View>
          {count > 1 && <Text style={{ alignSelf: 'flex-end', marginRight: 12, fontSize: 12, color: c.dim }}>{`${count} SMS`}</Text>}
        </View>
      ) : (
        <Text style={[styles.mute, { color: c.dim }]}>This sender takes no answers</Text>
      )}

      {layer?.of === 'hold' && (
        <Hold
          line={layer.line} y={layer.y} top={top} heart={hearts[layer.line.id]} onClose={() => setLayer(null)}
          onAnswer={canAnswer ? () => { setAnswers(layer.line); setLayer(null); } : undefined}
          onRemind={() => setLayer({ of: 'when', line: layer.line })}
          onDelete={() => { setLayer(null); remove(layer.line); }}
        />
      )}

      {layer?.of === 'plus' && (
        <Over onClose={() => setLayer(null)}>
          <View pointerEvents="box-none" style={styles.plus}>
            {PLUS.filter((p) => p.key !== 'sim' || sims.list.length > 1).map((p, i, list) => (
              <Come key={p.key} from={40} scale={0.7} delay={(list.length - i) * 30} origin="bottom left">
                <SoftPressable accessibilityRole="button" onPress={() => void plus(p.key)} style={styles.way}>
                  <View style={[styles.sign, { backgroundColor: p.tint }]}><Icon name={p.icon} size={24} color="#fff" /></View>
                  <Text style={{ fontSize: 21, fontWeight: '500', color: c.ink }}>{p.key === 'sim' ? `${simName(sim)}: change` : p.label}</Text>
                </SoftPressable>
              </Come>
            ))}
          </View>
        </Over>
      )}

      {layer?.of === 'shows' && (
        <Over onClose={() => setLayer(null)}>
          <Text style={{ textAlign: 'center', marginTop: top + 40, fontSize: 22, fontWeight: '600', color: c.ink }}>Send with</Text>
          <View pointerEvents="box-none" style={styles.shows}>
            {SHOWS.map((s, i) => (
              <Come key={s.key} from={0} scale={0.8} delay={i * 30} origin="right">
                <SoftPressable accessibilityRole="button" accessibilityLabel={`Send with ${s.label}`} onPress={() => { setLayer(null); void send(s.key); }} style={styles.show}>
                  <Text style={{ fontSize: 18, fontWeight: '600', color: c.ink }}>{s.label}</Text>
                  <View style={styles.dot}><Icon name="arrow-up" size={18} color="#fff" /></View>
                </SoftPressable>
              </Come>
            ))}
            <Text style={{ fontSize: 13, color: c.dim, marginTop: 6 }}>An SMS carries the words only: the effect shows here.</Text>
          </View>
        </Over>
      )}

      {layer?.of === 'info' && (
        <Over dim onClose={() => setLayer(null)}>
          <Come from={-16} scale={0.8} origin="top" style={{ position: 'absolute', top: top + 92, alignSelf: 'center', width: 270 }}>
            <View style={[styles.people, { backgroundColor: c.pop }]}>
              {who.map((w) => (
                <Text key={w.number} selectable style={{ textAlign: 'center', fontSize: 15.5, color: c.ink }}>{w.name ? `${w.name}  ${w.number}` : w.number}</Text>
              ))}
            </View>
            <Menu items={infoItems()} />
          </Come>
        </Over>
      )}

      {layer?.of === 'plan' && (
        <Planned
          onClose={() => setLayer(null)}
          onSend={() => void drop(layer.plan, () => Native.send(layer.plan))}
          onChange={() => { const p = layer.plan; void drop(p, async () => { setText(p.text); setPicture(p.picture ?? null); setLater(p.at > Date.now() ? p.at : null); }); }}
          onDelete={() => void drop(layer.plan)}
        />
      )}

      {layer?.of === 'when' && (
        <When
          title={layer.line ? 'Remind me' : 'Send later'}
          onClose={() => setLayer(null)}
          onChoose={(at) => {
            const line = layer.line;
            setLayer(null);
            feel('done');
            if (!line) return setLater(at);
            Native.plan({ kind: 'remind', at, thread, text: line.text || 'Picture', to: [], sub: -1, together: false }).then(() => toast(`You will hear of it ${dayTime(at, Date.now())}`), noted('Messages: remind'));
          }}
        />
      )}

      {layer?.of === 'picture' && (
        <View accessibilityViewIsModal style={styles.whole}>
          <SoftPressable accessibilityLabel="Close the picture" onPress={() => setLayer(null)} style={StyleSheet.absoluteFill}>
            <Image source={{ uri: layer.file.uri }} resizeMode="contain" style={StyleSheet.absoluteFill} />
          </SoftPressable>
          <Glass icon="close" label="Close" onPress={() => setLayer(null)} style={{ position: 'absolute', top: top + 6, right: 14 }} />
        </View>
      )}

      {large && <LargeShow show={large} onEnd={() => setLarge(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, top: 0 },
  top: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  who: { alignItems: 'center' },
  name: { marginTop: -8, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 14, flexDirection: 'row', gap: 4, alignItems: 'center' },
  foot: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10, gap: 8 },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 9 },
  field: { flex: 1, minHeight: 48, borderRadius: 26, flexDirection: 'row', alignItems: 'flex-end', paddingLeft: 16 },
  input: { flex: 1, fontSize: 17, maxHeight: 136, paddingTop: 12, paddingBottom: 12, paddingHorizontal: 0 },
  go: { width: 40, height: 36, borderRadius: 18, margin: 6, backgroundColor: SEND, alignItems: 'center', justifyContent: 'center' },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 22, paddingHorizontal: 14, minHeight: 42, marginLeft: 53 },
  added: { width: 92, height: 92, borderRadius: 18 },
  off: { position: 'absolute', right: -8, top: -8, width: 26, height: 26, borderRadius: 13, backgroundColor: '#636366', alignItems: 'center', justifyContent: 'center' },
  mute: { textAlign: 'center', fontSize: 14, paddingVertical: 16 },
  goes: { alignSelf: 'flex-end', fontSize: 12, fontWeight: '500', marginTop: 14, marginRight: 4, marginBottom: 3 },
  wait: { alignSelf: 'flex-end', maxWidth: '78%', borderWidth: 1.6, borderRadius: 21, paddingVertical: 8, paddingHorizontal: 13 },
  plus: { flex: 1, justifyContent: 'flex-end', gap: 8, paddingHorizontal: 26, paddingBottom: 78 },
  way: { flexDirection: 'row', alignItems: 'center', gap: 17, height: 56, alignSelf: 'flex-start', paddingRight: 30 },
  sign: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  shows: { flex: 1, justifyContent: 'flex-end', alignItems: 'flex-end', paddingHorizontal: 22, paddingBottom: 80 },
  show: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 54 },
  dot: { width: 32, height: 32, borderRadius: 16, backgroundColor: SEND, alignItems: 'center', justifyContent: 'center' },
  people: { borderRadius: 20, padding: 14, gap: 6, marginBottom: 8, boxShadow: '0px 6px 26px rgba(0,0,0,0.2)' },
  whole: { ...StyleSheet.absoluteFill, zIndex: 70, backgroundColor: '#000' },
});
