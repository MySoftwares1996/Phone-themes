import React, {useEffect, useMemo, useState} from 'react';
import { Animated, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, Image as SvgImage, LinearGradient, Mask, Rect, Stop } from 'react-native-svg';
import { BarWords } from '../../design/BarWords';
import { SOFT_SCROLL } from '../../design/softScroll';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import {Text} from '../../design/systemFont';
import {ActionSheet, Confirm, Glass, GlassWord, Grad, IconBtn, Mesh, Picture, RoundBtn, SheetAction, TOP_BAR} from '../components/ui';
import {Icon, IconName} from '../components/Icon';
import {CallTypeIcon} from '../components/CallTypeIcon';
import {useFoot, useTopInset} from '../components/insets';
import {Tap} from '../components/Tap';
import {useData} from '../data';
import {useDial} from '../dialing';
import {Native, RecordingFile, front, quiet} from '../native';
import {P, ask} from '../permissions';
import {useNeedsDefault} from '../needsDefault';
import {toast} from '../toast';
import {ForcedTheme, POSTER, meshFor, useTheme} from '../theme';
import {ContactApp, ContactForm, MultiKey, displayNameOf, formatEventDate, initialsOf, typeName} from '../logic/contactForm';
import {formatNumber, isBlankNumber, sameNumber} from '../logic/dial';
import {formatDateTime, formatDuration, relativeTime} from '../logic/format';
import {describeNumber} from '../logic/number';
import {recordingMatches} from '../logic/recordings';
import {isMissed, typeLabel} from '../logic/recents';
import {ContactRoute, useContactUI} from './context';

type PageRoute = Extract<ContactRoute, {kind: 'contact'} | {kind: 'number'}>;

/** Calls shown at first, and how many each tap adds: hundreds drawn at once froze the page. */
const FEW = 6;
const MORE = 50;

const KIND_ICON: IconName[] = ['messageFill', 'phoneFill', 'videoFill'];

/** A contact (or an unknown number): their picture, or their own colours, over the whole page, and everything about them on clear glass. */
export function ContactPage(props: {route: PageRoute; onBack: () => void}) {
  return (
    <ForcedTheme.Provider value={POSTER}>
      <PosterPage {...props} />
    </ForcedTheme.Provider>
  );
}

