import React, {useEffect, useMemo, useRef, useState} from 'react';
import { Animated, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SOFT_SCROLL } from '../../design/softScroll';
import { SoftPressable as Pressable } from '../../design/SoftPressable';
import {Text} from '../../design/systemFont';
import {ActionSheet, Confirm, Glass, Grad, Poster, RoundBtn, SheetAction} from '../components/ui';
import {Icon, IconName} from '../components/Icon';
import {CallTypeIcon} from '../components/CallTypeIcon';
import {useTopInset} from '../components/insets';
import {Tap} from '../components/Tap';
import {useData} from '../data';
import {useDial} from '../dialing';
import {Native, RecordingFile, quiet} from '../native';
import {P, ask} from '../permissions';
import {useNeedsDefault} from '../needsDefault';
import {toast} from '../toast';
import {meshFor, useTheme} from '../theme';
import {ContactApp, ContactForm, MultiKey, displayNameOf, formatEventDate, typeName} from '../logic/contactForm';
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

const KIND_ICON: IconName[] = ['messageFill', 'phoneFill', 'video'];

/** A contact (or an unknown number) as a full-colour poster page, with everything about them below it. */
export function ContactPage({route, onBack}: {route: PageRoute; onBack: () => void}) {
  const t = useTheme();
  const {height} = useWindowDimensions();
  const ui = useContactUI();
  const {recents, contacts, reload} = useData();
  const {call} = useDial();
  const needs = useNeedsDefault();
  const contactId = route.kind === 'contact' ? route.contactId : null;
  const top = useTopInset();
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

  const posterH = Math.min(height * 0.5, 440);
  const scrollY = useRef(new Animated.Value(0)).current;
  const white = '#fff';
  const third: {icon: IconName; label: string; onPress: () => void} = video
    ? {icon: 'video', label: 'Video', onPress: () => openAction(video, 'the video call')}
    : email
      ? {icon: 'mail', label: 'Mail', onPress: () => Native.openUrl(`mailto:${email}`)}
      : {icon: 'share', label: 'Share', onPress: share};

  return (
    <View style={{flex: 1}}>
      <Animated.ScrollView {...SOFT_SCROLL}
        contentContainerStyle={{paddingBottom: 48}}
        scrollEventThrottle={16}
        onScroll={Animated.event([{nativeEvent: {contentOffset: {y: scrollY}}}], {useNativeDriver: true})}>
        <Poster colors={meshFor(known ? name : null)} style={{height: posterH, justifyContent: 'flex-end'}} shade={0.32}>
          {form?.photoUri ? (
            <>
              <Image source={{uri: form.photoUri}} style={StyleSheet.absoluteFill} resizeMode="cover" />
              <Grad from="rgba(0,0,0,0)" to="rgba(0,0,0,0.62)" />
            </>
          ) : (
            <Text accessible={false} style={{position: 'absolute', right: -10, top: posterH * 0.06, fontSize: posterH * 0.62, fontWeight: '900', color: 'rgba(255,255,255,0.16)'}}>
              {known ? name.trim().charAt(0).toUpperCase() : '#'}
            </Text>
          )}
          <View style={{paddingHorizontal: 22, paddingBottom: 18}}>
            <Text style={{color: white, fontSize: 40, fontWeight: '800', letterSpacing: -1, textShadowColor: 'rgba(0,0,0,0.25)', textShadowRadius: 8}} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>
              {name}
            </Text>
            {subtitle ? <Text style={{color: 'rgba(255,255,255,0.88)', fontSize: 15.5, marginTop: 4}} numberOfLines={1}>{subtitle}</Text> : null}
            <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 18}}>
              <RoundBtn icon="phoneFill" label="Call" tone="dark" size={58} captionColor={white} disabled={!first} onPress={() => callOrPick('call')} />
              <RoundBtn icon="messageFill" label="Message" tone="dark" size={58} captionColor={white} disabled={!first} onPress={() => callOrPick('sms')} />
              <RoundBtn icon={third.icon} label={third.label} tone="dark" size={58} captionColor={white} onPress={third.onPress} />
              {route.kind === 'contact' ? (
                <RoundBtn icon={starred ? 'starFilled' : 'star'} label={starred ? 'Favourite' : 'Add Fav'} tone="dark" size={58} captionColor={white} iconColor={starred ? t.star : white} onPress={toggleStar} />
              ) : (
                <RoundBtn icon="userPlus" label="Add" tone="dark" size={58} captionColor={white} disabled={!first} onPress={() => first && ui.offerAdd(first)} />
              )}
            </View>
          </View>
        </Poster>

        {numbers.length > 0 ? (
          <Card title="Phone">
            {(form && route.kind === 'contact' ? form.phones : numbers.map((n, i) => ({id: i, value: n, type: 2, label: null}))).map((p, i) => (
              <Line key={`${p.id}-${i}`} index={i} onPress={() => call(p.value)} onLongPress={() => setNumberMenu(p.value)}>
                <View style={{flex: 1}}>
                  <Text style={{color: t.primary, fontSize: 13.5, fontWeight: '600'}}>{route.kind === 'contact' ? typeName('phones', p.type, p.label) : describeNumber(p.value).label || 'Phone'}</Text>
                  <Text style={{color: t.text, fontSize: 18, marginTop: 1, fontVariant: ['tabular-nums']}}>{formatNumber(p.value)}</Text>
                </View>
                <MiniBtn icon="messageFill" label={`Message ${p.value}`} onPress={() => Native.sendSms(p.value)} />
                <MiniBtn icon="phoneFill" label={`Call ${p.value}`} onPress={() => call(p.value)} color={t.green} />
              </Line>
            ))}
          </Card>
        ) : null}

        {apps.map(app => (
          <View key={app.pkg}>
            <View style={{flexDirection: 'row', alignItems: 'center', marginHorizontal: 22, marginTop: 18, marginBottom: 8}}>
              {app.icon ? <Image source={{uri: app.icon}} style={{width: 24, height: 24, borderRadius: 6}} /> : <Icon name="sparkle" size={20} color={t.sub} />}
              <Text style={{color: t.text, fontSize: 15.5, fontWeight: '700', marginLeft: 9}}>{app.name}</Text>
            </View>
            <Glass radius={22} style={{marginHorizontal: 16}}>
              {app.actions.map((a, i) => (
                <Line key={a.id} index={i} onPress={() => openAction(a, app.name)}>
                  <Text style={{flex: 1, color: t.text, fontSize: 16.5}} numberOfLines={2}>{a.label}</Text>
                  <Icon name={KIND_ICON[a.kind] ?? 'chevron'} size={20} color={t.primary} />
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
                <Line index={0}><Text style={{color: t.text, fontSize: 16.5}}>{form.nickname.value}</Text></Line>
              </Card>
            ) : null}
            {form.note?.value ? (
              <Card title="Notes">
                <Line index={0}><Text style={{color: t.text, fontSize: 16, lineHeight: 22}}>{form.note.value}</Text></Line>
              </Card>
            ) : null}
          </>
        ) : null}

        <Card title="Activity">
          <View style={{flexDirection: 'row', paddingVertical: 14}}>
            <Stat value={String(history.length)} label={history.length === 1 ? 'call' : 'calls'} />
            <Stat value={talk > 0 ? formatDuration(talk) : '—'} label="talk time" />
            <Stat value={String(myRecs.length)} label={myRecs.length === 1 ? 'recording' : 'recordings'} />
          </View>
          {myRecs.slice(0, 5).map(f => (
            <Line key={f.name} index={1} onPress={() => Native.openRecording(f.name, false)} onLongPress={() => Native.openRecording(f.name, true)}>
              <Glass radius={18} style={{width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginRight: 12}}>
                <Icon name="play" size={16} color={t.primary} />
              </Glass>
              <View style={{flex: 1}}>
                <Text style={{color: t.text, fontSize: 16}}>Call recording</Text>
                <Text style={{color: t.sub, fontSize: 13}}>{relativeTime(f.modified)}</Text>
              </View>
              <Waveform seed={f.name} />
            </Line>
          ))}
          {history.slice(0, rows).map(h => (
            <Line key={h.id} index={1}>
              <CallTypeIcon type={h.type} size={18} />
              <View style={{flex: 1, marginLeft: 12}}>
                <Text style={{color: isMissed(h.type) ? t.missed : t.text, fontSize: 16}}>{typeLabel(h.type)}</Text>
                <Text style={{color: t.sub, fontSize: 13}}>{formatDateTime(h.date)}</Text>
              </View>
              <Text style={{color: t.sub, fontSize: 14, fontVariant: ['tabular-nums']}}>{h.durationSec > 0 ? formatDuration(h.durationSec) : '—'}</Text>
            </Line>
          ))}
          {history.length > FEW ? (
            <Line index={1} onPress={() => setRows(n => (n >= history.length ? FEW : n + MORE))}>
              <Text style={{color: t.primary, fontSize: 16}}>{rows >= history.length ? 'Show less' : history.length - rows > MORE ? `Show ${MORE} more of ${history.length} calls` : `Show all ${history.length} calls`}</Text>
            </Line>
          ) : null}
        </Card>

        {form && form.sources.length > 0 ? (
          <Card title="Saved in">
            {form.sources.map((s, i) => (
              <Line key={`${s.label}${s.name}${i}`} index={i}>
                <View style={{flex: 1}}>
                  <Text style={{color: t.text, fontSize: 16, fontWeight: '600'}}>{s.label}</Text>
                  {s.name ? <Text style={{color: t.sub, fontSize: 13}} numberOfLines={1}>{s.name}</Text> : null}
                </View>
              </Line>
            ))}
          </Card>
        ) : null}

        <Card>
          {route.kind === 'contact' ? <ActionLine index={0} label="Share Contact" icon="share" onPress={share} /> : null}
          {route.kind === 'number' && first && !route.name ? <ActionLine index={0} label="Create New Contact" icon="userPlus" onPress={() => ui.newContact(first)} /> : null}
          {route.kind === 'number' && first && !route.name ? (
            <ActionLine index={1} label="Add to Existing Contact" icon="user" onPress={() => ui.pickContact('Add to contact', p => ui.editContact(p.contactId, first))} />
          ) : null}
          {first ? <ActionLine index={1} label="Copy Number" icon="copy" onPress={() => Native.copyText(first).then(() => toast('Number copied'))} /> : null}
          {first ? <ActionLine index={1} label="Block Caller" icon="block" red onPress={() => setConfirmBlock(true)} /> : null}
          {route.kind === 'contact' ? <ActionLine index={1} label="Delete Contact" icon="trash" red onPress={() => setConfirmDelete(true)} /> : null}
        </Card>
      </Animated.ScrollView>

      {/* Once the poster has scrolled away, a plain bar with the name keeps Back and Edit readable. */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: top + 54, backgroundColor: t.bg, justifyContent: 'flex-end', paddingBottom: 14,
          borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line,
          opacity: scrollY.interpolate({inputRange: [posterH - 150, posterH - 90], outputRange: [0, 1], extrapolate: 'clamp'}),
        }}>
        <Text numberOfLines={1} style={{color: t.text, fontSize: 17, fontWeight: '700', textAlign: 'center', marginHorizontal: 84}}>{name}</Text>
      </Animated.View>

      {/* Back and Edit float over the poster. */}
      <View pointerEvents="box-none" style={{position: 'absolute', top: top + 6, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between'}}>
        <Tap onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" scaleTo={0.9}>
          <View style={{width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center'}}>
            <Icon name="back" size={22} color={white} strokeWidth={2.4} />
          </View>
        </Tap>
        {route.kind === 'contact' ? (
          <Tap onPress={() => ui.editContact(route.contactId)} accessibilityRole="button" accessibilityLabel="Edit contact" scaleTo={0.94}>
            <View style={{height: 42, borderRadius: 21, paddingHorizontal: 18, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center'}}>
              <Text style={{color: white, fontSize: 16, fontWeight: '600'}}>Edit</Text>
            </View>
          </Tap>
        ) : null}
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
                {label: 'Call', icon: 'phone', onPress: () => call(numberMenu)},
                {label: 'Send Message', icon: 'message', onPress: () => Native.sendSms(numberMenu)},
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

function Card({title, children}: {title?: string; children: React.ReactNode}) {
  const t = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  if (rows.length === 0) return null;
  return (
    <View style={{marginHorizontal: 16, marginTop: 16}}>
      {title ? <Text style={{color: t.sub, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, marginLeft: 6, marginBottom: 7}}>{title.toUpperCase()}</Text> : null}
      <Glass radius={22}>{rows}</Glass>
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
        flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 16, paddingVertical: 10,
        borderTopWidth: index > 0 ? StyleSheet.hairlineWidth : 0, borderColor: t.line, backgroundColor: pressed ? t.fill : 'transparent',
      })}>
      {children}
    </Pressable>
  );
}

function ActionLine({label, icon, onPress, red, index}: {label: string; icon: IconName; onPress: () => void; red?: boolean; index: number}) {
  const t = useTheme();
  return (
    <Line index={index} onPress={onPress}>
      <Text style={{flex: 1, color: red ? t.red : t.primary, fontSize: 16.5}}>{label}</Text>
      <Icon name={icon} size={19} color={red ? t.red : t.primary} />
    </Line>
  );
}

function MiniBtn({icon, label, onPress, color}: {icon: IconName; label: string; onPress: () => void; color?: string}) {
  const t = useTheme();
  return (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={label} scaleTo={0.88} hitSlop={4} style={{marginLeft: 8}}>
      <Glass radius={19} style={{width: 38, height: 38, alignItems: 'center', justifyContent: 'center'}}>
        <Icon name={icon} size={18} color={color ?? t.primary} />
      </Glass>
    </Tap>
  );
}

function Stat({value, label}: {value: string; label: string}) {
  const t = useTheme();
  return (
    <View style={{flex: 1, alignItems: 'center'}}>
      <Text style={{color: t.text, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums']}} numberOfLines={1}>{value}</Text>
      <Text style={{color: t.sub, fontSize: 13, marginTop: 2}}>{label}</Text>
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
        <View key={i} style={{width: 2.5, height: b, borderRadius: 2, backgroundColor: t.primary, opacity: 0.55, marginLeft: 2}} />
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
            <Text style={{color: t.primary, fontSize: 13.5, fontWeight: '600'}}>{typeName(k, it.type, it.label)}</Text>
            <Text style={{color: t.text, fontSize: 16.5, marginTop: 1}}>{format ? format(it.value) : it.value}</Text>
          </View>
        </Line>
      ))}
    </Card>
  );
}