function PosterPage({route, onBack}: {route: PageRoute; onBack: () => void}) {
  const t = useTheme();
  const {width, height} = useWindowDimensions();
  const ui = useContactUI();
  const {recents, contacts, reload} = useData();
  const {call} = useDial();
  const needs = useNeedsDefault();
  const contactId = route.kind === 'contact' ? route.contactId : null;
  const top = useTopInset();
  const foot = useFoot();
  const [form, setForm] = useState<ContactForm | null>(null);
  const [apps, setApps] = useState<ContactApp[]>([]);
  const [recs, setRecs] = useState<RecordingFile[]>([]);
  const [rows, setRows] = useState(FEW);
  const [numberMenu, setNumberMenu] = useState<string | null>(null);
  const [chooseCall, setChooseCall] = useState<'call' | 'sms' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);

  // Reload whenever the address book changes (after editing, starring, or a sync).
  useEffect(() => {
    if (contactId == null) return;
    let alive = true;
    Native.contactFull(contactId)
      .then(v => {
        if (!alive) return;
        if (v) setForm(v);
        else onBack(); // deleted
      })
      .catch(quiet);
    Native.contactApps(contactId).then(a => alive && setApps(a)).catch(quiet);
    return () => {
      alive = false;
    };
    // onBack is stable for the page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contactId, contacts]);
  useEffect(() => {
    Native.recordings().then(setRecs).catch(quiet);
  }, []);

  const numbers = useMemo(
    () => (route.kind === 'number' ? (isBlankNumber(route.number) ? [] : [route.number]) : form?.phones.map(p => p.value) ?? []),
    [route, form],
  );
  const name =
    route.kind === 'number'
      ? route.name ?? (isBlankNumber(route.number) ? 'Private number' : formatNumber(route.number))
      : form
        ? form.displayName || displayNameOf(form.name) || (numbers[0] ? formatNumber(numbers[0]) : '')
        : '';
  const known = route.kind === 'contact' || !!route.name;
  const history = useMemo(() => recents.filter(r => numbers.some(n => sameNumber(n, r.number))), [recents, numbers]);
  const myRecs = useMemo(() => recs.filter(f => numbers.some(n => recordingMatches(f.name, n, known ? name : null))), [recs, numbers, name, known]);
  const talk = history.reduce((a, h) => a + h.durationSec, 0);
  const first = numbers[0];
  const region = first ? describeNumber(first) : null;
  const subtitle =
    route.kind === 'contact'
      ? [form?.org?.title, form?.org?.company].filter(Boolean).join(' · ') || (region?.label ? `${region.flag} ${region.label}`.trim() : '')
      : region?.label
        ? `${region.flag} ${region.label}`.trim()
        : '';
  const video = apps.flatMap(a => a.actions).find(a => a.kind === 2);
  const email = form?.emails[0]?.value;
  const starred = !!form?.starred;

  const callOrPick = (kind: 'call' | 'sms') => {
    if (numbers.length > 1) setChooseCall(kind);
    else if (first) {
      if (kind === 'call') call(first);
      else Native.sendSms(first);
    }
  };
  const openAction = (a: {id: number; mime: string}, appName: string) =>
    Native.openContactAction(a.id, a.mime).then(ok => {
      if (!ok) toast(`Couldn't open ${appName}.`);
    });
  const share = () =>
    Native.shareText([name, ...numbers.map(formatNumber), ...(form?.emails.map(e => e.value) ?? [])].filter(Boolean).join('\n'));
  const toggleStar = async () => {
    if (contactId == null) return;
    const ok = ((await Native.hasPermission(P.WRITE_CONTACTS)) || (await ask(P.WRITE_CONTACTS))) && (await Native.setStarred(contactId, !starred));
    if (!ok) return toast('Allow contacts access to change favourites.');
    setForm(f => (f ? {...f, starred: !starred} : f));
    reload();
  };
  const block = () =>
    needs.run(async () => {
      let ok = true;
      for (const n of numbers) ok = (await Native.block(n)) && ok;
      toast(ok ? 'Blocked' : "Couldn't block every number.");
    });
  const remove = async () => {
    if (contactId == null) return;
    if (!((await Native.hasPermission(P.WRITE_CONTACTS)) || (await ask(P.WRITE_CONTACTS)))) return toast('Allow contacts access to delete contacts.');
    const ok = await Native.deleteContact(contactId).catch(() => false);
    toast(ok ? 'Contact deleted' : "Couldn't delete the contact.");
    if (ok) {
      reload();
      onBack();
    }
  };

  // The picture is a square as wide as the page; on a wide screen it stays a part of it.
  const posterH = Math.min(width, height * 0.46);
  const [scrollY] = useState(() => new Animated.Value(0));
  const [screen] = useState(() => front() ?? 'dialer');
  const gone = posterH - TOP_BAR - top - 40;
  const colors = meshFor(known ? name : null);
  const photo = form?.photoUri ?? null;
  const third: {icon: IconName; label: string; onPress: () => void} = video
    ? {icon: 'videoFill', label: 'Video', onPress: () => openAction(video, 'the video call')}
    : email
      ? {icon: 'mail', label: 'Mail', onPress: () => Native.openUrl(`mailto:${email}`)}
      : {icon: 'share', label: 'Share', onPress: share};
  const unknown = route.kind === 'number' && !!first && !route.name;

  return (
    <View style={{flex: 1, backgroundColor: '#1C1C1E'}}>
      <BarWords of={screen} />
      <Wall photo={photo} colors={colors} width={width} height={height} />
      {/* The picture goes up more slowly than the cards do, and fades. */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute', left: 0, top: 0, width, height: posterH,
          opacity: scrollY.interpolate({inputRange: [0, gone], outputRange: [1, 0], extrapolate: 'clamp'}),
          transform: [{translateY: scrollY.interpolate({inputRange: [0, posterH], outputRange: [0, -posterH * 0.45], extrapolateLeft: 'clamp'})}],
        }}>
        {photo ? (
          <FadedPhoto uri={photo} contactId={contactId} width={width} height={posterH} />
        ) : (
          <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: top}}>
            {known && initialsOf(name) ? (
              <Text accessible={false} style={{fontSize: posterH * 0.4, lineHeight: posterH * 0.5, fontWeight: '600', color: 'rgba(255,255,255,0.94)', letterSpacing: -2}}>{initialsOf(name)}</Text>
            ) : (
              <Icon name="person" size={posterH * 0.52} color="rgba(255,255,255,0.9)" />
            )}
          </View>
        )}
      </Animated.View>

      <Animated.ScrollView {...SOFT_SCROLL}
        contentContainerStyle={{paddingTop: posterH - 78, paddingBottom: 40 + foot}}
        scrollEventThrottle={16}
        onScroll={Animated.event([{nativeEvent: {contentOffset: {y: scrollY}}}], {useNativeDriver: true})}>
        <View style={{alignItems: 'center', paddingHorizontal: 20, minHeight: 78, justifyContent: 'flex-end'}}>
          <Text style={{color: '#fff', fontSize: 36, lineHeight: 44, fontWeight: '700', letterSpacing: -0.7, textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.3)', textShadowRadius: 12}} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header">
            {name}
          </Text>
          {subtitle ? <Text style={{color: 'rgba(255,255,255,0.85)', fontSize: 16, marginTop: 1}} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        <View style={{flexDirection: 'row', justifyContent: 'space-evenly', marginHorizontal: 12, marginTop: 18, marginBottom: 4}}>
          <RoundBtn icon="messageFill" label="Message" size={60} disabled={!first} onPress={() => callOrPick('sms')} />
          <RoundBtn icon="phoneFill" label="Call" size={60} disabled={!first} onPress={() => callOrPick('call')} />
          <RoundBtn icon={third.icon} label={third.label} size={60} onPress={third.onPress} />
          {route.kind === 'contact' ? (
            <RoundBtn icon={starred ? 'starFilled' : 'star'} label="Favourite" size={60} active={starred} activeTone="white" iconColor={starred ? '#F5A800' : '#fff'} onPress={toggleStar} />
          ) : (
            <RoundBtn icon="userPlus" label="Add" size={60} disabled={!first} onPress={() => first && ui.offerAdd(first)} />
          )}
        </View>

        {numbers.length > 0 ? (
          <Card>
            {(form && route.kind === 'contact' ? form.phones : numbers.map((n, i) => ({id: i, value: n, type: 2, label: null}))).map((p, i) => (
              <Line key={`${p.id}-${i}`} index={i} onPress={() => call(p.value)} onLongPress={() => setNumberMenu(p.value)}>
                <View style={{flex: 1}}>
                  <Text style={{color: t.sub, fontSize: 14}}>{route.kind === 'contact' ? typeName('phones', p.type, p.label) : describeNumber(p.value).label || 'Phone'}</Text>
                  <Text style={{color: t.text, fontSize: 18, fontVariant: ['tabular-nums']}}>{formatNumber(p.value)}</Text>
                </View>
                <MiniBtn icon="messageFill" label={`Message ${p.value}`} onPress={() => Native.sendSms(p.value)} />
                <MiniBtn icon="phoneFill" label={`Call ${p.value}`} onPress={() => call(p.value)} />
              </Line>
            ))}
          </Card>
        ) : null}

        <Card title="Calls">
          <View style={{flexDirection: 'row', paddingVertical: 15}}>
            <Stat value={String(history.length)} label={history.length === 1 ? 'call' : 'calls'} />
            <Stat value={talk > 0 ? formatDuration(talk) : '—'} label="talk time" />
            <Stat value={String(myRecs.length)} label={myRecs.length === 1 ? 'recording' : 'recordings'} />
          </View>
          {myRecs.slice(0, 5).map(f => (
            <Line key={f.name} index={1} onPress={() => Native.openRecording(f.name, false)} onLongPress={() => Native.openRecording(f.name, true)}>
              <View style={{width: 36, height: 36, borderRadius: 18, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center', marginRight: 12}}>
                <Icon name="play" size={16} color={t.text} />
              </View>
              <View style={{flex: 1}}>
                <Text style={{color: t.text, fontSize: 17}}>Call recording</Text>
                <Text style={{color: t.sub, fontSize: 14}}>{relativeTime(f.modified)}</Text>
              </View>
              <Waveform seed={f.name} />
            </Line>
          ))}
          {history.slice(0, rows).map(h => (
            <Line key={h.id} index={1}>
              <CallTypeIcon type={h.type} size={17} />
              <View style={{flex: 1, marginLeft: 12}}>
                <Text style={{color: isMissed(h.type) ? t.missed : t.text, fontSize: 17}}>{typeLabel(h.type)}</Text>
                <Text style={{color: t.sub, fontSize: 14}}>{formatDateTime(h.date)}</Text>
              </View>
              <Text style={{color: t.sub, fontSize: 15, fontVariant: ['tabular-nums']}}>{h.durationSec > 0 ? formatDuration(h.durationSec) : '—'}</Text>
            </Line>
          ))}
          {history.length > FEW ? (
            <Line index={1} onPress={() => setRows(n => (n >= history.length ? FEW : n + MORE))}>
              <Text style={{color: t.text, fontSize: 17, fontWeight: '500'}}>{rows >= history.length ? 'Show less' : history.length - rows > MORE ? `Show ${MORE} more of ${history.length} calls` : `Show all ${history.length} calls`}</Text>
            </Line>
          ) : null}
        </Card>

        {apps.map(app => (
          <View key={app.pkg}>
            <View style={{flexDirection: 'row', alignItems: 'center', marginHorizontal: 36, marginTop: 18, marginBottom: 8}}>
              {app.icon ? <Image source={{uri: app.icon}} style={{width: 24, height: 24, borderRadius: 6}} /> : <Icon name="sparkle" size={20} color={t.sub} />}
              <Text style={{color: t.text, fontSize: 15.5, fontWeight: '600', marginLeft: 9}}>{app.name}</Text>
            </View>
            <Glass radius={26} style={{marginHorizontal: 16}}>
              {app.actions.map((a, i) => (
                <Line key={a.id} index={i} onPress={() => openAction(a, app.name)}>
                  <Text style={{flex: 1, color: t.text, fontSize: 17}} numberOfLines={2}>{a.label}</Text>
                  <Icon name={KIND_ICON[a.kind] ?? 'chevron'} size={20} color={t.text} />
                </Line>
              ))}
            </Glass>
          </View>
        ))}

        {form ? (
          <>
            <Details form={form} k="emails" title="Email" onPress={v => Native.openUrl(`mailto:${v}`)} />
            <Details form={form} k="addresses" title="Address" onPress={v => Native.openUrl(`geo:0,0?q=${encodeURIComponent(v)}`)} />
            <Details form={form} k="websites" title="Website" onPress={v => Native.openUrl(/^[a-z]+:\/\//i.test(v) ? v : `https://${v}`)} />
            <Details form={form} k="events" title="Dates" format={formatEventDate} />
            <Details form={form} k="relations" title="Related" />
            {form.nickname?.value ? (
              <Card title="Nickname">
                <Line index={0}><Text style={{color: t.text, fontSize: 17}}>{form.nickname.value}</Text></Line>
              </Card>
            ) : null}
            {form.note?.value ? (
              <Card title="Notes">
                <Line index={0}><Text style={{color: t.text, fontSize: 16.5, lineHeight: 23}}>{form.note.value}</Text></Line>
              </Card>
            ) : null}
          </>
        ) : null}

        {form && form.sources.length > 0 ? (
          <Card title="Saved In">
            {form.sources.map((s, i) => (
              <Line key={`${s.label}${s.name}${i}`} index={i}>
                <View style={{flex: 1}}>
                  <Text style={{color: t.text, fontSize: 17}}>{s.label}</Text>
                  {s.name ? <Text style={{color: t.sub, fontSize: 14}} numberOfLines={1}>{s.name}</Text> : null}
                </View>
              </Line>
            ))}
          </Card>
        ) : null}

        <Card>
          {unknown ? <ActionLine index={0} label="Create New Contact" icon="userPlus" onPress={() => ui.newContact(first)} /> : null}
          {unknown ? (
            <ActionLine index={1} label="Add to Existing Contact" icon="personCircle" onPress={() => ui.pickContact('Add to Contact', p => ui.editContact(p.contactId, first))} />
          ) : null}
          {route.kind === 'contact' ? <ActionLine index={0} label="Share Contact" icon="share" onPress={share} /> : null}
          {first ? <ActionLine index={unknown || route.kind === 'contact' ? 1 : 0} label="Copy Number" icon="copy" onPress={() => Native.copyText(first).then(() => toast('Number copied'))} /> : null}
        </Card>
        <Card>
          {first ? <ActionLine index={0} label="Block Caller" icon="block" red onPress={() => setConfirmBlock(true)} /> : null}
          {route.kind === 'contact' ? <ActionLine index={first ? 1 : 0} label="Delete Contact" icon="trashFill" red onPress={() => setConfirmDelete(true)} /> : null}
        </Card>
      </Animated.ScrollView>

      {/* Once the picture has gone, the cards end under the buttons: the wall is there again, over them, with the name on it. */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: top + TOP_BAR, overflow: 'hidden',
          opacity: scrollY.interpolate({inputRange: [gone, gone + 36], outputRange: [0, 1], extrapolate: 'clamp'}),
        }}>
        <Wall photo={photo} colors={colors} width={width} height={height} />
        <View style={{position: 'absolute', left: 80, right: 80, top, height: TOP_BAR, alignItems: 'center', justifyContent: 'center'}}>
          <Text numberOfLines={1} style={{color: '#fff', fontSize: 17, fontWeight: '600'}}>{name}</Text>
        </View>
      </Animated.View>
      <View pointerEvents="box-none" style={{position: 'absolute', top, left: 16, right: 16, height: TOP_BAR, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
        <IconBtn glass icon="back" label="Back" onPress={onBack} />
        {route.kind === 'contact' ? <GlassWord label="Edit" read="Edit contact" onPress={() => ui.editContact(route.contactId)} /> : null}
      </View>

      <ActionSheet
        visible={chooseCall !== null}
        onClose={() => setChooseCall(null)}
        title={chooseCall === 'sms' ? 'Message' : 'Call'}
        actions={(form?.phones ?? []).map<SheetAction>(p => ({
          label: `${typeName('phones', p.type, p.label)}  ${formatNumber(p.value)}`,
          onPress: () => (chooseCall === 'sms' ? Native.sendSms(p.value) : call(p.value)),
        }))}
      />
      <ActionSheet
        visible={numberMenu !== null}
        onClose={() => setNumberMenu(null)}
        title={numberMenu ? formatNumber(numberMenu) : undefined}
        actions={
          numberMenu
            ? [
                {label: 'Call', icon: 'phoneFill', onPress: () => call(numberMenu)},
                {label: 'Send Message', icon: 'messageFill', onPress: () => Native.sendSms(numberMenu)},
                {label: 'Copy Number', icon: 'copy', onPress: () => Native.copyText(numberMenu).then(() => toast('Number copied'))},
              ]
            : []
        }
      />
      <Confirm
        visible={confirmBlock}
        title={`Block ${name}?`}
        message="You won't get calls from this caller. Blocked numbers are shared with other phone apps."
        confirm="Block"
        destructive
        onCancel={() => setConfirmBlock(false)}
        onConfirm={block}
      />
      <Confirm
        visible={confirmDelete}
        title="Delete contact?"
        message={`${name} will be removed from this phone and the accounts it syncs with.`}
        confirm="Delete"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={remove}
      />
      {needs.dialog}
    </View>
  );
}

/** What the whole page stands on: the picture, blurred until only its colours are left, or the person's own colours; darker towards the foot. */
const Wall = React.memo(function Wall({photo, colors, width, height}: {photo: string | null; colors: string[]; width: number; height: number}) {
  return (
    <View pointerEvents="none" style={{position: 'absolute', left: 0, top: 0, width, height, backgroundColor: colors[4]}}>
      {photo ? <Picture uri={photo} blurRadius={40} style={StyleSheet.absoluteFill} /> : <Mesh colors={colors} w={width} h={height} />}
      <Grad from={photo ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.1)'} mid="rgba(0,0,0,0.42)" to="rgba(0,0,0,0.56)" />
    </View>
  );
});

/** The picture itself, which fades into the page at its foot. */
const FadedPhoto = React.memo(function FadedPhoto({uri, contactId, width, height}: {uri: string; contactId: number | null; width: number; height: number}) {
  const full = contactId ? `content://com.android.contacts/contacts/${contactId}/display_photo` : null;
  return (
    <Svg width={width} height={height}>
      <Defs>
        {/* White is seen, black is not. In greys and not in white with less and less of it: on Android the brightness alone counts. */}
        <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0.5" stopColor="#FFFFFF" />
          <Stop offset="0.78" stopColor="#808080" />
          <Stop offset="1" stopColor="#000000" />
        </LinearGradient>
        <Mask id="end" x="0" y="0" width={width} height={height} maskUnits="userSpaceOnUse">
          <Rect width={width} height={height} fill="url(#fade)" />
        </Mask>
      </Defs>
      <SvgImage href={{uri}} width={width} height={height} preserveAspectRatio="xMidYMid slice" mask="url(#end)" />
      {/* Read in full: the address book gives its list only a small one. */}
      {full ? <SvgImage href={{uri: full}} width={width} height={height} preserveAspectRatio="xMidYMid slice" mask="url(#end)" /> : <></>}
    </Svg>
  );
});

function Card({title, children}: {title?: string; children: React.ReactNode}) {
  const t = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  if (rows.length === 0) return null;
  return (
    <View style={{marginHorizontal: 16, marginTop: 16}}>
      {title ? <Text style={{color: t.text, fontSize: 15.5, fontWeight: '600', marginLeft: 20, marginBottom: 7}}>{title}</Text> : null}
      <Glass radius={26}>{rows}</Glass>
    </View>
  );
}

/** A row in a card; every row but the first gets a hairline above it. */
function Line({children, index, onPress, onLongPress}: {children: React.ReactNode; index: number; onPress?: () => void; onLongPress?: () => void}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={380}
      disabled={!onPress && !onLongPress}
      style={({pressed}) => ({
        flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingLeft: 20, paddingRight: 16, paddingVertical: 10, backgroundColor: pressed ? t.fill : 'transparent',
      })}>
      {index > 0 ? <View style={{position: 'absolute', left: 20, right: 20, top: 0, height: StyleSheet.hairlineWidth, backgroundColor: t.line}} /> : null}
      {children}
    </Pressable>
  );
}

function ActionLine({label, icon, onPress, red, index}: {label: string; icon: IconName; onPress: () => void; red?: boolean; index: number}) {
  const t = useTheme();
  return (
    <Line index={index} onPress={onPress}>
      <Text style={{flex: 1, color: red ? t.red : t.text, fontSize: 17}}>{label}</Text>
      <Icon name={icon} size={20} color={red ? t.red : t.text} />
    </Line>
  );
}

function MiniBtn({icon, label, onPress}: {icon: IconName; label: string; onPress: () => void}) {
  const t = useTheme();
  return (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={label} scaleTo={0.88} hitSlop={4} style={{marginLeft: 8}}>
      <View style={{width: 40, height: 40, borderRadius: 20, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center'}}>
        <Icon name={icon} size={19} color={t.text} />
      </View>
    </Tap>
  );
}

function Stat({value, label}: {value: string; label: string}) {
  const t = useTheme();
  return (
    <View style={{flex: 1, alignItems: 'center'}}>
      <Text style={{color: t.text, fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums']}} numberOfLines={1}>{value}</Text>
      <Text style={{color: t.sub, fontSize: 14, marginTop: 1}}>{label}</Text>
    </View>
  );
}

/** Decorative bars for a recording row (the same file always draws the same shape). */
function Waveform({seed}: {seed: string}) {
  const t = useTheme();
  let h = 7;
  const bars = Array.from({length: 18}, (_, i) => {
    h = (h * 31 + seed.charCodeAt(i % seed.length)) % 997;
    return 5 + (h % 17);
  });
  return (
    <View style={{flexDirection: 'row', alignItems: 'center', height: 24, marginLeft: 8}}>
      {bars.map((b, i) => (
        <View key={i} style={{width: 2.5, height: b, borderRadius: 2, backgroundColor: t.text, opacity: 0.6, marginLeft: 2}} />
      ))}
    </View>
  );
}

function Details({form, k, title, onPress, format}: {form: ContactForm; k: MultiKey; title: string; onPress?: (v: string) => void; format?: (v: string) => string}) {
  const t = useTheme();
  const items = form[k];
  if (items.length === 0) return null;
  return (
    <Card title={title}>
      {items.map((it, i) => (
        <Line key={it.id} index={i} onPress={onPress ? () => onPress(it.value) : undefined}>
          <View style={{flex: 1}}>
            <Text style={{color: t.sub, fontSize: 14}}>{typeName(k, it.type, it.label)}</Text>
            <Text style={{color: t.text, fontSize: 17}}>{format ? format(it.value) : it.value}</Text>
          </View>
        </Line>
      ))}
    </Card>
  );
}
